// Fetches and normalises every feed. All times are Unix seconds.

const PLACE = { lat: -26.83, lon: 153.12 };      // Golden Beach
const OFFSHORE = { lat: -26.85, lon: 153.20 };   // open water near the wave buoy
const TZ = 'Australia%2FBrisbane';
const QLD = 'https://www.data.qld.gov.au/api/3/action/datastore_search';
const WAVES = '2bbef99e-9974-49b9-a316-57402b00609c';
const STORM_TIDE = '7afe7233-fae0-4024-bc98-3a72f05675bd';

async function get(url, read, tries = 3) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000), cache: 'no-cache' });
    if (res.status === 429) { // too many requests: asking again at once only makes it worse
      const daily = /daily/i.test(await res.text());
      throw Object.assign(new Error('HTTP 429'), { why: daily ? 'daily limit reached' : 'too many requests', wait: +res.headers.get('retry-after') || 300 });
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await read(res);
  } catch (e) {
    if (tries <= 1 || e.wait || !navigator.onLine) throw e;
    await new Promise(done => setTimeout(done, 2000));
    return get(url, read, tries - 1);
  }
}
export const getJSON = url => get(url, res => res.json());

const rows = block => block.time.map((t, i) =>
  Object.fromEntries(Object.keys(block).map(k => [k === 'time' ? 't' : k, k === 'time' ? t : block[k][i]])));

export async function loadWeather() {
  const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${PLACE.lat}&longitude=${PLACE.lon}` +
    '&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,is_day,uv_index' +
    '&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,is_day' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset' +
    `&timeformat=unixtime&timezone=${TZ}&past_days=1&forecast_days=8`);
  return { cur: j.current, hourly: rows(j.hourly), daily: rows(j.daily) };
}

// Sunshine Coast Airport's half-hourly reports for the past day, oldest first,
// relayed by Iowa State University. Calm or shifting wind has no direction.
export async function loadAirport() {
  const text = await get('https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?network=AU__ASOS&station=YBSU' +
    '&data=sknt&data=drct&data=gust&hours=26&tz=Etc/UTC&format=onlycomma&missing=empty&latlon=no&report_type=3&report_type=4', res => res.text());
  const value = v => v?.trim() ? +v : null;
  const list = text.trim().split('\n').slice(1).map(line => {
    const [, at, sknt, drct, gust] = line.split(',');
    return { t: Date.parse(`${at?.replace(' ', 'T')}Z`) / 1000, speed: value(sknt), dir: +sknt ? value(drct) : null, gust: value(gust) };
  }).filter(o => o.t && o.speed != null).sort((a, b) => a.t - b.t);
  if (!list.length) throw new Error('no wind reading');
  return list;
}

// Taken over open water. Checked against the airport for 27 Nov to 27 Dec 2026,
// its afternoon wind was within 2 kn on average; the land forecast was 4 kn out.
export async function loadWind() {
  const vars = 'wind_speed_10m,wind_direction_10m,wind_gusts_10m';
  const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${PLACE.lat}&longitude=153.13&cell_selection=sea` +
    `&current=${vars}&hourly=${vars}&wind_speed_unit=kn&timeformat=unixtime&timezone=${TZ}&past_days=1&forecast_days=8`);
  return { cur: j.current, hourly: rows(j.hourly) };
}

export async function loadSea() {
  const j = await getJSON(`https://marine-api.open-meteo.com/v1/marine?latitude=${OFFSHORE.lat}&longitude=${OFFSHORE.lon}` +
    '&current=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,sea_surface_temperature' +
    '&hourly=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period' +
    `&timeformat=unixtime&timezone=${TZ}&past_days=1&forecast_days=8&cell_selection=sea`);
  const hourly = rows(j.hourly).filter(r => r.wave_height != null);
  if (!hourly.length) throw new Error('no wave data');
  return { cur: j.current, hourly };
}

// Queensland Government feeds use -99 or -99.9 for a missing reading.
const reading = v => { const n = parseFloat(v); return Number.isFinite(n) && n > -90 ? n : null; };

async function qld(resource, site, fields, limit) {
  const filters = encodeURIComponent(JSON.stringify({ Site: site }));
  const j = await getJSON(`${QLD}?resource_id=${resource}&filters=${filters}&fields=${encodeURIComponent(fields)}&sort=Seconds%20desc&limit=${limit}`);
  if (!j.result?.records?.length) throw new Error('no records');
  return j.result.records.reverse();
}

async function buoy(site, limit) {
  return (await qld(WAVES, site, 'Seconds,Hs,Hmax,Tp,Direction,SST', limit)).map(r => ({
    t: +r.Seconds, hsig: reading(r.Hs), hmax: reading(r.Hmax), tp: reading(r.Tp),
    dir: reading(r.Direction), sst: reading(r.SST),
  })).filter(r => r.hsig != null);
}

export async function loadBuoy() {
  const [here, ...near] = await Promise.all([buoy('Caloundra', 100),
    ...['Mooloolaba', 'North Moreton Bay'].map(s => buoy(s, 4).then(r => ({ name: s, rows: r }), () => null))]);
  return { rows: here, near: near.filter(Boolean) };
}

// Every row has the official prediction; the newest rows may lack a level.
export async function loadGauge() {
  return (await qld(STORM_TIDE, 'goldenbeach', 'Seconds,Water Level,Prediction', 1100)).map(r => ({
    t: +r.Seconds, level: reading(r['Water Level']), pred: reading(r.Prediction),
  }));
}
