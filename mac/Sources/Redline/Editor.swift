import AppKit

/// Where "Open in editor" sends a file. Auto picks the first editor with a command line tool installed.
enum Editor: String, CaseIterable, Identifiable {
    case auto, cursor, vscode, zed, xcode, finder
    var id: String { rawValue }

    var label: String {
        switch self {
        case .auto: return "Automatic"
        case .cursor: return "Cursor"
        case .vscode: return "Visual Studio Code"
        case .zed: return "Zed"
        case .xcode: return "Xcode"
        case .finder: return "Default app"
        }
    }

    static var current: Editor { Editor(rawValue: UserDefaults.standard.string(forKey: "editor") ?? "") ?? .auto }

    private var command: String? {
        switch self {
        case .cursor: return "cursor"
        case .vscode: return "code"
        case .zed: return "zed"
        case .xcode: return "xed"
        case .auto, .finder: return nil
        }
    }

    private var resolved: Editor {
        guard self == .auto else { return self }
        return [.cursor, .vscode, .zed].first { $0.command.flatMap(Shell.which) != nil } ?? .finder
    }

    static func open(_ file: URL, line: Int) {
        let editor = current.resolved
        guard let cmd = editor.command, let exe = Shell.which(cmd) else { NSWorkspace.shared.open(file); return }
        let args: [String]
        switch editor {
        case .xcode: args = ["-l", String(line), file.path]
        case .zed: args = ["\(file.path):\(line)"]
        default: args = ["-g", "\(file.path):\(line)"]
        }
        Task { _ = try? await Shell.run(exe, args) }
    }
}
