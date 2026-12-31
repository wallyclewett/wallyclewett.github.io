import AppIntents
import SwiftUI
import WidgetKit

/// The complications. The app draws them each time it gets the news (see app/App.swift), and they only have to show the right one for the time. If the app has missed a look, they get the news themselves.
@main struct Faces: WidgetBundle {
    var body: some Widget { Wind(); Waves(); Tide(); Best(); Sun(); Everything() }
}

private let shapes: [WidgetFamily] = [.accessoryCircular, .accessoryCorner, .accessoryRectangular, .accessoryInline]
struct Wind: Widget { var body: some WidgetConfiguration { complication("wind", "Wind", "How hard it’s blowing, and where from. A solid ring has been measured in the last hour. A dotted one is the forecast.") } }
struct Waves: Widget { var body: some WidgetConfiguration { complication("waves", "Waves", "How high they are, how many seconds apart, and where from. A solid ring has been measured in the last two hours. A dotted one is the forecast.") } }
struct Tide: Widget { var body: some WidgetConfiguration { complication("tide", "Tide", "How high the tide is, and when it turns.") } }
struct Best: Widget { var body: some WidgetConfiguration { complication("best", "Best thing to do", "What’s good right now, or what’s next, with its stars.") } }
struct Sun: Widget { var body: some WidgetConfiguration { complication("sun", "Sunrise and sunset", "The next one, and how good the clouds should make it.") } }
struct Everything: Widget { var body: some WidgetConfiguration { complication("all", "Wind, tide and what’s best", "All three at once.", [.accessoryRectangular]) } }

@MainActor private func complication(_ kind: String, _ name: LocalizedStringKey, _ about: LocalizedStringKey, _ families: [WidgetFamily] = shapes) -> some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: Times(kind: kind)) { moment in
        Complication(face: moment.face).widgetURL(URL(string: "wally://\(kind)")).containerBackground(Inks.colour(moment.face?.behind ?? "#000000", "colour"), for: .widget)
    }
    .configurationDisplayName(name).description(about).supportedFamilies(families)
}

struct Moment: TimelineEntry { let date: Date, face: Drawn.Face? }

struct Times: TimelineProvider {
    let kind: String

    // The watch shows this while it's waiting, and to anyone who hides what's private. So it's only the sail: made-up numbers belong nowhere but the list you pick from.
    func placeholder(in context: Context) -> Moment { Moment(date: .now, face: nil) }
    func getSnapshot(in context: Context, completion: @escaping (Moment) -> Void) {
        let name = Drawn.name(kind, context.family), now = Date.now
        completion(Moment(date: now, face: Drawn.read(name)?.left(now.timeIntervalSince1970).first ?? (context.isPreview ? Drawn.sample(name) : nil)))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Moment>) -> Void) {
        let name = Drawn.name(kind, context.family)
        Task {
            var drawn = Drawn.read(name)
            // The app looks first. If it hasn't managed to by ten minutes after, this does.
            let late = drawn.map { $0.due.addingTimeInterval(9 * 60) < .now } ?? true, asking = late && Looks.last.timeIntervalSinceNow < -20 * 60
            if asking || Looks.last > Shelf.made(name), let fresh = await News.shared.draw(name, asking: asking) { drawn = fresh }
            let now = Date.now, faces = drawn?.left(now.timeIntervalSince1970) ?? [], again = max(drawn?.due.addingTimeInterval(10 * 60) ?? now, now.addingTimeInterval(15 * 60))
            let moments = faces.enumerated().map { i, face in Moment(date: i == 0 ? now : Date(timeIntervalSince1970: face.at), face: face) }
            completion(Timeline(entries: moments.isEmpty ? [Moment(date: now, face: nil)] : moments, policy: .after(again)))
        }
    }
    /// When to bring this one to the top of the watch's own pile of cards. The watch asks now and then, and whenever the app has worked it out again.
    @available(watchOS 11.0, *) func relevance() async -> WidgetRelevance<Void> { WidgetRelevance(Worth.times(kind).map { WidgetRelevanceAttribute(context: .date(from: $0.from, to: $0.to)) }) }
}

/// The complications' own way of getting the news, or of drawing what the app got but had no time to draw. However many ask at about the same time, it only goes round once.
actor News {
    static let shared = News()
    private var round: Task<Brain, Never>?, began = Date.distantPast, busy = 0

    func draw(_ name: String, asking: Bool) async -> Drawn? {
        // The watch stops a complication that takes too much time or memory, and it can't say so. It leaves this mark behind if that happens, and then the next two hours are up to the app.
        if busy == 0 { guard Shelf.read("trying", within: 2 * 3600) == nil else { return nil }; Shelf.write(Data(), "trying") }
        busy += 1; defer { busy -= 1; if busy == 0 { Shelf.clear("trying") } }
        if round == nil || began.timeIntervalSinceNow < (asking ? -5 * 60 : Looks.last.timeIntervalSinceNow) {
            began = .now; round = nil // the last brain goes before the next one comes
            round = Task {
                let brain = Brain(); if asking { await brain.gather(patience: 12) }
                let glance: Brain.Glance? = await brain.ask("glance"); if asking, let glance, let news = glance.news, glance.made - news < 60 { Looks.add(); began = .now; await brain.weigh() }
                return brain
            }
        }
        return await round?.value.draw(name)
    }
}

struct Complication: View {
    let face: Drawn.Face?
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let shape = Drawn.shape(family)
        if shape == "inline" { Text(verbatim: face?.say ?? "Open Wally Weather").unredacted() }
        else if let face {
            let picture = Picture(nodes: face.nodes, size: Inks.size(shape)).accessibilityElement(children: .ignore).accessibilityLabel(Text(verbatim: face.say))
            if let label = face.label { picture.widgetLabel { Text(verbatim: label) } } else { picture }
        } else { Image("sail").resizable().renderingMode(.template).scaledToFit().unredacted().accessibilityLabel("Open Wally Weather") }
    }
}
