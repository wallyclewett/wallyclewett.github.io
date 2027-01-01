# Wally Weather for Mac

[The page](https://wallyclewett.github.io/wallyweather/), in a window of its own, with the wind up in the menu bar. It needs macOS 14 or later.

**The window** shows the same page as the website, laid out for a monitor. It opens where you left it, full screen if it was, and the display stays on while the page fills it. With no internet it opens on the last weather it saw. Links to anywhere else open in your browser.

**The wind** is an arrow that points the way it's blowing, with the knots beside it. It's the wind on the Passage, worked out from the airport's reading and Cape Moreton's, and the app looks for new ones every 5 minutes. After an hour the number says what time it's from: "13 at 11 am". After three hours it goes, and only a faint wind symbol stays. Click it for the waves, the tide, the UV, what's good right now and what's coming up today. Whatever you switch off on the page stays off here too.

The app is a thin shell round the page, so a new version of the page shows up in it by itself. Only a change to the shell, the panel or the sums behind the wind needs a new app.

## Put it on your Mac

You need Xcode, which is free in the Mac App Store. You don't need an Apple account.

1. **Get the code.** On GitHub, choose this branch, then Code > Download ZIP.
2. **Build it.** Open Terminal in the folder you downloaded, and run:

   ```sh
   xcodebuild -project mac/WallyWeather.xcodeproj -scheme WallyWeather -configuration Release -derivedDataPath mac/build build
   ```

3. **Put it in Applications, and open it.** If an older one's there, quit it first.

   ```sh
   ditto "mac/build/Build/Products/Release/Wally Weather.app" "/Applications/Wally Weather.app"
   open "/Applications/Wally Weather.app"
   ```

To start it when you log in, tick Open at Login in the Wally Weather menu. To take it off your Mac, quit it and put it in the Bin.

Xcode signs it to [run locally](https://developer.apple.com/documentation/technotes/tn3127-inside-code-signing-requirements), so build it on each Mac you want it on. An iPhone app made with a free account stops because [its provisioning profile runs out after 7 days](https://developer.apple.com/support/compare-memberships/). A Mac app that asks for nothing special, like this one, [doesn't need a profile](https://developer.apple.com/documentation/technotes/tn3125-inside-code-signing-provisioning-profiles), so that shouldn't happen here.

## What's here

| Folder | What it holds |
| --- | --- |
| `app` | The app. `App.swift` starts it and has the menus. `Window.swift` is where the window goes, full screen, and keeping the display on. `Page.swift` is the page: its cover while it starts, its links, and what to say when it can't open. `page.js` goes into the page just before it starts. `Wind.swift` is the wind in the menu bar, and `Panel.swift` opens the panel under it |
| `panel` | What's in the panel: a small web page that only draws what it's told |
| `shared` | That panel, bundled into one file with the website's own icons and colours. After any change to them, here or on the page, run `node mac/tools/assets.mjs panel` |
| `config` | The app's settings: the sites it belongs with |
| `tests` | Works the real app, by its own menus and buttons, on the Apple TV tests' made-up day |
| `tools` | Makes `shared/panel.html` and the icon |

The sums behind the wind and the panel are the iPhone app's: [`Brain.swift`](../iphone/app/Brain.swift) runs them, and [`glance.js`](../iphone/brain/glance.js) puts them into words. After any change to the page's sums, run `node iphone/tools/assets.mjs brain`, which does both apps.

The app's name is in one place: `APP_NAME`, in the project's build settings.

## Test it

Choose Product > Test, or run:

```sh
xcodebuild -project mac/WallyWeather.xcodeproj -scheme WallyWeather -destination platform=macOS -derivedDataPath mac/build -resultBundlePath mac/build/test.xcresult test
xcrun xcresulttool export attachments --path mac/build/test.xcresult --output-path mac/build/pictures
```

The second line takes out the pictures the tests keep. To run them again, delete `mac/build/test.xcresult` first. They look at the page on your Mac, not the one on the website. The app they test has settings of its own, so yours are safe. They open windows, and one fills the screen for a few seconds, so leave the Mac alone while they run, with its Wi-Fi on.

## How the wind stays honest

Each thing the sums say comes with a time it's good until, and what to put up after that. So if the internet goes, or the airport goes quiet, the number still ages on time: first it says when it's from, then it goes.

It looks again every 5 minutes, when the Mac wakes, when the internet comes back, and when you choose View > Reload. Each feed is only asked as often as it has something new.

## How the page, the panel and the app talk

The app's side of the page is `page.js`. The website's own files know nothing about it.

| The page says | And the app |
| --- | --- |
| `ready` | Lifts the cover |
| `day` | Ticks Today or Tomorrow in the View menu |
| `dark` | Makes the title bar light or dark to match |
| `keep` | Remembers what's switched off, and knots or km/h, for the wind and the panel |

| The app asks for | And the page |
| --- | --- |
| `mac.day(0)`, `mac.day(1)` | Shows today or tomorrow, by pressing the page's own card for it |

| The panel says | And the app |
| --- | --- |
| `ready` | Tells it what to draw |
| `tall`, `top` | Makes room for it, and matches the colour of its pointer |
| `open` | Opens the window |
| `shut` | Closes the panel |
