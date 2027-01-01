# Wally Weather for Apple TV

The weather, wind, waves and tide around Caloundra, and what they're good for right now, on the big screen. It's a real Apple TV app that does its sums with the same code as [the page](https://wallyclewett.github.io/wallyweather/), so the two always agree. It needs tvOS 17 or later.

## Put it on your Apple TV

You need a Mac with Xcode, which is free in the Mac App Store. The Mac and the Apple TV must be on the same Wi-Fi.

1. **Get the code.** On GitHub, choose this branch, then Code > Download ZIP. Open `apple-tv/WallyWeather.xcodeproj`.
2. **Sign in.** In Xcode > Settings > Apple Accounts, add your Apple Account. A free one will do.
3. **Sign the app.** Click WallyWeather at the top of the sidebar, then Signing & Capabilities, and choose your name as the team. Do it for both targets, WallyWeather and WallyShelf.
4. **Pair the TV.** On the Apple TV, open Settings > Remotes and Devices > Remote App and Devices. In Xcode, open the list of devices at the top of the window and choose Manage Devices, then + > Pair Nearby Device…, and type the code the TV shows. If the TV doesn't turn up, check that your router has IPv6 on.
5. **Run it.** Choose the TV in that same list and press Run, the triangle.
6. **Show it off.** Move the app to the top row of the home screen. When you rest on it, the weather fills the top of the TV.

With a free account the app stops opening after 7 days, until you press Run again.

## Share it with family and friends

That takes the [Apple Developer Program](https://developer.apple.com/programs/enroll/), at US$99 a year. It also does away with the 7 days. Get the app going on your own TV first: that part is free.

1. **Get ready.** Turn on [two-factor authentication](https://support.apple.com/en-au/102660) for your Apple Account, and have your driver's licence handy.
2. **Join on your iPhone.** Get Apple's free Developer app, open Account, sign in and choose Enroll Now.
3. **Use your legal name.** A nickname [holds up the approval](https://developer.apple.com/support/enrollment/). When it asks, choose Individual.
4. **Pay.** Agree to the licence and choose Subscribe. The price shows in your own money, and it renews each year until you cancel.

Then choose the paid team in Xcode, in place of the free one. The app can go out through [TestFlight](https://developer.apple.com/testflight/), Apple's app for trying things out. Each copy lasts 90 days, so a fresh one has to go out before then.

## The remote

- **Up, down, left and right** go between the tabs along the top, Water and Shore, the activities, the graphs and the strip of sky. The tabs are today, tomorrow, the rain radar, and the switches for your activities and beaches.
- **On Water and Shore,** left and right change the activities below: five on the water, six on the shore. A gold star on the other one means something there has three stars and nothing here does. The Apple TV remembers which you chose.
- **On an activity,** the map shows where it's good, and the bars show how it rates through the day: the taller, the better. The graph marks its best time or, if it isn't good now, its next chance. Fishing, running, biking, playgrounds and boating have spots of their own, so they take the beaches' place on the map: jetties, the path, parks and ramps.
- **Press an activity** to see when it's next good: the whole screen goes to that time, later today or tomorrow. If it won't be good on either day, it goes to when tomorrow comes closest, and the card says what's wrong. Press again to come back.
- **The stars** say how good it is. Three is as good as it gets, and none means give it a miss.
- **On the graphs** (wind, waves and tide, sharing one time line), left and right move through the day, half an hour at a time. Hold the button, or slide a finger along the remote, to go faster. Press to come back to now.
- **On the strip of sky,** left and right move through the day too. Press for the sunset, or a big moonrise if that's the one to see: how good the clouds make it, where to look and from which beach. Up and down go through the day's sunrise, sunset, moonrise and moonset. Left and right go between today and tomorrow, and Back returns to the strip.
- **On the radar,** left and right go through the last two hours, ten minutes at a time. Press to play or pause.
- **On the switches,** press to turn an activity or a beach off, or on again. What's off goes from every screen, and the map moves in if it can. The Apple TV remembers.
- **Back** returns to right now, and from there to the home screen. Left alone for a minute (or five, on the radar and the sky), the app returns to right now by itself: the cards say what's good now, and the graph marks the best thing on now or still to come.

## What's here

| Folder | What it holds |
| --- | --- |
| `brain` | Gets the feeds, follows the remote and says what to draw. It's JavaScript, built on the page's own files in `../wallyweather` |
| `app` | The screen: the moving map, the words and shapes, and the activities |
| `shelf` | The pictures on the home screen |
| `shared` | What the app and the home screen both use, with `brain` packed into one file, `brain.txt` |
| `config` | The app's settings, and the credits that show in the Apple TV's own Settings. `Group.entitlements` isn't used yet: see below |
| `tests` | Uses the app with a pretend remote, on a made-up day: Product > Test, with an Apple TV simulator chosen |
| `tools` | Makes the artwork and `brain.txt`, shows the screen in a browser, and checks the sums that are written twice |

After changing `brain`, or the page's own sums, run `node apple-tv/tools/assets.mjs brain` and build again. To see the screen without a Mac, serve the repository's root and open `/apple-tv/tools/preview.html`.

The radar's heavy sums are written twice, in the page's `rain.js` and `shots.js` and in `shared/Rain.swift`, because an Apple TV runs JavaScript slowly. After changing either, run `node apple-tv/tools/rain.mjs`. It needs Swift, and says whether the two still agree, dot for dot.

The painted sky is written twice too, in the page's `skyline.js` and in `shared/Skyline.swift`. After changing either, run `node apple-tv/tools/skyline.mjs`. It checks every dot of the air, the cloud and the moon, then that both draw the same things in the same order.

The pictures on the home screen come from a part of the app with its own storage, so they can't see what you've switched off. They could if both targets were signed with the App Group in `config/Group.entitlements`. Nobody has tried whether a free Apple Account can do that. To find out, add `CODE_SIGN_ENTITLEMENTS=config/Group.entitlements` to an `xcodebuild` command.

## Thanks to

[Open-Meteo](https://open-meteo.com/) and the [Queensland Government](https://www.data.qld.gov.au/), who share their data under CC BY 4.0 (the tides are adapted), [Iowa State University](https://mesonet.agron.iastate.edu/) for the airport's readings, the [Bureau of Meteorology](https://registry.opendata.aws/wis2-global-cache/) for Cape Moreton's (they come through the WMO), [RainViewer](https://www.rainviewer.com/) for the rain radar, [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) for the shape of the hills, and © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. The photos contain modified [Copernicus Sentinel](https://dataspace.copernicus.eu/) data 2026. The lettering is [Barlow](https://github.com/jpt/barlow), under the SIL Open Font License.
