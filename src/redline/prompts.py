"""Prompt templates the site can put in front of exported findings.

The findings list is appended under each template. Templates are short on purpose: the findings
carry the detail.
"""

from __future__ import annotations

TEMPLATES: list[dict] = [
    {
        "id": "fix",
        "title": "Fix these findings",
        "body": (
            "Fix the review findings below.\n\n"
            "For each one: read the code around it, confirm the problem is real, and make the smallest change that removes the cause "
            "(not the symptom). If a finding is wrong, leave the code and say why in one line. Run the tests after each file. "
            "Do not add fallbacks, compatibility shims or comments that narrate the change."
        ),
    },
    {
        "id": "lint-rule",
        "title": "Fix, then add a check",
        "body": (
            "Fix each finding below, then write the check that would have caught it: a lint rule, a test, or a type that makes the bad "
            "version impossible. Prefer one check that covers the whole class over one per instance."
        ),
    },
    {
        "id": "sweep",
        "title": "Sweep one defect class",
        "body": (
            "The findings below are instances of a few defect classes. For each class, find every instance in the codebase (not just "
            "these), fix them in one uniform pass, and list what you changed. Stop and ask if a fix would change behavior."
        ),
    },
    {
        "id": "staff-audit",
        "title": "Adversarial Staff+ audit",
        "body": (
            "Act as a Staff+ engineer and security researcher doing an adversarial review. Ground rules: no filler or lint, trace across "
            "boundaries, verify before claiming, back every claim with file:line and a concrete failure trace, rank by blast radius.\n\n"
            "Cover: (1) the system's mental model, hidden assumptions and top 3 implicit invariants; (2) correctness: races, TOCTOU, "
            "non-atomic read-modify-write, missing idempotency, half-written state, lifecycle leaks, swallowed errors; (3) security and "
            "trust boundaries: authN/authZ, IDOR, tenant leaks, injection, SSRF, path traversal, unsafe deserialization, secrets in "
            "logs, CSRF/CORS/webhook gaps, DoS; (4) performance cliffs at 10x-100x: O(n^2), N+1, missing indexes, unbounded queries, "
            "lock contention, blocking I/O, retry storms, missing timeouts and backpressure; (5) architecture: wrong boundaries, leaky "
            "abstractions, god modules, duplicated sources of truth, failure-mode blind spots; (6) a top-5 fix order.\n\n"
            "For each finding give Severity, Location, Root cause, Trigger, Blast radius and Minimal safe fix. "
            "Start from the static findings below; they are leads, not conclusions."
        ),
    },
    {
        "id": "first-principles",
        "title": "First-principles challenge",
        "body": (
            "Study this project until you understand its purpose, requirements and constraints. Then imagine the code never existed. "
            "Could the same or better behavior come from far less complexity, fewer dependencies, lower cost and higher reliability?\n\n"
            "Challenge every assumption: which hard problems need not exist, which subsystems could be one simpler mechanism, which "
            "expensive operations could be removed rather than optimized, what existing technology already solves.\n\n"
            "Develop three competing designs: radical simplicity, maximum performance, and the production ideal you would choose to "
            "build and maintain. Prove them with small isolated experiments, not argument. Compare each against today's design on "
            "functional coverage, complexity, latency, resources, cost, reliability and security, maintainability, extensibility and "
            "migration effort. Deliver: which decisions are necessary, which are avoidable, the single highest-leverage change, and a "
            "migration path that keeps behavior. Do not modify the project; do not invent benchmark numbers. The findings below are "
            "symptoms to explain."
        ),
    },
    {
        "id": "entropy",
        "title": "Reduce architectural entropy",
        "body": (
            "Goal: reduce architectural entropy. Targets: one source of truth per fact, one canonical implementation per job, deep "
            "modules with small interfaces, high cohesion and low coupling, changes that stay local, deletion over accumulation, "
            "architecture that is enforced by checks.\n\n"
            "Loop: scan, find the entropy, read every caller, propose options, pick the simplest, take a test baseline, migrate fully, "
            "delete the old path, review, verify, add an anti-regression check. Apply the deletion test to every abstraction: if "
            "deleting it makes complexity vanish, delete it; if complexity spreads to callers, keep it."
        ),
    },
    {
        "id": "untangle",
        "title": "Untangle the codebase",
        "body": (
            "Untangle this code: remove leaky abstractions, copy-pasted blocks, temporary workarounds that became permanent, and "
            "wrappers that only forward calls. Every change keeps behavior identical; prove it with the existing tests plus any test "
            "you need to add first."
        ),
    },
    {
        "id": "property-tests",
        "title": "Property tests and invariants",
        "body": (
            "Turn every bug we have fixed into a property test. Find the implicit invariants in this code, then either prove each one "
            "or find a counterexample."
        ),
    },
    {
        "id": "state-machines",
        "title": "Find implicit state machines",
        "body": (
            "Find every implicit state machine in this app: status strings, boolean pairs, flags that only make sense together. Make "
            "each one explicit (states, transitions, one place that owns them) where that improves the user experience, the developer "
            "experience and the agent experience at once, without breaking anything."
        ),
    },
    {
        "id": "perf",
        "title": "Hot-path performance pass",
        "body": (
            "Do a performance pass on the hot paths:\n"
            "- Find every place that loads a whole database row to read a couple of fields, and select only what is needed.\n"
            "- Remove unnecessary `new URL()` parsing.\n"
            "- Compile regexes once at module level, never inside functions or loops.\n"
            "- Promote hot reads of one key from a large jsonb column to a real column; jsonb reads detoast the whole value.\n"
            "- Find sequential awaits on hot paths that could run in parallel.\n"
            "Measure before and after; report the numbers you measured, not estimates."
        ),
    },
    {
        "id": "e2e",
        "title": "End-to-end proof",
        "body": (
            "Prefer end-to-end tests as the way to prove these fixes. Write the E2E check first, watch it fail, then fix. At the end, "
            "produce a verifiable, repeatable artifact (a log, a screenshot, a recording or a report) that shows the fixed behavior."
        ),
    },
]
