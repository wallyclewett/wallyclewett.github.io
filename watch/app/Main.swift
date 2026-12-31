import SwiftUI

/// Four screens, side by side: the wind, the waves, what's good, and the tide and sun. Turning the crown moves them all through today and tomorrow. The last one has the switches.
struct Main: View {
    @ObservedObject var model: Model
    let run: () async -> Void
    @Environment(\.scenePhase) private var phase

    var body: some View {
        NavigationStack(path: $model.path) {
            TabView(selection: $model.page) {
                ForEach(Model.pages, id: \.self) { name in Sheet(name: name, model: model).tag(name) }
                Switches(model: model).tag("switches")
            }
            .tabViewStyle(.page)
            .navigationDestination(for: String.self) { _ in Sheet(name: "about", model: model) }
        }
        .onOpenURL { model.go(to: $0) }
        .task(id: phase) { if phase == .active { await run() } }
    }
}

/// A screen the brain has drawn, with somewhere to press on each thing that opens.
struct Sheet: View {
    let name: String
    @ObservedObject var model: Model
    @FocusState private var turning: Bool
    @Environment(\.scenePhase) private var phase

    var body: some View {
        let screen = model.screens[name], size = CGSize(width: screen?.size[0] ?? 198, height: screen?.size[1] ?? 242), front = name == (model.path.isEmpty ? model.page : "about")
        let old = !Brain.pretending && (phase != .active || Date.now.timeIntervalSince1970 - (screen?.made ?? 0) > 120) // then it says what time it's from, not "Now"
        GeometryReader { room in
            let scale = min(room.size.width / size.width, room.size.height / size.height)
            ZStack {
                Picture(nodes: screen?.k ?? [], size: size, old: old).accessibilityElement(children: .ignore).accessibilityLabel(Text(verbatim: screen?.say ?? "")).accessibilityIdentifier(name)
                    .focusable().focused($turning) // the crown only turns what has the focus
                    .digitalCrownRotation(detent: $model.turned, from: 0, through: model.most, by: 1, sensitivity: .medium, isContinuous: false, isHapticFeedbackEnabled: true)
                ForEach(screen?.spots ?? []) { spot in
                    Button { model.path = [spot.a] } label: { Color.white.opacity(0.001).contentShape(Rectangle()) }
                        .buttonStyle(.plain).frame(width: 48 * scale, height: (spot.d + 12) * scale)
                        .position(x: room.size.width / 2 + (spot.x - size.width / 2) * scale, y: room.size.height / 2 + (spot.y + 6 - size.height / 2) * scale)
                        .accessibilityLabel(Text(verbatim: spot.say)).accessibilityIdentifier(spot.a)
                }
                if model.screens.isEmpty { ProgressView() }
            }
        }
        .ignoresSafeArea()
        .onAppear { turning = front }.onChange(of: front) { turning = front }
    }
}

/// What you'd rather not see, the units, and how well it's keeping up.
struct Switches: View {
    @ObservedObject var model: Model

    var body: some View {
        List {
            Section("Show") { ForEach(model.switches.dropLast()) { toggle($0) } }
            Section("Wind") { ForEach(model.switches.suffix(1)) { toggle($0) } }
            Section {
                if let looks = model.looks {
                    LabeledContent("Updates in the last day", value: "\(looks.count)")
                    LabeledContent("Longest wait", value: "\(looks.longest) min")
                }
            } header: { Text("Keeping up") } footer: { Text("A solid ring or line has been measured. A dotted one is the forecast.") }
        }
    }
    private func toggle(_ it: Model.Switch) -> some View { Toggle(it.name, isOn: Binding(get: { it.on }, set: { _ in model.flip(it.k) })) }
}
