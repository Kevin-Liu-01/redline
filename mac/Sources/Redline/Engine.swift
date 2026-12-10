import Foundation

/// One thing to review: uncommitted work, a branch, or a pull request.
enum Source: Hashable {
    case worktree(repo: String)
    case branch(repo: String, head: String)
    case pull(String, Int)

    var repo: String? {
        switch self {
        case .worktree(let r), .branch(let r, _): return r
        case .pull: return nil
        }
    }
}

/// What `redline analyze` prints: the viewer's manifest and one detail per change.
struct Analysis {
    var manifest: [String: Any]
    var details: [[String: Any]]
    var errors: [String]
    /// The rows of the first group, which is the only one the app ever asks for.
    var rows: [[String: Any]] { ((manifest["groups"] as? [[String: Any]])?.first?["items"] as? [[String: Any]]) ?? [] }
}

enum EngineError: LocalizedError {
    case noPython, noEngine, failed(String)
    var errorDescription: String? {
        switch self {
        case .noPython: return "redline needs Python 3.11 or newer. Install it with `brew install python`, then reopen redline."
        case .noEngine: return "The redline engine is missing from the app bundle."
        case .failed(let m): return m
        }
    }
}

/// The review engine is the same Python package the CLI and the website use, shipped inside the app.
actor Engine {
    static let shared = Engine()
    private var python: String?

    static var engineDir: URL? {
        if let env = ProcessInfo.processInfo.environment["REDLINE_SRC"] { return URL(fileURLWithPath: env) }
        guard let dir = Bundle.main.resourceURL?.appendingPathComponent("engine"),
              FileManager.default.fileExists(atPath: dir.appendingPathComponent("redline").path) else { return nil }
        return dir
    }

    /// The interpreter's version as "3.12", for the welcome screen.
    func pythonVersion() async -> String? {
        guard let py = await findPython() else { return nil }
        return try? await Shell.text(py, ["-c", "import sys; print('%d.%d' % sys.version_info[:2])"])
    }

    func findPython() async -> String? {
        if let python { return python }
        var candidates = ["/opt/homebrew/bin/python3", "/usr/local/bin/python3"]
        for v in ["python3.14", "python3.13", "python3.12", "python3.11", "python3"] {
            if let p = Shell.which(v) { candidates.append(p) }
        }
        candidates.append("/usr/bin/python3")
        for c in candidates where FileManager.default.isExecutableFile(atPath: c) {
            if let ok = try? await Shell.text(c, ["-c", "import sys; print(sys.version_info >= (3, 11))"]), ok == "True" {
                python = c
                return c
            }
        }
        return nil
    }

    /// Runs `python3 -m redline analyze` on a spec of groups and items (see local.py).
    func run(_ spec: [String: Any]) async throws -> Analysis {
        guard let py = await findPython() else { throw EngineError.noPython }
        guard let dir = Self.engineDir else { throw EngineError.noEngine }
        let input = try JSONSerialization.data(withJSONObject: spec)
        let data: Data
        do {
            data = try await Shell.run(py, ["-m", "redline", "analyze"], cwd: FileManager.default.homeDirectoryForCurrentUser, input: input,
                                       env: ["PYTHONPATH": dir.path, "PYTHONDONTWRITEBYTECODE": "1"])
        } catch let e as ProcessFailure {
            throw EngineError.failed(e.message.split(separator: "\n").last.map(String.init) ?? e.localizedDescription)
        }
        guard let out = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let manifest = out["manifest"] as? [String: Any],
              let details = out["details"] as? [[String: Any]] else { throw EngineError.failed("The engine returned something unreadable.") }
        let errors = (out["errors"] as? [[String: Any]] ?? []).compactMap { $0["error"] as? String }
        return Analysis(manifest: manifest, details: details, errors: errors)
    }
}
