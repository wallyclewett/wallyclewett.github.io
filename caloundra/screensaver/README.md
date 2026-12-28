# Wally Weather screensaver

The live [Wally Weather](https://wallyclewett.github.io/caloundra/) page as a macOS screensaver, on every display.

**Install.** Paste this into Terminal:

```sh
mkdir -p ~/Library/Screen\ Savers && curl -fsSL https://wallyclewett.github.io/caloundra/screensaver/wally-weather.tgz | tar xz -C ~/Library/Screen\ Savers
```

Then open System Settings > Wallpaper > Screen Saver, and pick Wally Weather under Other. Lock Screen settings decide when it starts.

**Update.** The page updates itself. Only a change to the screensaver's own code needs the line above again.

**Remove.** Pick another screensaver, then move `Wally Weather.saver` from `~/Library/Screen Savers` to the Bin.

## How it works

`WallyWeather.m` shows the page in Apple's web view, at `?saver`: no buttons or pointer, and the display may sleep as usual.
If the Mac is offline it says so, and tries again every 10 seconds.

`build.sh` builds it for Apple and Intel Macs, macOS 13 or later. `test.sh` runs it for real on GitHub's Macs with two displays, whenever a file here changes.
`wally-weather.tgz` is the built copy that people download.
