# The launch film

36 seconds, 1920×1080, 60 pictures a second. One real day, painted by the app's own sums, then the app itself on a phone, a TV and a monitor.

Every picture is worked out from its time alone, so any part can be drawn again without the rest.

| To | Do |
|---|---|
| Change the name on the last card | Set `NAME` in `src/film.js`, then draw from second 33 on |
| Paint the sky again | `node layers.mjs`, then `python3 -I layers.py` |
| Take the figures from the app again | `python3 -I cast.py` |
| Photograph the app's screens through the day | `SAVED=<folder of saved forecasts> bash shoot/all.sh`, with the site served on `PORT` |
| Draw frames | `PORT=<port> node lab/render.js <from> <to> ../cut/part-c.mp4` |
| Write the music | `python3 -I sound/score.py <piano folder> sound/stems` |
| Join it all | `bash lab/join.sh <out.mp4>`, from `cut/part-a.mp4`, `part-b.mp4` and `part-c.mp4` |
| Check for jumps, and the finished file | `node lab/jumps.js`, `python3 -I lab/finished.py <file>` |

Not kept here, for size: the app's photographed screens, the saved forecasts behind them, the piano's samples and the finished film.

The day is the forecast the app had at 5:00 am on Tuesday 29 December 2026 (`src/day.json`), not what the weather then did.

Piano: Salamander Grand Piano V3 by Alexander Holm, CC BY 3.0, https://github.com/sfzinstruments/SalamanderGrandPiano
