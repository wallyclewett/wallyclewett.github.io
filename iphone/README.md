# Wally Weather for iPhone and iPad

[The page](https://wallyclewett.github.io/wallyweather/), full screen, in an app of its own. On an iPhone it's four screens with a bar along the bottom: Now, Map, Today and Tomorrow. Turn the phone on its side and the day's graphs fill the screen. On an iPad the whole page shows. It opens at once, with or without internet. It needs iOS 17 or later.

The app is a thin shell round the page, so a new version of the page shows up in the app by itself, the second time you open it. Only a change to the shell needs a new app.

It can also give you a nudge: "Good sail from 1 pm", an hour ahead, or at 7 the evening before for anything that starts before 8 am. Each is off until you switch it on, at the foot of an activity's card or in Options > Nudges.

And it can say good morning: "Surf at Dicky Beach ★★★ until 7:30 am, then sail ★★★ from 1 pm. 30°, showers about." That's one a day, at 5, 6, 7 or 8 am, with no sound. The foot of the Now screen offers it once, and after that the switch is in Options > Nudges.

On the map it can show where you are, as a blue dot, and each beach's card says how far away it is. Press the arrow on the map and iOS asks, the once. Your location stays on the device: the app hands it to the page and nowhere else, only while it's open, and nothing keeps it. Options > My location turns it off.

## Put it on your iPhone

You need a Mac with Xcode, which is free in the Mac App Store.

1. **Get the code.** On GitHub, choose this branch, then Code > Download ZIP. Open `iphone/WallyWeather.xcodeproj`.
2. **Sign in.** In Xcode > Settings > Apple Accounts, add your Apple Account. A free one will do.
3. **Sign the app.** Click WallyWeather at the top of the sidebar, then Signing & Capabilities, and choose your name as the team.
4. **Plug in the iPhone.** Unlock it and choose Trust. Then turn on [Developer Mode](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device), in Settings > Privacy & Security, and let it restart.
5. **Run it.** Choose the iPhone in the list of devices at the top of the window and press Run, the triangle. If the iPhone says it doesn't trust the developer, go to Settings > General > VPN & Device Management and choose your name.

With a free account the app stops opening after 7 days, until you press Run again. The [Apple TV app's notes](../apple-tv/README.md) say how to get past that, and how to share it with family and friends.

## What's here

| Folder | What it holds |
| --- | --- |
| `app` | The app. `Main.swift` is the bar. `Page.swift` is the page: its cover while it starts, pulling down to refresh, links, and what to say with no internet. `Nudges.swift` hands iOS what to say and when, and `Brain.swift` works that out when there's no page to ask. `Where.swift` finds where you are for the map, when the page asks |
| `config` | The app's settings: the sites it belongs with, its links, and the menu under its icon |
| `tests` | Uses the app with a pretend finger, on the Apple TV tests' made-up day |
| `brain`, `shared` | The page's sums, bundled into one file for the app to run by itself. After any change to them, here or in the page, run `node iphone/tools/assets.mjs brain` |
| `widgets` | Home Screen and Lock Screen widgets, drawn but not in the app yet |
| `tools` | Makes `shared/brain.txt`, and shows the widgets in a browser: serve the repository's root and open `/iphone/tools/preview.html` |

To run the tests, serve the repository's root (`python3 -m http.server 8124`), choose an iPhone or iPad simulator, then Product > Test. They look at the page on your Mac, not the one on the website.

## How the nudges work

[`nudge.js`](../wallyweather/nudge.js) decides what to say and when, from the same plan the screens show. While the app is open the page hands iOS its list for today and tomorrow, and iOS says each one on time, even with the app shut. One that's old by then says how old: "Forecast from 9 pm yesterday".

The good morning has the day's two best in it, or what's good ashore on a poor day for the water. Any other nudge due within half an hour goes in it. The list holds three mornings, so it keeps coming for a day or two if you never open the app.

iOS also lets the app look again by itself now and then. Then `Brain.swift` runs the same sums with no page, so the list keeps up with the forecast. [iOS decides when](https://developer.apple.com/documentation/uikit/using-background-tasks-to-update-your-app), and it may be hours apart. That's why there's no nudge for a southerly: it could come too late to trust.

## How the page and the app talk

The page's side is [`phone.js`](../wallyweather/phone.js). It does nothing on the website. An older page that says none of this still works: it shows whole, with no bar.

| The page says | And the app |
| --- | --- |
| `tabs` | Puts them in the bar, or hides it if there are none |
| `tab` | Picks that one, because the page moved there by itself |
| `look` | Wears the colours past the page's ends, light or dark, and stops scrolling where a screen fits whole |
| `sheet` | Hides the bar while a card is open |
| `feel` | Taps your finger |
| `ready` | Lifts the cover |
| `nudge` | Says whether it's allowed to (`how`), asks you (`ask`) or opens Settings (`settings`) |
| `nudges` | Swaps everything still to be said for this list, unless it has seen a newer forecast |
| `keep` | Remembers what's switched on and off, for when it looks again by itself |

| The app asks for | And the page |
| --- | --- |
| `show` | Goes to one of its tabs |
| `open` | Opens a card: `radar`, `likes`, `nudges` or an activity |
| `refresh` | Asks every feed again, and says how it went |
| `top` | Scrolls to the top |
| `nudged` | Shows when the next one comes, or that notifications are off. It's also told what this app can do (`can`), so it doesn't offer a good morning to an older app |

Links work too: `wallyweather://map` opens the map, and `wallyweather://radar` the rain radar.
