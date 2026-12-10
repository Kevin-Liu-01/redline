import Foundation

struct BranchInfo: Hashable {
    var name: String
    var ahead: Int
    var subject: String
}

/// What the sidebar shows for a repository.
struct RepoInfo: Equatable {
    var branch = ""            // empty when HEAD is detached
    var base: String?          // where work merges into, as origin/main
    var dirty = 0              // changed files, new files included
    var ahead = 0              // commits on HEAD that base lacks
    var github: String?        // owner/name of origin, when it is on GitHub
    var branches: [BranchInfo] = []  // other local branches with work base lacks, newest first
}

enum Git {
    static var exe: String { Shell.which("git") ?? "/usr/bin/git" }

    static func git(_ repo: URL, _ args: [String]) async -> String? {
        try? await Shell.text(exe, args, cwd: repo)
    }

    /// The top of the work tree holding url, or nil when url is not in a git repository.
    static func root(of url: URL) async -> URL? {
        guard let top = await git(url, ["rev-parse", "--show-toplevel"]), !top.isEmpty else { return nil }
        return URL(fileURLWithPath: top, isDirectory: true)
    }

    static func defaultBase(_ repo: URL) async -> String? {
        if let ref = await git(repo, ["symbolic-ref", "-q", "--short", "refs/remotes/origin/HEAD"]), !ref.isEmpty { return ref }
        for name in ["origin/main", "origin/master", "main", "master"] {
            if let sha = await git(repo, ["rev-parse", "--verify", "-q", name]), !sha.isEmpty { return name }
        }
        return nil
    }

    static func githubSlug(_ remote: String) -> String? {
        var s = remote.trimmingCharacters(in: .whitespacesAndNewlines)
        for prefix in ["git@github.com:", "ssh://git@github.com/", "https://github.com/", "http://github.com/"] where s.hasPrefix(prefix) {
            s.removeFirst(prefix.count)
            if s.hasSuffix(".git") { s.removeLast(4) }
            return s.split(separator: "/").count == 2 ? s : nil
        }
        return nil
    }

    static func ahead(_ repo: URL, _ base: String, _ head: String) async -> Int {
        Int(await git(repo, ["rev-list", "--count", "\(base)..\(head)"]) ?? "") ?? 0
    }

    static func info(_ repo: URL) async -> RepoInfo {
        async let branch = git(repo, ["branch", "--show-current"])
        async let status = git(repo, ["status", "--porcelain", "-uall"])
        async let remote = git(repo, ["remote", "get-url", "origin"])
        async let refs = git(repo, ["for-each-ref", "--sort=-committerdate", "--count=20", "--format=%(refname:short)%09%(subject)", "refs/heads"])
        async let baseRef = defaultBase(repo)
        var info = RepoInfo()
        info.branch = await branch ?? ""
        info.dirty = (await status ?? "").split(separator: "\n").count
        info.github = (await remote).flatMap(githubSlug)
        info.base = await baseRef
        guard let base = info.base else { return info }
        info.ahead = await ahead(repo, base, "HEAD")
        let baseName = base.split(separator: "/").last.map(String.init) ?? base
        for line in (await refs ?? "").split(separator: "\n") {
            let parts = line.split(separator: "\t", maxSplits: 1).map(String.init)
            guard let name = parts.first, name != info.branch, name != baseName else { continue }
            let n = await ahead(repo, base, name)
            if n > 0 { info.branches.append(BranchInfo(name: name, ahead: n, subject: parts.count > 1 ? parts[1] : "")) }
            if info.branches.count == 8 { break }
        }
        return info
    }
}
