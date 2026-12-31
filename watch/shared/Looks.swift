import Foundation

/// When the news has come over the last day, whichever way it came. The app's last page shows it, so you can see for yourself how well your watch face keeps up.
enum Looks {
    private static var day: [Double] { let now = Date.now.timeIntervalSince1970; return (Shelf.read("looks").flatMap { try? JSONDecoder().decode([Double].self, from: $0) } ?? []).filter { now - $0 < 24 * 3600 } }
    /// The complications look for this too: it says there's something new to draw from.
    static func add() { if let data = try? JSONEncoder().encode(day + [Date.now.timeIntervalSince1970]) { Shelf.write(data, "looks") } }
    static var last: Date { Shelf.made("looks") }

    /// How many there were in the last day, and the longest wait for one, in minutes.
    static func sum() -> (count: Int, longest: Int)? {
        let day = day, waits = zip(day, day.dropFirst() + [Date.now.timeIntervalSince1970]).map { $1 - $0 }
        return day.count < 2 ? nil : (day.count, Int(waits.max()! / 60))
    }
}
