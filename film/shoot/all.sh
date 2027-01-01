#!/bin/bash
# The whole day, 5:00 am to 8:30 pm, on each screen: the page and the phone every 5 minutes, the TV every 10.
cd "$(dirname "$0")" || exit 1
(node web.js monitor 05:00 12:40 5 0 & node web.js monitor 12:45 20:30 5 93 & wait)
(node web.js phone 05:00 12:40 5 0 & node web.js phone 12:45 20:30 5 93 & wait)
(node tv.js 05:00 12:40 10 0 & node tv.js 12:50 20:30 10 47 & wait)
ls ../src/shots | sed 's/-.*//' | sort | uniq -c
