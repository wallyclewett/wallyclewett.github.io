import SwiftUI
import WidgetKit

/// The complications. The app draws them each time it gets the news (see app/Keeper.swift), and they only have to show the right one for the time. If the app hasn't been able to for a while, they get the news themselves.
@main struct Faces: WidgetBundle {
    var body: some Widget { Wind(); Tide(); Best(); Sun(); Everything() }
}

private let shapes: [WidgetFamily] = [.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline]
struct Wind: Widget { var body: some WidgetConfiguration { complication("wind", "Wind", "How hard it’s blowing, and where from. A solid ring has been measured in the last hour. A dotted one is the forecast.") } }
struct Tide: Widget { var body: some WidgetConfiguration { complication("tide", "Tide", "How high the tide is, and when it turns.") } }
struct Best: Widget { var body: some WidgetConfiguration { complication("best", "Best thing to do", "What’s good right now, or what’s next, with its stars.") } }
struct Sun: Widget { var body: some WidgetConfiguration { complication("sun", "Sunrise and sunset", "The next one, and how good the clouds should make it.") } }
struct Everything: Widget { var body: some WidgetConfiguration { complication("all", "Wind, tide and what’s best", "All three at once.", [.accessoryRectangular]) } }

private func complication(_ kind: String, _ name: LocalizedStringKey, _ about: LocalizedStringKey, _ families: [WidgetFamily] = shapes) -> some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: Times(kind: kind)) { moment in
        Complication(face: moment.face).widgetURL(URL(string: "wally://\(kind)")).containerBackground(.black, for: .widget)
    }
    .configurationDisplayName(name).description(about).supportedFamilies(families)
}

struct Moment: TimelineEntry {
    let date: Date, face: Drawn.Face?
    var relevance: TimelineEntryRelevance? { face?.score.map { TimelineEntryRelevance(score: $0, duration: 0) } }
}

struct Times: TimelineProvider {
    let kind: String

    func placeholder(in context: Context) -> Moment { Moment(date: .now, face: Drawn.sample(Drawn.name(kind, context.family))) }
    func getSnapshot(in context: Context, completion: @escaping (Moment) -> Void) {
        let name = Drawn.name(kind, context.family), now = Date.now
        completion(Moment(date: now, face: Drawn.read(name)?.left(now.timeIntervalSince1970).first ?? Drawn.sample(name)))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Moment>) -> Void) {
        let name = Drawn.name(kind, context.family)
        Task {
            var drawn = Drawn.read(name); let late = (drawn?.made ?? 0) < Date.now.timeIntervalSince1970 - 25 * 60
            if late, let fresh = await News.shared.draw(name) { drawn = fresh }
            let now = Date.now, faces = drawn?.left(now.timeIntervalSince1970) ?? []
            let moments = faces.enumerated().map { i, face in Moment(date: i == 0 ? now : Date(timeIntervalSince1970: face.at), face: face) }
            // The app looks first. This is a few minutes later, in case it couldn't.
            let again = max(Date(timeIntervalSince1970: (drawn?.next ?? 0) + 5 * 60), now.addingTimeInterval(15 * 60))
            completion(Timeline(entries: moments.isEmpty ? [Moment(date: now, face: nil)] : moments, policy: .after(again)))
        }
    }
}

/// The complications' own way of getting the news. However many ask at about the same time, it only goes round once.
actor News {
    static let shared = News()
    private var round: Task<Brain, Never>?, began = Date.distantPast

    func draw(_ name: String) async -> Drawn? {
        if round == nil || began.timeIntervalSinceNow < -5 * 60 {
            began = .now; round = nil // the last brain goes before the next one comes
            round = Task { let brain = Brain(); await brain.gather(patience: 12); _ = await brain.say("glance"); return brain }
        }
        return await round?.value.draw(name)
    }
}

struct Complication: View {
    let face: Drawn.Face?
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let shape = Drawn.shape(family)
        if shape == "inline" { Text(verbatim: face?.say ?? "Open Wally Weather") }
        else if let face {
            let picture = Picture(nodes: face.nodes, size: Inks.size(shape)).accessibilityElement(children: .ignore).accessibilityLabel(Text(verbatim: face.say))
            if let label = face.label { picture.widgetLabel { Text(verbatim: label) } } else { picture }
        } else { Image("sail").resizable().renderingMode(.template).scaledToFit().accessibilityLabel("Open Wally Weather") }
    }
}
