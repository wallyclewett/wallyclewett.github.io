import SwiftUI
import WidgetKit
import XCTest
@testable import WallyWeather

/// Draws every complication with the watch's own letters, on a made-up day (see ../../apple-tv/tests/day.txt), and keeps the pictures. A test can't put one on a watch face, so this is how to see them all.
@MainActor final class PictureTests: XCTestCase {
    private static let kinds = ["wind", "waves", "tide", "best", "sun"], shapes = ["circle", "corner", "wide", "inline"], names = kinds.flatMap { kind in shapes.map { "\(kind) \($0)" } } + ["all wide"]

    /// Each starts now, moves on by itself to the end of tomorrow, and then says it has run out.
    func testEveryComplication() async throws {
        let (brain, glance) = try await ready(); var now: [Cell] = [], later: [Cell] = []
        for name in Self.names {
            let made = await brain.draw(name), drawn = try XCTUnwrap(made, "There's no \(name)"), first = try XCTUnwrap(drawn.left(glance.made).first), last = try XCTUnwrap(drawn.list.last), wordy = name.hasSuffix("inline")
            XCTAssertNotNil(Drawn.sample(name), "Nothing to show for \(name) where you pick it"); XCTAssertLessThanOrEqual(first.at, glance.made + 1, "\(name) starts late")
            XCTAssertTrue(wordy || drawn.list.allSatisfy { !$0.nodes.isEmpty }, "\(name) is sometimes blank"); XCTAssertTrue(drawn.list.allSatisfy { !$0.say.isEmpty }, "\(name) sometimes says nothing")
            XCTAssertTrue(last.say.contains("No forecast") || last.say == "Open to refresh", "\(name) ends by saying “\(last.say)”"); XCTAssertGreaterThan(last.at, glance.end - 7 * 3600, "\(name) stops too soon")
            now.append(Cell(name: name, face: first))
            for hours in [1.0, 4, 9, 20] { if let face = drawn.left(glance.made + hours * 3600).first { later.append(Cell(name: name, face: face, when: "in \(Int(hours)) h")) } }
            later.append(Cell(name: name, face: last, when: "run out"))
        }
        keep(Board(cells: now, across: 4), "Complications"); keep(Board(cells: now, across: 4).environment(\.isLuminanceReduced, true), "Complications, wrist down"); keep(Board(cells: now, across: 4).environment(\.widgetRenderingMode, .accented), "Complications, on a face of one colour")
        for kind in Self.kinds + ["all"] { keep(Board(cells: later.filter { $0.name.hasPrefix(kind) }, across: 5), "Complications, \(kind), moving on by itself") }
    }

    /// What it costs, which the watch is strict about. This is on a Mac, so a watch takes several times as long.
    func testWhatItCosts() async throws {
        let before = memory(), start = Work(), (brain, _) = try await ready(), gathered = Work()
        for name in Self.names { await brain.draw(name) }
        let words = String(format: "Asking and thinking: %.2f s of the processor. All %d complications: %.2f s. Memory: %.0f MB more", start.effort - gathered.effort, Self.names.count, gathered.effort, memory() - before)
        let note = XCTAttachment(string: words); note.name = "What it costs"; note.lifetime = .keepAlways; add(note); print(words)
        XCTAssertLessThan(memory() - before, 30, "A complication gets closed if it takes too much")
    }

    /* ---------- Helpers ---------- */
    private func ready() async throws -> (Brain, Brain.Glance) {
        UserDefaults.standard.register(defaults: ["WallyPrelude": try XCTUnwrap(Bundle(for: Self.self).path(forResource: "day", ofType: "txt"))]) // only until the tests are over
        let brain = Brain(); await brain.gather(patience: 20)
        let glance: Brain.Glance? = await brain.ask("glance"); return (brain, try XCTUnwrap(glance, "The brain says nothing"))
    }
    private func keep(_ view: some View, _ name: String) {
        let maker = ImageRenderer(content: view); maker.scale = 3
        guard let picture = maker.uiImage else { return XCTFail("No picture of \(name)") }
        let it = XCTAttachment(image: picture); it.name = name; it.lifetime = .keepAlways; add(it)
    }
    private func memory() -> Double { // in MB
        var about = task_vm_info_data_t(), size = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        _ = withUnsafeMutablePointer(to: &about) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(size)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &size) } }
        return Double(about.phys_footprint) / 1_048_576
    }
}

/// A complication as it is at some time, and what goes with it.
private struct Cell: Identifiable {
    let name: String, face: Drawn.Face; var when = ""
    var id: String { name + when }
    var shape: String { String(name.split(separator: " ")[1]) }
    var note: String { [when, face.label ?? ""].filter { !$0.isEmpty }.joined(separator: ": ") }
}
private struct Board: View {
    let cells: [Cell], across: Int
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ForEach(Array(stride(from: 0, to: cells.count, by: across)), id: \.self) { row in
                HStack(alignment: .top, spacing: 12) {
                    ForEach(cells[row..<min(row + across, cells.count)]) { cell in
                        let size = Inks.size(cell.shape)
                        VStack(alignment: .leading, spacing: 3) {
                            if cell.shape == "inline" { Text(verbatim: cell.face.say).font(.system(size: 14, weight: .medium, design: .rounded)).frame(width: 200, alignment: .leading) }
                            else { Picture(nodes: cell.face.nodes, size: size).frame(width: size.width, height: size.height) }
                            Text(verbatim: cell.note).font(.system(size: 9)).foregroundStyle(.gray)
                        }
                    }
                }
            }
        }
        .foregroundStyle(.white).padding(14).background(.black).fixedSize()
    }
}
