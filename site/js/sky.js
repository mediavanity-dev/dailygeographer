// "Right now there": local time, sunrise and sunset, and the weather hour that matches now.

// Sunrise and sunset (UTC Date objects) for a day at a place, by NOAA's simplified solar equations
// (accurate to a minute or two). Returns { rise, set } or { polar: 'day' | 'night' }.
export function sunTimes(date, lat, lon) {
  const rad = Math.PI / 180;
  const day0 = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const n = (day0 - Date.UTC(2000, 0, 1, 12)) / 86400000 + 0.5 - lon / 360; // days since J2000 at local noon
  const M = (357.5291 + 0.98560028 * n) % 360;
  const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const L = (M + C + 180 + 102.9372) % 360;
  const noon = 2451545 + n + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad); // Julian date
  const dec = Math.asin(Math.sin(L * rad) * Math.sin(23.44 * rad));
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec));
  if (cosH < -1) return { polar: 'day' };
  if (cosH > 1) return { polar: 'night' };
  const H = Math.acos(cosH) / rad / 360;
  const toDate = (jd) => new Date((jd - 2440587.5) * 86400000);
  return { rise: toDate(noon - H), set: toDate(noon + H) };
}

export const timeIn = (tz, at = new Date()) => {
  try { return at.toLocaleTimeString(undefined, { timeZone: tz, hour: 'numeric', minute: '2-digit' }); } catch { return null; }
};

// "Morning", "Afternoon", "Evening", "Night" at the place, from its own clock.
export function partOfDay(tz, at = new Date()) {
  let h;
  try { h = +new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(at); } catch { return null; }
  return h < 5 ? 'Night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 21 ? 'Evening' : 'Night';
}

// How far the place's clock is from the reader's, e.g. "7 hours ahead of you".
export function offsetWords(tz, at = new Date()) {
  const off = (zone) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
      .formatToParts(at).map((x) => [x.type, x.value]));
    return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(at.getTime() / 60000) * 60000) / 3600000;
  };
  let d;
  try { d = off(tz) - off(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return null; }
  if (Math.abs(d) < 0.01) return 'the same time as you';
  const h = Math.abs(d), words = Number.isInteger(h) ? `${h} hour${h === 1 ? '' : 's'}` : `${Math.floor(h) ? Math.floor(h) + ' h ' : ''}${Math.round((h % 1) * 60)} min`;
  return `${words} ${d > 0 ? 'ahead of' : 'behind'} you`;
}

// MET Norway symbol codes ("lightrainshowers_day") as words and an emoji.
const WORDS = [['clearsky', 'clear sky'], ['partlycloudy', 'partly cloudy'], ['fair', 'fair'], ['cloudy', 'cloudy'], ['fog', 'fog'],
  ['light', 'light'], ['heavy', 'heavy'], ['rain', 'rain'], ['sleet', 'sleet'], ['snow', 'snow'], ['showers', 'showers'], ['and', 'and'], ['thunder', 'thunder']];
export function weatherWords(symbol) {
  let s = symbol.replace(/_(day|night|polartwilight)$/, ''), out = [];
  while (s) {
    const w = WORDS.find(([k]) => s.startsWith(k));
    if (!w) break;
    out.push(w[1]); s = s.slice(w[0].length);
  }
  const text = out.join(' ') || symbol.replace(/_/g, ' ');
  return text[0].toUpperCase() + text.slice(1);
}
export function weatherIcon(symbol) {
  const night = /_night$/.test(symbol);
  return /thunder/.test(symbol) ? '⛈️' : /snow/.test(symbol) ? '❄️' : /sleet/.test(symbol) ? '🌨️' : /showers/.test(symbol) ? '🌦️'
    : /rain/.test(symbol) ? '🌧️' : /fog/.test(symbol) ? '🌫️' : /^cloudy/.test(symbol) ? '☁️' : /partlycloudy/.test(symbol) ? (night ? '☁️' : '⛅')
      : /fair/.test(symbol) ? (night ? '🌙' : '🌤️') : night ? '🌙' : '☀️';
}

// The forecast hour covering now, or null when the forecast has run out (an old page).
export function weatherNow(weather, at = new Date()) {
  const key = at.toISOString().slice(0, 13);
  const h = weather?.hours?.find((x) => x[0] === key);
  return h ? { temp: h[1], symbol: h[2] } : null;
}

export const usesFahrenheit = () => /-(US|LR|BS|BZ|KY|PW|FM|MH)\b/.test(navigator.language || '');
export const temp = (c, unit) => (unit === 'F' ? `${Math.round(c * 9 / 5 + 32)}°F` : `${c}°C`);
