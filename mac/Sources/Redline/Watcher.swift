import CoreServices
import Foundation

/// Watches repositories with FSEvents and reports which one changed, once things settle.
final class RepoWatcher {
    private var stream: FSEventStreamRef?
    private var roots: [String] = []
    private var pending = Set<String>()
    private var timer: DispatchWorkItem?
    private let onChange: (Set<String>) -> Void

    init(onChange: @escaping (Set<String>) -> Void) { self.onChange = onChange }

    deinit { stop() }

    func watch(_ paths: [String]) {
        guard paths != roots else { return }
        stop()
        roots = paths
        guard !paths.isEmpty else { return }
        var ctx = FSEventStreamContext(version: 0, info: Unmanaged.passUnretained(self).toOpaque(), retain: nil, release: nil, copyDescription: nil)
        let callback: FSEventStreamCallback = { _, info, count, paths, _, _ in
            guard let info else { return }
            let me = Unmanaged<RepoWatcher>.fromOpaque(info).takeUnretainedValue()
            let list = unsafeBitCast(paths, to: NSArray.self) as? [String] ?? []
            me.received(Array(list.prefix(count)))
        }
        let flags = UInt32(kFSEventStreamCreateFlagUseCFTypes | kFSEventStreamCreateFlagFileEvents | kFSEventStreamCreateFlagNoDefer)
        stream = FSEventStreamCreate(nil, callback, &ctx, paths as CFArray, FSEventStreamEventId(kFSEventStreamEventIdSinceNow), 0.3, flags)
        if let stream {
            FSEventStreamSetDispatchQueue(stream, .main)
            FSEventStreamStart(stream)
        }
    }

    func stop() {
        if let stream {
            FSEventStreamStop(stream)
            FSEventStreamInvalidate(stream)
            FSEventStreamRelease(stream)
        }
        stream = nil
        roots = []
    }

    /// Git's object store and logs churn on every fetch; only the index, HEAD and refs say the work changed.
    static func matters(_ path: String) -> Bool {
        guard let r = path.range(of: "/.git/") else { return !path.hasSuffix("/.git") }
        let inner = path[r.upperBound...]
        return inner == "index" || inner == "HEAD" || inner.hasPrefix("refs/")
    }

    private func received(_ paths: [String]) {
        for p in paths where Self.matters(p) {
            if let root = roots.first(where: { p == $0 || p.hasPrefix($0 + "/") }) { pending.insert(root) }
        }
        guard !pending.isEmpty else { return }
        timer?.cancel()
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            let changed = self.pending
            self.pending.removeAll()
            self.onChange(changed)
        }
        timer = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8, execute: work)
    }
}
