import AppKit
import WebKit

/// The window's content: redline's web viewer, the same one the site ships, filling the whole window.
@MainActor
final class Page: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    let web: HostWebView
    private let library: Library
    private var ready = false
    var onAdd: () -> Void = {}

    static let root: URL = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("studio.kevinliu.redline/viewer", isDirectory: true)

    init(library: Library) {
        self.library = library
        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        web = HostWebView(frame: .zero, configuration: config)
        super.init()
        config.userContentController.add(WeakHandler(self), name: "redline")
        web.navigationDelegate = self
        web.setValue(false, forKey: "drawsBackground")
        web.isInspectable = true
        library.page = self
    }

    /// Copies the bundled viewer into the cache with this session's manifest and opens it.
    func show(manifest: [String: Any]) throws {
        let fm = FileManager.default
        guard let src = Bundle.main.resourceURL?.appendingPathComponent("viewer") else { throw EngineError.noEngine }
        try? fm.removeItem(at: Self.root)
        try fm.createDirectory(at: Self.root, withIntermediateDirectories: true)
        for name in try fm.contentsOfDirectory(atPath: src.path) where name != "index.html" {
            try fm.copyItem(at: src.appendingPathComponent(name), to: Self.root.appendingPathComponent(name))
        }
        let page = try String(contentsOf: src.appendingPathComponent("index.html"), encoding: .utf8)
            .replacingOccurrences(of: "{{title}}", with: "redline")
            .replacingOccurrences(of: "/*MANIFEST*/null", with: try Self.json(manifest))
        let index = Self.root.appendingPathComponent("index.html")
        try page.write(to: index, atomically: true, encoding: .utf8)
        web.loadFileURL(index, allowingReadAccessTo: Self.root)
    }

    /// A page in the viewer's colors for before the first manifest: the comic loader while `loading`, otherwise one line (an error).
    func message(_ text: String, loading: Bool = false) {
        let loader = (Bundle.main.resourceURL?.appendingPathComponent("viewer/loader.css")).flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""
        let safe = text.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
        let lines = [58, 82, 44, 74, 66, 36].enumerated().map { i, w in "<i class=\"\(i == 3 ? "f" : "")\" style=\"--w:\(w)%;--i:\(i)\"></i>" }.joined()
        let body = loading
            ? "<div class=\"rl-load\" role=\"status\"><div class=\"rl-sheet\" aria-hidden=\"true\" style=\"--f:3\">\(lines)<b class=\"rl-stamp\"></b></div><span class=\"rl-cap\"><span>\(safe)</span><span class=\"rl-dots\" aria-hidden=\"true\"><i>.</i><i>.</i><i>.</i></span></span></div>"
            : "<p>\(safe)</p>"
        let html = """
        <!doctype html><meta name="color-scheme" content="light dark"><style>
        :root{--bg:#f7f6f3;--raise:#fff;--ink:#161514;--ink-2:#5d5953;--ink-3:#78736b;--red:#d2321b}
        @media (prefers-color-scheme:dark){:root{--bg:#121211;--raise:#1f1e1c;--ink:#ecebe7;--ink-2:#a9a59d;--ink-3:#8c877e;--red:#ff5b3d}}
        html,body{height:100%;margin:0}body{display:grid;place-items:center;font:14px/1.5 -apple-system,system-ui;color:var(--ink-2);background:var(--bg);padding:0 48px;text-align:center}
        \(loader)</style>\(body)
        """
        web.loadHTMLString(html, baseURL: nil)
    }

    /// Work under way with nothing to show yet, drawn in the page's own loader.
    func busy(_ label: String) {
        guard let a = try? Self.json([label]) else { return }
        call("redline.busy(...\(a))")
    }

    static func json(_ obj: Any) throws -> String {
        let data = try JSONSerialization.data(withJSONObject: obj, options: [.withoutEscapingSlashes])
        return String(decoding: data, as: UTF8.self)
            .replacingOccurrences(of: "<", with: "\\u003c")
            .replacingOccurrences(of: "\u{2028}", with: "\\u2028")
            .replacingOccurrences(of: "\u{2029}", with: "\\u2029")
    }

    private func call(_ js: String) {
        guard ready else { return }
        web.evaluateJavaScript(js) { _, error in
            if let error { NSLog("redline page: %@", error.localizedDescription) }
        }
    }

    // MARK: To the page

    /// `setup` is the welcome's state while no repository is added; pass it whenever repositories change, nil once one is.
    func update(groups: [[String: Any]], details: [[String: Any]] = [], stale: [String] = [], setup: [String: Any]?? = .none) {
        var body: [String: Any] = ["groups": groups, "details": details, "stale": stale]
        if case .some(let s) = setup { body["setup"] = s ?? NSNull() }
        guard let arg = try? Self.json(body) else { return }
        call("redline.update(\(arg))")
    }

    func send(detail: [String: Any], row: [String: Any]?) {
        guard let d = try? Self.json(detail) else { return }
        var js = "redline.load(\(d));"
        if let row, let r = try? Self.json(row) { js += "redline.row(\(r));" }
        call(js)
    }

    func fail(_ id: String, _ message: String) {
        guard let a = try? Self.json([id, message]) else { return }
        call("redline.fail(...\(a))")
    }

    /// Opens a change, now or as soon as the page is up.
    func focus(_ id: String) {
        guard ready, let a = try? Self.json([id]) else { pendingFocus = id; return }
        call("openChange(...\(a)); document.querySelector('#side .item.sel')?.scrollIntoView({ block: 'nearest' })")
    }
    private var pendingFocus: String?

    func notice(_ text: String) {
        guard let a = try? Self.json([text]) else { return }
        call("toast(...\(a))")
    }

    func setFullScreen(_ on: Bool) {
        call("document.documentElement.classList.toggle('fullscreen', \(on))")
    }

    // MARK: From the page

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "ready":
            ready = true
            setFullScreen(web.window?.styleMask.contains(.fullScreen) ?? false)
            if let id = pendingFocus { pendingFocus = nil; focus(id) }
        case "load":
            if let id = body["id"] as? String { library.load(id) }
        case "open":
            if let id = body["id"] as? String, let path = body["path"] as? String { library.open(id: id, path: path, line: body["line"] as? Int ?? 1) }
        case "add":
            onAdd()
        case "url":
            if let u = body["url"] as? String, let url = URL(string: u), url.scheme == "https" { NSWorkspace.shared.open(url) }
        case "copy":
            if let text = body["text"] as? String {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(text, forType: .string)
            }
        case "addpath":
            if let path = body["path"] as? String { library.add([URL(fileURLWithPath: path)]) }
        case "unrepo":
            if let repo = body["repo"] as? String { library.remove(repo) }
        case "read", "write", "status", "commit", "fix":
            if let cb = body["cb"] as? Int { answer(cb, type, body) }
        case "chrome":
            web.zones = Self.rects(body["zones"])
            web.holes = Self.rects(body["holes"])
        default:
            break
        }
    }

    /// Editing requests: each carries a callback number, and the page's promise for it settles with the result or an error.
    private func answer(_ cb: Int, _ type: String, _ body: [String: Any]) {
        Task {
            do {
                guard let repo = library.workspace(body["repo"] as? String) else { throw WorkspaceError(message: "That repository is not added to redline.") }
                let path = body["path"] as? String ?? ""
                let value: [String: Any]
                switch type {
                case "read":
                    let f = try Workspace.read(repo, path)
                    value = ["text": f.text, "hash": f.hash]
                case "write":
                    value = ["hash": try Workspace.write(repo, path, body["text"] as? String ?? "", expect: body["hash"] as? String ?? "")]
                    library.touched(repo)
                case "status":
                    value = try await Workspace.status(repo)
                case "commit":
                    value = ["done": try await Workspace.commit(repo, paths: body["paths"] as? [String] ?? [], message: body["message"] as? String ?? "")]
                    library.touched(repo)
                default:
                    guard let agent = Workspace.Agent.installed else { throw WorkspaceError(message: "Install Claude Code or Codex to hand findings to an agent.") }
                    value = ["agent": agent.rawValue, "said": try await agent.run(body["prompt"] as? String ?? "", in: repo)]
                    library.touched(repo)
                }
                reply(cb, nil, value)
            } catch {
                reply(cb, error.localizedDescription, nil)
            }
        }
    }

    private func reply(_ cb: Int, _ error: String?, _ value: [String: Any]?) {
        guard let a = try? Self.json([cb, error ?? NSNull(), value ?? NSNull()] as [Any]) else { return }
        call("redline.reply(...\(a))")
    }

    private static func rects(_ v: Any?) -> [CGRect] {
        (v as? [[Double]] ?? []).compactMap { $0.count == 4 ? CGRect(x: $0[0], y: $0[1], width: $0[2], height: $0[3]) : nil }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if url.isFileURL || url.scheme == "about" { return decisionHandler(.allow) }
        // GitHub and rule links open in the browser, never inside the review.
        NSWorkspace.shared.open(url)
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        // A new page holds nothing yet; its first load requests can arrive before it says it is ready.
        ready = false
        library.pageReloaded()
    }
}

/// WKUserContentController holds its handler strongly; this keeps the page free to go.
final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { target?.userContentController(c, didReceive: m) }
}

/// The window has no title bar, so the page's header and brand row move it. The page reports where they are and where its controls sit.
final class HostWebView: WKWebView {
    var zones: [CGRect] = []
    var holes: [CGRect] = []

    private func inDragZone(_ e: NSEvent) -> Bool {
        let p = convert(e.locationInWindow, from: nil)
        let pt = isFlipped ? p : CGPoint(x: p.x, y: bounds.height - p.y)
        return zones.contains { $0.contains(pt) } && !holes.contains { $0.insetBy(dx: -2, dy: -2).contains(pt) }
    }

    override func mouseDown(with e: NSEvent) {
        guard inDragZone(e) else { return super.mouseDown(with: e) }
        if e.clickCount == 2 {
            let action = UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") ?? "Maximize"
            if action == "Minimize" { window?.performMiniaturize(nil) } else if action != "None" { window?.zoom(nil) }
        } else {
            window?.performDrag(with: e)
        }
    }
}
