import Foundation

/// What the app and the complications both use: the last good copy of each feed, what you've switched off, and the pictures for each complication.
/// They share it if the app was signed with the group in config/Group.entitlements. Without that each has its own, and the complications get the news for themselves.
enum Shelf {
    private static let group = "group.io.github.wallyclewett.wallyweather"
    private static let shared = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
    private static let folder: URL = {
        let folder = (shared ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]).appendingPathComponent("wally", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder
    }()
    static func read(_ name: String) -> Data? { try? Data(contentsOf: folder.appendingPathComponent("\(name).json")) }
    static func read(_ name: String, within seconds: TimeInterval) -> Data? {
        let made = try? folder.appendingPathComponent("\(name).json").resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate
        return (made ?? .distantPast).timeIntervalSinceNow > -seconds ? read(name) : nil
    }
    static func write(_ data: Data, _ name: String) { try? data.write(to: folder.appendingPathComponent("\(name).json"), options: .atomic) }

    /// Where what you've switched off is kept, for good.
    static let drawer: UserDefaults = (shared == nil ? nil : UserDefaults(suiteName: group)) ?? .standard

    /// Something that comes with the app, such as "tides/2026.json".
    static func carried(_ path: String) -> URL { Bundle.main.bundleURL.appendingPathComponent(path) }
}
