import CoreLocation
import UIKit

/// Where you are, for the blue dot on the page's map and how far each beach is. The page asks for it (wallyweather/here.js), iOS asks you the once, and each place goes to the page and nowhere else.
/// It only looks while the app is on show, and it keeps nothing: the page forgets where you were as well.
@MainActor final class Where: NSObject, CLLocationManagerDelegate {
    static let shared = Where()
    /// Tells the page where you are, or why it can't say.
    var tell: (String) -> Void = { _ in }

    private lazy var finder: CLLocationManager = { let it = CLLocationManager(); it.delegate = self; it.desiredAccuracy = kCLLocationAccuracyNearestTenMeters; it.pausesLocationUpdatesAutomatically = false; return it }() // near enough for a beach, and this stops it itself: see `away`
    private var wanted = false, showing = true, looking = false, found = false, turn = 0 // the page wants it, the app's on show, it's looking, it has found you since it started to, and which go this is

    /* ---------- What the page says ---------- */
    func hear(_ said: [String: Any]) {
        switch said["where"] as? String {
        case "how": say(["may": may]) // so the page only starts by itself when nobody has to be asked
        case "start": wanted = true; look()
        case "stop": wanted = false; rest()
        case "settings": if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
        default: break
        }
    }
    /// The app has gone out of sight, and it's back. iOS's own question doesn't count as leaving.
    func away() { showing = false; rest() }
    func back() { if !showing { showing = true; look() } }

    private var may: String { switch finder.authorizationStatus { case .notDetermined: return "ask"; case .denied, .restricted: return "no"; default: return "yes" } }
    private func look() {
        guard wanted, showing else { return }
        switch may {
        case "ask": finder.requestWhenInUseAuthorization() // iOS asks, the once, and only for while the app's in use. The answer comes to `locationManagerDidChangeAuthorization`
        case "no": wanted = false; say(["no": "denied"])
        default:
            guard !looking else { return }
            looking = true; found = false; turn += 1; finder.startUpdatingLocation()
            let mine = turn; DispatchQueue.main.asyncAfter(deadline: .now() + 20) { [weak self] in if let self, looking, !found, turn == mine { say(["no": "lost"]) } } // as long as the page gives a browser
        }
    }
    private func rest() { if looking { looking = false; finder.stopUpdatingLocation() } }
    private func say(_ word: [String: Any]) { if let data = try? JSONSerialization.data(withJSONObject: word), let text = String(data: data, encoding: .utf8) { tell(text) } }

    /* ---------- What iOS says ---------- */
    /// It says so once as soon as it's made, with nothing yet to answer.
    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) { DispatchQueue.main.async { [self] in if may != "ask" { look() } } }
    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations places: [CLLocation]) {
        guard let place = places.last, place.horizontalAccuracy >= 0, place.timestamp.timeIntervalSinceNow > (place.horizontalAccuracy > 500 ? -1800 : -15) else { return } // the first is often where you were last time. With Precise Location off it only looks a few times an hour
        let at = [place.coordinate.latitude, place.coordinate.longitude], within = place.horizontalAccuracy
        DispatchQueue.main.async { [self] in if looking { found = true; say(["at": at, "within": within]) } }
    }
    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        let why = (error as? CLError)?.code
        DispatchQueue.main.async { [self] in
            if why == .denied { wanted = false; rest(); say(["no": "denied"]) } // Location Services is off for the whole device, say
            else if why != .locationUnknown, looking, !found { say(["no": "lost"]) } // "unknown" only means not yet: it keeps trying
        }
    }
}
