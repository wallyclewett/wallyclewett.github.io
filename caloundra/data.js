// Fetches and normalises every feed. All times are Unix seconds.

const PLACE = { lat: -26.83, lon: 153.12 };      // Golden Beach
const OFFSHORE = { lat: -26.85, lon: 153.20 };   // open water near the wave buoy
const TZ = 'Australia%2FBrisbane';
const QLD = 'https://www.data.qld.gov.au/api/3/action/datastore_search';
const WAVES = '2bbef99e-9974-49b9-a316-57402b00609c';
const STORM_TIDE = '7afe7233-fae0-4024-bc98-3a72f05675bd';

export async function getJSON(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(25000), cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const rows = block => block.time.map((t, i) =>
  Object.fromEntries(Object.keys(block).map(k => [k === 'time' ? 't' : k, k === 'time' ? t : block[k][i]])));

export async function loadWeather() {
  const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${PLACE.lat}&longitude=${PLACE.lon}` +
    '&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,is_day,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index' +
    '&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,is_day,wind_speed_10m,wind_direction_10m,wind_gusts_10m' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset,wind_speed_10m_max,wind_direction_10m_dominant' +
    `&wind_speed_unit=kn&timeformat=unixtime&timezone=${TZ}&past_days=1&forecast_days=8`);
  return { cur: j.current, hourly: rows(j.hourly), daily: rows(j.daily) };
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

export async function loadBuoy() {
  return (await qld(WAVES, 'Caloundra', 'Seconds,Hs,Hmax,Tp,Direction,SST', 100)).map(r => ({
    t: +r.Seconds, hsig: reading(r.Hs), hmax: reading(r.Hmax), tp: reading(r.Tp),
    dir: reading(r.Direction), sst: reading(r.SST),
  })).filter(r => r.hsig != null);
}

// Every row has the official prediction; the newest rows may lack a level.
export async function loadGauge() {
  return (await qld(STORM_TIDE, 'goldenbeach', 'Seconds,Water Level,Prediction', 1100)).map(r => ({
    t: +r.Seconds, level: reading(r['Water Level']), pred: reading(r.Prediction),
  }));
}
