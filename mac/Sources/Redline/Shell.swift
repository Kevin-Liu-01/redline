import Foundation

struct ProcessFailure: LocalizedError {
    let command: String
    let status: Int32
    let message: String
    var errorDescription: String? { message.isEmpty ? "\(command) exited with status \(status)" : message }
}

/// Runs git, gh and Python. Apps opened from the Finder get a bare PATH, so the usual install places come first.
enum Shell {
    static let path: String = {
        var dirs = ["/opt/homebrew/bin", "/usr/local/bin", "\(NSHomeDirectory())/.local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"]
        if let p = ProcessInfo.processInfo.environment["PATH"] { dirs += p.split(separator: ":").map(String.init) }
        var seen = Set<String>()
        return dirs.filter { seen.insert($0).inserted }.joined(separator: ":")
    }()

    static func which(_ name: String) -> String? {
        path.split(separator: ":").map { "\($0)/\(name)" }.first { FileManager.default.isExecutableFile(atPath: $0) }
    }

    /// Runs a program to completion off the main thread. Throws with its stderr when it exits non-zero.
    static func run(_ exe: String, _ args: [String], cwd: URL? = nil, input: Data? = nil, env: [String: String] = [:]) async throws -> Data {
        try await withCheckedThrowingContinuation { cont in
            DispatchQueue.global(qos: .userInitiated).async {
                let p = Process()
                p.executableURL = URL(fileURLWithPath: exe)
                p.arguments = args
                if let cwd { p.currentDirectoryURL = cwd }
                var e = ProcessInfo.processInfo.environment
                e["PATH"] = path
                e["GH_PROMPT_DISABLED"] = "1"
                e["GIT_TERMINAL_PROMPT"] = "0"
                e["NO_COLOR"] = "1"
                e.merge(env) { _, new in new }
                p.environment = e
                let out = Pipe(), err = Pipe(), inp = Pipe()
                p.standardOutput = out
                p.standardError = err
                p.standardInput = input == nil ? FileHandle.nullDevice : inp
                do { try p.run() } catch { cont.resume(throwing: error); return }
                if let input {
                    DispatchQueue.global().async {
                        try? inp.fileHandleForWriting.write(contentsOf: input)
                        try? inp.fileHandleForWriting.close()
                    }
                }
                var errData = Data()
                let group = DispatchGroup()
                group.enter()
                DispatchQueue.global().async { errData = err.fileHandleForReading.readDataToEndOfFile(); group.leave() }
                let outData = out.fileHandleForReading.readDataToEndOfFile()
                group.wait()
                p.waitUntilExit()
                if p.terminationStatus == 0 {
                    cont.resume(returning: outData)
                } else {
                    let msg = String(decoding: errData, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
                    cont.resume(throwing: ProcessFailure(command: ([URL(fileURLWithPath: exe).lastPathComponent] + args).joined(separator: " "), status: p.terminationStatus, message: msg))
                }
            }
        }
    }

    static func text(_ exe: String, _ args: [String], cwd: URL? = nil) async throws -> String {
        String(decoding: try await run(exe, args, cwd: cwd), as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
