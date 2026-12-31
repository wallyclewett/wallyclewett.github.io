// The watch's small engine has no words for dates, so these are the five ways the page writes one. Queensland is UTC+10 all year.
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
globalThis.Intl ??= { DateTimeFormat: class {
  constructor(_, how) { this.how = how; }
  format(ms) {
    const { hour, minute, weekday, day } = this.how, d = new Date(ms + 36e6), h = d.getUTCHours(), name = DAYS[d.getUTCDay()];
    if (hour) return `${h % 12 || 12}${minute ? `:${String(d.getUTCMinutes()).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
    return day ? `${name} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}` : weekday === 'short' ? name.slice(0, 3) : name;
  }
} };
