import AppKit

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    private var window: NSWindow!
    private let library = Library()
    private var page: Page!
    private var editorMenu = NSMenu(title: "Open Files In")

    func applicationDidFinishLaunching(_ n: Notification) {
        NSApp.setActivationPolicy(.regular)
        buildMenu()
        page = Page(library: library)
        page.onAdd = { [weak self] in self?.addRepository(nil) }

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1380, height: 880),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        window.title = "redline"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 820, height: 520)
        window.backgroundColor = NSColor(name: nil) { $0.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
            ? NSColor(srgbRed: 0x12 / 255, green: 0x12 / 255, blue: 0x11 / 255, alpha: 1)
            : NSColor(srgbRed: 0xfb / 255, green: 0xfa / 255, blue: 0xf6 / 255, alpha: 1) }
        window.contentView = page.web
        window.delegate = self
        window.isReleasedWhenClosed = false
        window.center()
        window.setFrameAutosaveName("main")
        placeTrafficLights()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        page.message("Reading your changes", loading: true)
        Task {
            do {
                try page.show(manifest: try await library.manifest())
            } catch {
                page.message(error.localizedDescription)
            }
        }
        Timer.scheduledTimer(withTimeInterval: 300, repeats: true) { [weak self] _ in
            Task { @MainActor in await self?.library.refreshPulls() }
        }
    }

    /// Folders dropped on the Dock icon or sent with `open -a Redline <folder>`.
    func application(_ sender: NSApplication, open urls: [URL]) {
        library.add(urls.filter { (try? $0.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true })
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    private var lastActive = Date()
    func applicationDidBecomeActive(_ n: Notification) {
        // Coming back after a while: someone may have asked for a review or pushed.
        guard Date().timeIntervalSince(lastActive) > 60 else { return }
        lastActive = Date()
        Task { await library.refreshPulls() }
    }

    func applicationDidResignActive(_ n: Notification) { lastActive = Date() }

    // MARK: Traffic lights

    /// Centers the window buttons in the page's 52 pt header row, the way the site's header and brand row are laid out.
    private func placeTrafficLights() {
        guard let close = window.standardWindowButton(.closeButton), let bar = close.superview?.superview else { return }
        let height: CGFloat = 52
        var f = bar.frame
        f.size.height = height
        f.origin.y = window.frame.height - height
        bar.frame = f
        for (i, kind) in [NSWindow.ButtonType.closeButton, .miniaturizeButton, .zoomButton].enumerated() {
            guard let b = window.standardWindowButton(kind) else { continue }
            b.setFrameOrigin(NSPoint(x: 18 + CGFloat(i) * 20, y: (height - b.frame.height) / 2))
        }
    }

    func windowDidResize(_ n: Notification) { placeTrafficLights() }
    func windowDidEnterFullScreen(_ n: Notification) { page.setFullScreen(true) }
    func windowDidExitFullScreen(_ n: Notification) { placeTrafficLights(); page.setFullScreen(false) }

    // MARK: Actions

    @objc func addRepository(_ sender: Any?) {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.allowsMultipleSelection = true
        panel.prompt = "Add"
        panel.message = "Choose repositories to review. redline watches them and updates as you save."
        panel.beginSheetModal(for: window) { [weak self] r in
            guard r == .OK, let self else { return }
            self.library.add(panel.urls)
        }
    }

    @objc func refresh(_ sender: Any?) {
        Task { await library.refreshAll() }
    }

    @objc func reloadPage(_ sender: Any?) {
        page.message("Reading your changes", loading: true)
        Task {
            do { try page.show(manifest: try await library.manifest()) } catch { page.message(error.localizedDescription) }
        }
    }

    @objc func chooseEditor(_ sender: NSMenuItem) {
        guard let e = sender.representedObject as? String else { return }
        UserDefaults.standard.set(e, forKey: "editor")
        for item in editorMenu.items { item.state = item.representedObject as? String == e ? .on : .off }
    }

    // MARK: Menu

    private func buildMenu() {
        let main = NSMenu()
        func submenu(_ title: String, _ items: [NSMenuItem]) {
            let m = NSMenu(title: title)
            items.forEach(m.addItem)
            let holder = NSMenuItem(title: title, action: nil, keyEquivalent: "")
            holder.submenu = m
            main.addItem(holder)
        }
        func item(_ title: String, _ action: Selector?, _ key: String = "", _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let i = NSMenuItem(title: title, action: action, keyEquivalent: key)
            i.keyEquivalentModifierMask = mods
            return i
        }

        submenu("redline", [
            item("About redline", #selector(NSApplication.orderFrontStandardAboutPanel(_:))),
            .separator(),
            item("Hide redline", #selector(NSApplication.hide(_:)), "h"),
            item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            item("Show All", #selector(NSApplication.unhideAllApplications(_:))),
            .separator(),
            item("Quit redline", #selector(NSApplication.terminate(_:)), "q"),
        ])

        let current = Editor.current.rawValue
        for e in Editor.allCases {
            let i = NSMenuItem(title: e.label, action: #selector(chooseEditor(_:)), keyEquivalent: "")
            i.representedObject = e.rawValue
            i.target = self
            i.state = e.rawValue == current ? .on : .off
            if !e.installed { i.action = nil }
            editorMenu.addItem(i)
        }
        let editorItem = NSMenuItem(title: "Open Files In", action: nil, keyEquivalent: "")
        editorItem.submenu = editorMenu
        let add = item("Add Repository…", #selector(addRepository(_:)), "o")
        add.target = self
        submenu("File", [add, .separator(), editorItem, .separator(), item("Close Window", #selector(NSWindow.performClose(_:)), "w")])

        submenu("Edit", [
            item("Undo", Selector(("undo:")), "z"),
            item("Redo", Selector(("redo:")), "z", [.command, .shift]),
            .separator(),
            item("Cut", #selector(NSText.cut(_:)), "x"),
            item("Copy", #selector(NSText.copy(_:)), "c"),
            item("Paste", #selector(NSText.paste(_:)), "v"),
            item("Select All", #selector(NSText.selectAll(_:)), "a"),
        ])

        let refresh = item("Refresh", #selector(refresh(_:)), "r")
        refresh.target = self
        let reload = item("Reload Everything", #selector(reloadPage(_:)), "r", [.command, .shift])
        reload.target = self
        submenu("View", [refresh, reload, .separator(), item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])

        let win = NSMenu(title: "Window")
        win.addItem(item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"))
        win.addItem(item("Zoom", #selector(NSWindow.performZoom(_:))))
        let winItem = NSMenuItem(title: "Window", action: nil, keyEquivalent: "")
        winItem.submenu = win
        main.addItem(winItem)
        NSApp.windowsMenu = win
        NSApp.mainMenu = main
    }
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    let delegate = AppDelegate()
    app.delegate = delegate
    app.run()
}
