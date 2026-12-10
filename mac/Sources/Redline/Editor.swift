import AppKit

/// Where "Open in editor" sends a file. Automatic picks the first of Cursor, VS Code and Zed that is installed.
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
        case .finder: return "Default App"
        }
    }

    private var bundleID: String? {
        switch self {
        case .cursor: return "com.todesktop.230313mzl4w4u92"
        case .vscode: return "com.microsoft.VSCode"
        case .zed: return "dev.zed.Zed"
        case .xcode: return "com.apple.dt.Xcode"
        case .auto, .finder: return nil
        }
    }

    /// The URL scheme each editor registers to open a file at a line, so no command line tool is needed.
    private var scheme: String? {
        switch self {
        case .cursor: return "cursor"
        case .vscode: return "vscode"
        case .zed: return "zed"
        default: return nil
        }
    }

    var installed: Bool {
        guard let id = bundleID else { return true }
        return NSWorkspace.shared.urlForApplication(withBundleIdentifier: id) != nil
    }

    static var current: Editor { Editor(rawValue: UserDefaults.standard.string(forKey: "editor") ?? "") ?? .auto }

    static var detected: Editor { [.cursor, .vscode, .zed].first { $0.installed } ?? .finder }

    private var resolved: Editor { self == .auto ? Self.detected : self }

    static func open(_ file: URL, line: Int) {
        let editor = current.resolved
        if let scheme = editor.scheme, editor.installed,
           let path = file.path.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed),
           let url = URL(string: "\(scheme)://file\(path):\(line)") {
            NSWorkspace.shared.open(url)
        } else if editor == .xcode, let xed = Shell.which("xed") {
            Task { _ = try? await Shell.run(xed, ["-l", String(line), file.path]) }
        } else {
            NSWorkspace.shared.open(file)
        }
    }
}
