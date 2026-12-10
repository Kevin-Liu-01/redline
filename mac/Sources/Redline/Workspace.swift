import CryptoKit
import Foundation

struct WorkspaceError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

/// What the page needs to edit a checked-out repository: read and write its files, see what changed, commit,
/// and hand one finding to a coding agent. Paths are relative to the repository and never leave it.
enum Workspace {
    // MARK: Files

    /// A file inside repo, or an error when path climbs out of it.
    static func file(_ repo: String, _ path: String) throws -> URL {
        let root = URL(fileURLWithPath: repo).standardizedFileURL.path
        let url = URL(fileURLWithPath: repo).appendingPathComponent(path).standardizedFileURL
        guard url.path.hasPrefix(root + "/") else { throw WorkspaceError(message: "\(path) is outside the repository.") }
        return url
    }

    static func digest(_ data: Data) -> String {
        SHA256.hash(data: data).prefix(12).map { String(format: "%02x", $0) }.joined()
    }

    /// The file as it is on disk now, with a digest the save checks so it never overwrites an edit made elsewhere.
    static func read(_ repo: String, _ path: String) throws -> (text: String, hash: String) {
        let url = try file(repo, path)
        guard let data = FileManager.default.contents(atPath: url.path) else { return ("", digest(Data())) }
        guard let text = String(data: data, encoding: .utf8) else { throw WorkspaceError(message: "\(path) is not UTF-8 text, so it can't be edited here.") }
        return (text, digest(data))
    }

    /// Writes text over the file in place (which keeps its permissions), unless it changed on disk since it was read.
    static func write(_ repo: String, _ path: String, _ text: String, expect: String) throws -> String {
        let url = try file(repo, path)
        let now = FileManager.default.contents(atPath: url.path) ?? Data()
        guard digest(now) == expect else { throw WorkspaceError(message: "\(path) changed on disk since you opened it. Reopen it to see the new version.") }
        let data = Data(text.utf8)
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try data.write(to: url)
        return digest(data)
    }

    // MARK: Git

    /// The branch, the last commit and every changed file, as `git status` sees them.
    static func status(_ repo: String) async throws -> [String: Any] {
        let url = URL(fileURLWithPath: repo)
        async let branch = Git.git(url, ["branch", "--show-current"])
        async let last = Git.git(url, ["log", "-1", "--format=%h%x09%s"])
        let raw = try await Shell.run(Git.exe, ["status", "--porcelain=v1", "-z", "--untracked-files=all"], cwd: url)
        var files: [[String: Any]] = []
        var parts = raw.split(separator: 0, omittingEmptySubsequences: true).map { String(decoding: $0, as: UTF8.self) }[...]
        while let entry = parts.popFirst(), entry.count > 3 {
            let x = String(entry.prefix(1)), y = String(entry.dropFirst().prefix(1))
            var f: [String: Any] = ["path": String(entry.dropFirst(3)), "x": x, "y": y]
            // A rename or copy is followed by the path it came from.
            if x == "R" || x == "C", let from = parts.popFirst() { f["old"] = from }
            files.append(f)
        }
        let lastParts = (await last ?? "").split(separator: "\t", maxSplits: 1).map(String.init)
        return ["branch": await branch ?? "", "files": files,
                "last": lastParts.count == 2 ? ["sha": lastParts[0], "subject": lastParts[1]] : NSNull()]
    }

    /// Commits exactly these paths as they are on disk, whatever else is staged, and returns "sha subject".
    static func commit(_ repo: String, paths: [String], message: String) async throws -> String {
        let url = URL(fileURLWithPath: repo)
        let msg = message.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !msg.isEmpty else { throw WorkspaceError(message: "Write a commit message first.") }
        guard !paths.isEmpty else { throw WorkspaceError(message: "Pick at least one file to commit.") }
        for p in paths { _ = try file(repo, p) }
        // New files have to be added before a pathspec commit can see them; tracked ones are taken from disk as they are.
        let untracked = try await Shell.text(Git.exe, ["ls-files", "--others", "--exclude-standard", "-z", "--"] + paths, cwd: url)
            .split(separator: "\0").map(String.init)
        if !untracked.isEmpty { _ = try await Shell.run(Git.exe, ["add", "--"] + untracked, cwd: url) }
        _ = try await Shell.run(Git.exe, ["commit", "--quiet", "-m", msg, "--"] + paths, cwd: url)
        return try await Shell.text(Git.exe, ["log", "-1", "--format=%h %s"], cwd: url)
    }

    // MARK: Agents

    /// The coding agent a finding can be handed to, if one is installed.
    enum Agent: String {
        case claude = "Claude Code", codex = "Codex"

        static var installed: Agent? {
            if Shell.which("claude") != nil { return .claude }
            if Shell.which("codex") != nil { return .codex }
            return nil
        }

        /// Runs the agent headless in the repository with leave to edit files there, and returns what it said.
        func run(_ prompt: String, in repo: String) async throws -> String {
            let url = URL(fileURLWithPath: repo)
            switch self {
            case .claude:
                return try await Shell.text(Shell.which("claude")!, ["-p", prompt, "--permission-mode", "acceptEdits", "--allowedTools", "Read", "Edit", "Write", "Grep", "Glob"], cwd: url)
            case .codex:
                return try await Shell.text(Shell.which("codex")!, ["exec", "--full-auto", prompt], cwd: url)
            }
        }
    }
}
