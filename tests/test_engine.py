"""The lexer, the diff parser, change-level rules, config extensions and the research link."""

from __future__ import annotations

import re
import sys
from pathlib import Path

import pytest

from redline.diff import parse_diff
from redline.engine import analyze, analyze_text
from redline.lexer import Source, language_of
from redline.rules import FileContext, builtin_rules, load_rules

ROOT = Path(__file__).resolve().parent.parent
RULES = builtin_rules()


def ids(findings):
    return {f.rule for f in findings}


def test_lexer_keeps_offsets_and_separates_regions():
    src = Source('const a = "x // y"; // real\nconst r = /a+b/g;\nconst t = `n ${b + "q"} m`;\n', "ts")
    assert len(src.code) == len(src.text) and src.code.count("\n") == src.text.count("\n")
    assert "// y" not in src.code and "real" in src.comments
    assert "a+b" in src.regexes and "a+b" not in src.code
    assert "b +" in src.code  # code inside a template interpolation stays code


def test_python_lexer_handles_prefixes_and_triple_quotes():
    src = Source('x = rb"a#b"  # c\ns = """\n# not a comment\n"""\n', "py")
    assert src.comments.strip() == "# c"
    assert "not a comment" in src.strings


def test_language_of():
    assert language_of("a/b.tsx") == "ts" and language_of("x.py") == "py" and language_of("Dockerfile") == "sh" and language_of("README") == "text"


def test_rules_ignore_strings_and_comments_when_they_target_code():
    assert "any-type" not in ids(analyze_text("a.ts", 'const s = "as any";\n// x as any\n', RULES))
    assert "debug-print" not in ids(analyze_text("a.ts", 'const s = "console.log(x)";\n', RULES))


DIFF = """diff --git a/src/a.ts b/src/a.ts
index 1..2 100644
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,3 +1,4 @@ export function f() {
 const a = 1;
-const b = 2;
+const b = 3 as any;
+console.log(b);
 const c = 4;
diff --git a/src/new.py b/src/new.py
new file mode 100644
--- /dev/null
+++ b/src/new.py
@@ -0,0 +1,2 @@
+def f(x=[]):
+    return x
diff --git a/img.png b/img.png
Binary files a/img.png and b/img.png differ
diff --git a/old.ts b/renamed.ts
similarity index 100%
rename from old.ts
rename to renamed.ts
"""


def test_parse_diff():
    files = parse_diff(DIFF)
    assert [f.path for f in files] == ["src/a.ts", "src/new.py", "img.png", "renamed.ts"]
    a, new, img, ren = files
    assert a.added_lines == {2, 3} and a.deleted_text == ["const b = 2;"] and a.counts == (2, 1)
    assert a.hunks[0].section == "export function f() {"
    assert new.status == "added" and new.added_lines == {1, 2}
    assert img.binary and ren.status == "renamed" and ren.old_path == "old.ts"


def test_findings_know_whether_the_change_added_them():
    text = "const a = x as any;\nconst b = y as any;\n"
    found = analyze([FileContext("src/a.ts", text, added={2})], RULES)["src/a.ts"]
    by_line = {f.line: f.added for f in found if f.rule == "any-type"}
    assert by_line == {1: False, 2: True}


def test_generated_files_are_skipped():
    assert analyze([FileContext("pnpm-lock.yaml", "password: 'hunter2hunter2'\n", added={1})], RULES) == {}


BLOCK = "\n".join(f"    total = total + compute_value(item_{i}, factor={i})" for i in range(8))


def test_duplicate_block_across_files():
    a = FileContext("src/a.py", f"def a(total):\n{BLOCK}\n    return total\n", added=set())
    b = FileContext("src/b.py", f"def b(total):\n{BLOCK}\n    return total\n", added=set(range(1, 12)))
    found = analyze([a, b], RULES)
    assert "duplicate-block" in ids(found.get("src/b.py", []))
    assert "duplicate-block" not in ids(found.get("src/a.py", []))


def test_duplicate_block_ignores_untouched_copies():
    a = FileContext("src/a.py", f"def a(total):\n{BLOCK}\n", added=set())
    b = FileContext("src/b.py", f"def b(total):\n{BLOCK}\n", added=set())
    assert not any(analyze([a, b], RULES).values())


def test_assertions_removed():
    ctx = FileContext("src/x.test.ts", "it('a', () => {\n  run();\n});\n", added={2},
                      deleted=["  expect(run()).toBe(1);", "  expect(other()).toEqual([]);"])
    assert "assertions-removed" in ids(analyze([ctx], RULES)["src/x.test.ts"])


SCHEMA = 'SCHEMA = """\nCREATE TABLE IF NOT EXISTS accounts (\n    id TEXT PRIMARY KEY,\n    name TEXT NOT NULL,\n    plan TEXT\n);\n"""\n'


def test_column_without_migration():
    edit = dict(added={4, 5}, deleted=["    name TEXT NOT NULL"])  # plan appended; name only gained a comma
    found = analyze([FileContext("src/db.py", SCHEMA, **edit)], RULES)["src/db.py"]
    assert [(f.rule, f.line) for f in found if f.rule == "column-without-migration"] == [("column-without-migration", 5)]
    migration = FileContext("migrations/0002.sql", "ALTER TABLE accounts ADD COLUMN plan TEXT;\n", added={1})
    new_table = FileContext("src/db.py", SCHEMA, added=set(range(1, 9)))
    for files in ([FileContext("src/db.py", SCHEMA, **edit), migration], [new_table]):
        assert not any(f.rule == "column-without-migration" for fs in analyze(files, RULES).values() for f in fs)


@pytest.mark.parametrize("path, text", [
    ("migrations/versions/0002.py", 'def upgrade():\n    op.add_column("accounts", sa.Column("plan", sa.Text()))\n'),
    ("db/migrate/0002_add_plan.rb", "class AddPlan < ActiveRecord::Migration[7.1]\n  def change\n    add_column :accounts, :plan, :string\n  end\nend\n"),
    ("migrations/0002.ts", 'export const up = (knex) => knex.schema.alterTable("accounts", (t) => {\n  t.text("plan");\n});\n'),
    ("app/migrations/0002_plan.py", 'operations = [\n    migrations.AddField(\n        model_name="account",\n        name="plan",\n        field=models.TextField(null=True),\n    ),\n]\n'),
])
def test_column_without_migration_accepts_migration_tools(path, text):
    edit = dict(added={4, 5}, deleted=["    name TEXT NOT NULL"])
    files = [FileContext("src/db.py", SCHEMA, **edit), FileContext(path, text, added=set(range(1, text.count("\n") + 2)))]
    assert not any(f.rule == "column-without-migration" for fs in analyze(files, RULES).values() for f in fs)


def test_column_without_migration_other_column_still_flags():
    edit = dict(added={4, 5}, deleted=["    name TEXT NOT NULL"])
    other = FileContext("db/migrate/0002.rb", "add_column :accounts, :tier, :string\n", added={1})
    found = analyze([FileContext("src/db.py", SCHEMA, **edit), other], RULES)["src/db.py"]
    assert [f.line for f in found if f.rule == "column-without-migration"] == [5]


def test_config_words_custom_rules_disable_and_severity(tmp_path):
    plugin = tmp_path / "team_rules.py"
    plugin.write_text(
        "from redline.rules import Rule, Pattern\n"
        "RULES = [Rule(id='no-moment', title='moment.js', severity='low', category='custom', why='Big.', fix='Use Intl.', bad='', good='',"
        " research='custom-rules', patterns=(Pattern(r\"from ['\\\"]moment['\\\"]\", where='any'),))]\n"
    )
    cfg = {
        "words": [{"id": "client-name", "words": ["Globex", "Initech"]}],
        "rules": {
            "disable": ["em-dash"], "severity": {"todo-marker": "high"},
            "custom": [{"id": "no-lodash", "title": "lodash import", "pattern": "from \"lodash\"", "where": "any", "why": "Size.", "fix": "Native."}],
            "plugins": [str(plugin)],
        },
    }
    rules = load_rules(cfg)
    by_id = {r.id: r for r in rules}
    assert "em-dash" not in by_id and by_id["todo-marker"].severity == "high"
    assert next(r for r in builtin_rules() if r.id == "todo-marker").severity == "low"  # the built-in is untouched
    text = 'import x from "lodash";\nimport m from "moment";\n// Ask initech — TODO\n'
    found = ids(analyze_text("src/a.ts", text, rules))
    assert {"no-lodash", "no-moment", "client-name", "todo-marker"} <= found and "em-dash" not in found


def test_every_research_slug_has_a_row_and_rows_are_in_sync():
    text = (ROOT / "docs" / "research.md").read_text()
    slugs = set(re.findall(r"^\| `([a-z0-9-]+)` \|", text, re.M))
    missing = {r.research for r in RULES} - slugs
    assert not missing, f"rules cite research rows that don't exist: {missing}"
    sys.path.insert(0, str(ROOT / "scripts"))
    from sync_research import synced

    assert synced(text) == text, "run python scripts/sync_research.py"


def test_spans_stay_inside_their_line_for_the_demo():
    for path in (ROOT / "examples" / "demo").rglob("after/**/*"):
        if path.is_file():
            text = path.read_text()
            lines = text.split("\n")
            for f in analyze_text(str(path), text, RULES):
                for s, e in f.spans:
                    assert 0 <= s <= e <= len(lines[f.line - 1]), (path, f)


def test_blocks_that_differ_only_in_strings_are_not_duplicates():
    body = lambda tag: "\n".join(f'    register(name="{tag}{i}", title="{tag} title {i}", weight={i})' for i in range(8))
    a = FileContext("src/a.py", f"def a():\n{body('alpha')}\n", added=set(range(1, 10)))
    b = FileContext("src/b.py", f"def b():\n{body('beta')}\n", added=set(range(1, 10)))
    assert not any(f.rule == "duplicate-block" for fs in analyze([a, b], RULES).values() for f in fs)


def test_long_file_needs_the_change_to_grow_it():
    text = "x = 1\n" * 700
    small = FileContext("src/a.py", text, added={5}, deleted=["y = 2"])  # one line edited in a long file
    grown = FileContext("src/b.py", text, added=set(range(1, 120)))  # 119 new lines pushed it past 600
    found = analyze([small, grown], RULES)
    assert "long-file" not in ids(found.get("src/a.py", [])) and "long-file" in ids(found["src/b.py"])
