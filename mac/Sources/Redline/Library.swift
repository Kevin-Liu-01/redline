import AppKit
import Foundation
import os

private let log = Logger(subsystem: "studio.kevinliu.redline", category: "library")

/// Everything the window lists: added repositories with their uncommitted work and branches, and the user's pull requests.
/// The page asks for a change by id; the library reads it with the engine and keeps what the page holds current.
@MainActor
final class Library {
    private(set) var repos: [String]
    private var info: [String: RepoInfo] = [:]
    private var repoRows: [String: [[String: Any]]] = [:]
    private var details: [String: [String: Any]] = [:]
    private var sources: [String: Source] = [:]
    private var rowKeys: [String: String] = [:]

    private var requested: [PullRequest] = []
    private var mine: [PullRequest] = []
    private var github: GitHubState = .unknown
    private var githubError: String?
    private var prRows: [String: [String: Any]] = [:]
    private var prSeen: [String: Date] = [:]
    private var reading: [String: Task<Void, Never>] = [:]

    private(set) var rules: [[String: Any]] = []
    private var base: [String: Any]?
    /// Ids whose detail the page holds, so updates resend only those.
    private var sent = Set<String>()

    weak var page: Page?
    private lazy var watcher = RepoWatcher { [weak self] roots in self?.changed(roots) }

    init() {
        repos = (UserDefaults.standard.stringArray(forKey: "repos") ?? []).filter { FileManager.default.fileExists(atPath: $0) }
    }

    // MARK: Startup

    /// The page's first manifest: rules and every group, once repositories and pull requests are read.
    func manifest() async throws -> [String: Any] {
        async let start = Engine.shared.run(["title": "redline", "groups": [] as [Any]])
        await withTaskGroup(of: Void.self) { g in
            for r in repos { g.addTask { await self.readRepo(r) } }
            g.addTask { await self.readPulls() }
        }
        var m = try await start.manifest
        mergeRules(m["rules"] as? [[String: Any]] ?? [])
        m["rules"] = rules
        m["groups"] = groups()
        m["host"] = ["agent": Workspace.Agent.installed?.rawValue ?? ""]
        if let s = await setup() { m["setup"] = s }
        base = m
        watcher.watch(repos)
        return m
    }

    private func mergeRules(_ more: [[String: Any]]) {
        var ids = Set(rules.compactMap { $0["id"] as? String })
        for r in more where ids.insert(r["id"] as? String ?? "").inserted { rules.append(r) }
    }

    // MARK: Groups

    func groups() -> [[String: Any]] {
        // Local work first: it changes as you save. Pull requests follow.
        var out: [[String: Any]] = []
        for r in repos {
            var g: [String: Any] = ["name": URL(fileURLWithPath: r).lastPathComponent, "repo": r, "items": repoRows[r] ?? []]
            if (repoRows[r] ?? []).isEmpty {
                let i = info[r]
                g["note"] = i == nil ? "Reading…" : (i?.base == nil ? "Clean. Add an `origin` remote to compare branches." : "Clean and level with `\(i!.base!.replacingOccurrences(of: "origin/", with: ""))`.")
            }
            out.append(g)
        }
        out.append(prGroup("Review requested", requested, empty: "Nothing waiting on you."))
        out.append(prGroup("Your pull requests", mine, empty: "No open pull requests."))
        return out
    }

    private func prGroup(_ name: String, _ prs: [PullRequest], empty: String) -> [String: Any] {
        var g: [String: Any] = ["name": name, "items": prs.map(prRow)]
        switch github {
        case .missing: g["note"] = "Install the GitHub CLI to see pull requests: `brew install gh`."
        case .signedOut: g["note"] = "Sign in to GitHub to see pull requests: run `gh auth login`."
        case .unknown: g["note"] = "Reading…"
        case .ready: if let e = githubError { g["note"] = e } else if prs.isEmpty { g["note"] = empty }
        }
        return g
    }

    private func prRow(_ pr: PullRequest) -> [String: Any] {
        let id = Self.prID(pr.repository.nameWithOwner, pr.number)
        sources[id] = pr.source
        if var row = prRows[id] { row["title"] = pr.title; return row }
        return ["id": id, "title": pr.title, "number": pr.number, "url": pr.url, "draft": pr.isDraft, "pending": true,
                "base": pr.repository.nameWithOwner, "head": pr.author.login, "key": "", "add": 0, "del": 0, "files": 0,
                "counts": [String: Int](), "sev": ["high": 0, "medium": 0, "low": 0]]
    }

    static func prID(_ slug: String, _ n: Int) -> String {
        "pr-" + slug.lowercased().map { $0.isLetter || $0.isNumber ? String($0) : "-" }.joined() + "-\(n)"
    }

    private static func repoID(_ repo: String, _ what: String) -> String {
        let name = URL(fileURLWithPath: repo).lastPathComponent.lowercased().map { $0.isLetter || $0.isNumber ? String($0) : "-" }.joined()
        // FNV-1a keeps ids short and the same across launches.
        let fnvOffset: UInt32 = 2166136261, fnvPrime: UInt32 = 16777619
        var h = fnvOffset
        for b in repo.utf8 { h = (h ^ UInt32(b)) &* fnvPrime }
        let slug = what.lowercased().map { $0.isLetter || $0.isNumber ? String($0) : "-" }.joined()
        return "\(name)-\(String(h % 46656, radix: 36))-\(slug)"
    }

    // MARK: First run

    /// What the welcome screen shows until a repository is added: repositories found on this Mac and what the app runs on.
    func setup() async -> [String: Any]? {
        guard repos.isEmpty else { return nil }
        let found = await Task.detached { Self.findRepositories() }.value
        let ago = RelativeDateTimeFormatter()
        ago.unitsStyle = .short
        let home = NSHomeDirectory()
        let editor = Editor.current == .auto ? Editor.detected : Editor.current
        return [
            "python": await Engine.shared.pythonVersion() ?? "",
            "github": ["ready": "ready", "signedOut": "signedOut", "missing": "missing"]["\(github)"] ?? "unknown",
            "editor": editor == .finder ? "" : editor.label,
            "suggestions": found.map { r in
                ["path": r.path, "name": URL(fileURLWithPath: r.path).lastPathComponent,
                 "short": r.path.hasPrefix(home) ? "~" + r.path.dropFirst(home.count) : r.path,
                 "ago": ago.localizedString(for: r.touched, relativeTo: Date())]
            },
        ]
    }

    /// Git repositories in the folders people keep code in, most recently worked on first.
    nonisolated static func findRepositories(limit: Int = 8) -> [(path: String, touched: Date)] {
        let fm = FileManager.default
        let home = URL(fileURLWithPath: NSHomeDirectory())
        let places = ["repos", "code", "Code", "Developer", "dev", "src", "Projects", "projects", "GitHub", "Documents/GitHub", "work", "Sites"]
        var seen = Set<String>()
        var out: [(path: String, touched: Date)] = []
        for place in places {
            let dir = home.appendingPathComponent(place)
            guard let names = try? fm.contentsOfDirectory(atPath: dir.path) else { continue }
            for name in names where !name.hasPrefix(".") {
                let repo = dir.appendingPathComponent(name)
                let git = repo.appendingPathComponent(".git")
                // The index changes on every stage, commit and checkout, so it dates the last real work.
                let marker = [git.appendingPathComponent("index"), git.appendingPathComponent("HEAD"), git].first { fm.fileExists(atPath: $0.path) }
                guard let marker, seen.insert(repo.resolvingSymlinksInPath().path).inserted,
                      let touched = (try? marker.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate else { continue }
                out.append((repo.path, touched))
            }
        }
        return Array(out.sorted { $0.touched > $1.touched }.prefix(limit))
    }

    // MARK: Repositories

    private func readRepo(_ repo: String) async {
        let url = URL(fileURLWithPath: repo)
        let i = await Git.info(url)
        info[repo] = i
        var items: [[String: Any]] = [["kind": "worktree", "repo": repo, "id": Self.repoID(repo, "uncommitted")]]
        if let b = i.base {
            items.append(["kind": "range", "repo": repo, "base": b, "head": "HEAD", "id": Self.repoID(repo, "head"), "title": i.branch.isEmpty ? "Detached HEAD" : i.branch])
            for br in i.branches {
                items.append(["kind": "range", "repo": repo, "base": b, "head": br.name, "id": Self.repoID(repo, "branch-" + br.name), "title": br.name])
            }
        }
        for it in items {
            let id = it["id"] as! String
            sources[id] = it["kind"] as? String == "worktree" ? .worktree(repo: repo) : .branch(repo: repo, head: it["head"] as! String)
        }
        let name = url.lastPathComponent
        do {
            let a = try await Engine.shared.run(["title": name, "groups": [["name": name, "items": items]]])
            mergeRules(a.manifest["rules"] as? [[String: Any]] ?? [])
            // Uncommitted work and the checked-out branch are files on disk here, so the page may edit and commit them.
            let editable = Set(items.filter { $0["kind"] as? String == "worktree" || $0["head"] as? String == "HEAD" }.compactMap { $0["id"] as? String })
            repoRows[repo] = a.rows.map { row in
                var r = row
                r["repo"] = repo
                if editable.contains(r["id"] as? String ?? "") { r["edit"] = true }
                return r
            }
            for d in a.details { if let id = d["id"] as? String { details[id] = d } }
        } catch {
            repoRows[repo] = []
        }
    }

    /// Adds repositories and opens the first one's work, as `open -a Redline .` from a terminal does.
    func add(_ urls: [URL]) {
        Task {
            var first: String?
            for url in urls {
                guard let root = await Git.root(of: url) else {
                    page?.notice("\(url.lastPathComponent) is not a git repository.")
                    continue
                }
                if !repos.contains(root.path) { repos.append(root.path) }
                page?.busy("Reading \(root.lastPathComponent)")
                await readRepo(root.path)
                first = first ?? root.path
            }
            guard let first else { return }
            save()
            page?.update(groups: groups(), setup: await setup())
            if let id = repoRows[first]?.first?["id"] as? String { page?.focus(id) }
        }
    }

    func remove(_ repo: String) {
        repos.removeAll { $0 == repo }
        repoRows[repo] = nil
        save()
        Task { page?.update(groups: groups(), setup: await setup()) }
    }

    private func save() {
        UserDefaults.standard.set(repos, forKey: "repos")
        watcher.watch(repos)
    }

    /// A save, a commit or a checkout in a repository: read it again and send the page what moved.
    private func changed(_ roots: Set<String>) {
        Task {
            for r in roots where repos.contains(r) { await refreshRepo(r) }
        }
    }

    private func refreshRepo(_ r: String) async {
        let before = Dictionary(uniqueKeysWithValues: (repoRows[r] ?? []).compactMap { row in (row["id"] as? String).map { ($0, row["key"] as? String ?? "") } })
        await readRepo(r)
        var fresh: [[String: Any]] = []
        for row in repoRows[r] ?? [] {
            guard let id = row["id"] as? String, sent.contains(id), before[id] != (row["key"] as? String ?? ""), let d = details[id] else { continue }
            fresh.append(d)
        }
        log.info("read \(r, privacy: .public) again: \(fresh.count) open changes moved")
        page?.update(groups: groups(), details: fresh)
    }

    /// A repository the page may read, write and commit in: only one added here, never a path the page made up.
    func workspace(_ repo: String?) -> String? {
        repo.flatMap { repos.contains($0) ? $0 : nil }
    }

    /// The page saved or committed in repo: read it again now rather than waiting for the file watcher.
    func touched(_ repo: String) {
        Task { await refreshRepo(repo) }
    }

    func refreshAll() async {
        for r in repos { await refreshRepo(r) }
        await refreshPulls()
    }

    // MARK: Pull requests

    private func readPulls() async {
        github = await GitHub.state()
        guard github == .ready else { requested = []; mine = []; return }
        do {
            async let r = GitHub.search("--review-requested=@me")
            async let m = GitHub.search("--author=@me")
            (requested, mine) = try await (r, m)
            githubError = nil
        } catch {
            githubError = "Could not read pull requests: \(error.localizedDescription)"
        }
        NSApp.dockTile.badgeLabel = requested.isEmpty ? nil : String(requested.count)
    }

    func refreshPulls() async {
        await readPulls()
        // A pull request that moved since it was read is read again when next opened.
        var stale: [String] = []
        for pr in requested + mine {
            let id = Self.prID(pr.repository.nameWithOwner, pr.number)
            if let seen = prSeen[id], seen != pr.updatedAt {
                details[id] = nil; prRows[id] = nil; prSeen[id] = nil; sent.remove(id)
                stale.append(id)
            }
        }
        page?.update(groups: groups(), stale: stale)
    }

    /// A pull request whose repository is added here is diffed with that clone, which reads whole files locally.
    private func clone(for slug: String) -> String? {
        repos.first { info[$0]?.github?.caseInsensitiveCompare(slug) == .orderedSame }
    }

    // MARK: Page requests

    func load(_ id: String) {
        if let d = details[id] {
            sent.insert(id)
            page?.send(detail: d, row: nil)
            return
        }
        guard reading[id] == nil, let source = sources[id] else {
            if sources[id] == nil { page?.fail(id, "This change is gone. It may have been committed or merged.") }
            return
        }
        reading[id] = Task {
            defer { reading[id] = nil }
            do {
                switch source {
                case .pull(let slug, let n):
                    var item: [String: Any] = ["kind": "pr", "github": slug, "number": n, "id": id]
                    if let c = clone(for: slug) { item["repo"] = c }
                    let a = try await Engine.shared.run(["title": slug, "github": slug, "groups": [["name": slug, "items": [item]]]])
                    guard let d = a.details.first, var row = a.rows.first else { throw EngineError.failed(a.errors.first ?? "This pull request is closed.") }
                    row["pending"] = false
                    details[id] = d
                    prRows[id] = row
                    prSeen[id] = (requested + mine).first { Self.prID($0.repository.nameWithOwner, $0.number) == id }?.updatedAt
                    sent.insert(id)
                    page?.send(detail: d, row: row)
                case .worktree(let repo), .branch(let repo, _):
                    await readRepo(repo)
                    if let d = details[id] {
                        sent.insert(id)
                        page?.send(detail: d, row: nil)
                    } else {
                        page?.fail(id, "Nothing to review here now.")
                    }
                    page?.update(groups: groups())
                }
            } catch {
                page?.fail(id, error.localizedDescription)
            }
        }
    }

    /// Opens a file from a change in the user's editor, or on GitHub when the change has no clone here.
    func open(id: String, path: String, line: Int) {
        guard let s = sources[id] else { return }
        switch s {
        case .worktree(let repo), .branch(let repo, _):
            Editor.open(URL(fileURLWithPath: repo).appendingPathComponent(path), line: line)
        case .pull(let slug, let n):
            if let repo = clone(for: slug) {
                Editor.open(URL(fileURLWithPath: repo).appendingPathComponent(path), line: line)
            } else if let url = URL(string: "https://github.com/\(slug)/pull/\(n)/files") {
                NSWorkspace.shared.open(url)
            }
        }
    }

    /// Drop what the page holds when it reloads.
    func pageReloaded() { sent.removeAll() }
}
