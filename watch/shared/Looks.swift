import Foundation

/// When the news has come over the last day, whichever way it came. The app's last page shows it, so you can see for yourself how well your watch face keeps up.
enum Looks {
    private static let day = 24 * 3600.0
    /// All of the last day's, and the one before them, to know how long the first of them took.
    private static var all: [Double] {
        let list = Shelf.read("looks").flatMap { try? JSONDecoder().decode([Double].self, from: $0) } ?? [], from = Date.now.timeIntervalSince1970 - day
        return list.filter { $0 < from }.suffix(1) + list.filter { $0 >= from }
    }
    /// The complications look for this too: it says there's something new to draw from.
    static func add() { if let data = try? JSONEncoder().encode(all + [Date.now.timeIntervalSince1970]) { Shelf.write(data, "looks") } }
    static var last: Date { Shelf.made("looks") }

    /// How many there were in the last day, and the longest wait for one, in minutes. The wait since the last counts too.
    static func sum() -> (count: Int, longest: Int)? {
        let all = all, now = Date.now.timeIntervalSince1970, waits = zip(all, all.dropFirst() + [now]).map { $1 - $0 }
        return all.count < 2 ? nil : (all.filter { $0 >= now - day }.count, Int(waits.max()! / 60))
    }
}
