# Wally Weather for Apple Watch

The wind, the waves, the tide, the best thing to do and the next sunrise or sunset, on your watch face. Turn the crown in the app to go through today and tomorrow. It does its sums with the same code as [the page](https://wallyclewett.github.io/wallyweather/), so the two always agree. It runs on the watch by itself, without the iPhone app, and needs watchOS 10 or later.

It hasn't been on a real watch yet. [What only a real watch can show](#what-only-a-real-watch-can-show) says what to look out for.

## Can you trust it?

A number that has stopped moving is worse than no number. So:

- **A solid ring was measured in the last hour. A dotted one is the forecast.** Waves change slowly, so theirs counts for two hours. The tide, the sun and the pool's shade come from tables and sums, so they don't need updates.
- **It never freezes.** Each update brings the pictures for every moment from now to the end of tomorrow, and the watch face moves on through them by itself. If no more updates came, it would still be within 3 knots about 85% of the time, three hours on or twelve. A frozen number is down to 73% after three hours and 46% after twelve. (That's tested on the airport's wind, which the Passage's is worked out from, with Cape Moreton's: see [thirds.js](../wallyweather/thirds.js).) That's from a year of readings at the airport. Waves are kinder: half a year at the Caloundra buoy says they'd be within 20 cm more than nine times in ten, a whole day on. (Both used the forecasts Open-Meteo has on file, which are the freshest for each hour, so a real day ahead will be a little worse.)
- **It warns of a southerly up to eight hours ahead,** from the forecast it already has, so it doesn't need the app open. Over the same year there were 48 warnings. The southerly was here by the hour named nine times out of ten, and within three hours more in all but one. They gave about half of all the southerlies, and eight in ten of those that reached 15 knots.
- **"Now" means now.** When you lower your wrist the watch stops the app but leaves it on show, so "Now" changes to the time it's from, such as "At 2:05 pm".
- **What it says is still true.** A new picture comes up the minute a reading turns an hour old, the tide turns or the sun sets, so a time that has passed doesn't stay on your wrist.
- **When it runs out, it says so:** "Tap to refresh", never a guess.
- **A press opens the app,** which gets the latest there and then.
- **It keeps its own score.** The app's last page has how many updates came in the last day, and the longest wait for one.

## Put it on your Apple Watch

You need a Mac with Xcode, which is free in the Mac App Store, and the iPhone your watch is paired with.

1. **Get the code.** On GitHub, choose this branch, then Code > Download ZIP. Open `watch/WallyWeather.xcodeproj`.
2. **Get Apple's watch kit.** In Xcode > Settings > Components, press Get beside watchOS if it isn't there yet. It's a big download.
3. **Sign in.** In Xcode > Settings > Apple Accounts, add your Apple Account. A free one will do.
4. **Sign the app.** Click WallyWeather at the top of the sidebar, then Signing & Capabilities, and choose your name as the team. Do it for both targets, WallyWeather and WallyFaces.
5. **Connect the watch.** Plug in the iPhone, wear the watch and unlock it. Choose Trust if either of them asks. Then turn on [Developer Mode](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device) on the watch, in Settings > Privacy & Security. It only shows up there once the watch has met your Mac.
6. **Run it.** Choose the watch in the list of devices at the top of the window and press Run, the triangle. The first time can take a few minutes.
7. **Put it on your watch face.** [Hold the face, press Edit, and swipe left to the end](https://support.apple.com/guide/watch/add-complications-to-the-watch-face-apd8d0b9c582/watchos). Press a spot, turn the crown to Wally Weather and choose one.

With a free account the app stops opening after 7 days, until you press Run again. The [Apple TV app's notes](../apple-tv/README.md) say how to get past that.

## On your watch face

| | What it says |
| --- | --- |
| Wind | How hard it's blowing and where from. It turns green in good sailing wind. With a southerly on its way, a second arrow waits at the bottom with when to expect it by |
| Waves | How high they are, how many seconds apart and where from. The large one shows today and tomorrow, with a green patch while they're good for a surf, or for a swim if you've switched surfing off |
| Tide | How high the tide is, which way it's going and when it turns |
| Best thing to do | What's good right now or what's next, with its stars. In the round one, a green time is how long it's good for, and a white one is when it starts |
| Sunrise and sunset | When the next one is, and how good the clouds should make it |
| Wind, tide and what's best | All three, in one of the large spots |

The first five come in each of the watch's shapes: round, in a corner, large, and as a line of words.

Every word is at least as large as Apple asks for, on every size of watch: [12 points in the app](https://developer.apple.com/design/human-interface-guidelines/typography) and [11 on the face](https://developer.apple.com/design/human-interface-guidelines/widgets). Where that leaves too little room, the words get shorter, not smaller.

### The cards under any face

Turn the crown on any watch face and there's a pile of cards. Each large one above is a card there too, on a colour that means something:

| Colour | What it means |
| --- | --- |
| Green | It's good right now: two stars or more |
| Orange | A southerly is on its way |
| Blue | Waves and tide |
| Purple or morning blue | Sunset or sunrise |
| Dark grey | Nothing to shout about |

With watchOS 11 or later, the right one comes to the top by itself, from an hour ahead. After each update the app [tells the watch when each card matters](https://developer.apple.com/documentation/widgetkit/timelineprovider/relevance()):

- the wind, while it's good for a sail or a southerly is on its way
- the waves, while they're good for a surf
- the best thing to do, when it has three stars
- sunset or sunrise, when it should be a good one.

The tide never pushes in. You can also pin any card, so it stays put.

## How it keeps up

An app that's shut [can't use the internet](https://developer.apple.com/videos/play/wwdc2020/10049/). It can [book downloads](https://developer.apple.com/documentation/clockkit/keeping-your-complications-up-to-date), which the watch fetches when it suits, and Apple calls four an hour safe while one of its complications is on your watch face. So:

1. **It looks at a quarter past and a quarter to,** just after the airport's half-hourly report comes out. From 9 pm to 4 am it's once an hour.
2. **Each look books the next.** That's the airport's wind and whatever else has waited longest: four downloads an hour at most, and about 90 a day. (After a spell with no internet, the late ones can land together.)
3. **When they land, the watch wakes the app.** It reads them, books the next look, then draws your complications, in that order, because it only gets a few seconds.
4. **It checks 20 minutes after each look that something came,** and goes ahead with whatever has. If nothing has, it books the next look anyway. The looks take turns in two sessions, so one that's running late still gets here, and never holds up the next.
5. **A service that's down can't hold up the rest.** Anything that didn't come waits behind the others for three hours.
6. **If the app has missed a look, the complications ask for themselves.**
7. **While the app is open,** it asks for whatever is due, once a minute.

Later on, one small file made for the watch by a server would beat all of this, and a server could push each change to the watch too. That takes the paid Apple Developer Program.

## What only a real watch can show

- How late the watch really lets the downloads run. Apple says it slows them down to save the battery.
- Whether two downloads booked together count as one of the four an hour. No page of Apple's says.
- Whether the complications may ask the internet for themselves. If they can't, they still draw from what the app has.
- How often the watch brings a card to the top. The app says when each one matters, but [the watch decides](https://developer.apple.com/documentation/widgetkit/widget-suggestions-in-smart-stacks), and it limits how often.
- How long the sums take on your watch's chip. A shut app gets [4 seconds of the processor's time](https://developer.apple.com/documentation/clockkit/keeping-your-complications-up-to-date), so it stops drawing at about 2 and leaves the rest to the complications.

After a day on your wrist, the "Keeping up" numbers on the app's last page answer most of that.

## What's here

| Folder | What it holds |
| --- | --- |
| `brain` | What the watch shows, and what to download when. It's JavaScript, built on the page's own files in `../wallyweather` |
| `app` | The app: four screens and the switches. `Post.swift` does the booking |
| `faces` | The complications |
| `shared` | What both of those use, with `brain` packed into one file, `brain.txt` |
| `engine` | [QuickJS-ng](https://github.com/quickjs-ng/quickjs) 0.18.0, a small JavaScript engine, because a watch has none of its own. It's just as it comes in the `rquickjs-sys` 0.15.0 package, under the MIT licence. `wally.c` is the way in to it |
| `config` | The app's settings |
| `tests` | `WallyTests` uses the app with a pretend finger and crown. `PictureTests` draws every complication and keeps the pictures |
| `tools` | Makes `brain.txt`, the colours, the samples and the activities' pictures |

After changing `brain`, or the page's own sums, run `node watch/tools/assets.mjs brain` and build again.

To run the tests, choose an Apple Watch simulator, then Product > Test. They run on the Apple TV tests' made-up day, 29 December 2026, so what's on the screen is always the same.

The app and its complications share what they know through the App Group in `config/Group.entitlements`. Apple [lists that as open to every account](https://developer.apple.com/help/account/reference/supported-capabilities-watchos/), free ones too. If it won't sign, take `CODE_SIGN_ENTITLEMENTS` out of both targets: it all still works, but the complications can't see what you've switched off, and they have to get the news for themselves, if the watch lets them.

To send it to the App Store one day, it needs the small iPhone wrapper that Xcode's own Watch-only App template comes with, or to go inside the iPhone app.
