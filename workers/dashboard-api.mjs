/* API Dashboard de remplacement. Module serveur Cloudflare, pas du JS liseuse.
   À déployer sur hey.toto42perso.workers.dev ; aucun secret ni binding nécessaire. */
const INK_ORIGIN = 'https://toto42perso-droid.github.io';
const LAT = 45.642;
const LON = 4.686;

export function parisTime(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(date);
  const p = {};
  parts.forEach((part) => { if (part.type !== 'literal') p[part.type] = part.value; });
  return {
    time: p.hour + ':' + p.minute + ':' + p.second,
    date: p.day + '/' + p.month + '/' + p.year,
    timeZone: 'Europe/Paris', minutesOfDay: Number(p.hour) * 60 + Number(p.minute),
    dayOfYear: Math.floor((Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day)) - Date.UTC(Number(p.year), 0, 1)) / 86400000) + 1
  };
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    if (origin && origin !== INK_ORIGIN && origin !== url.origin) return new Response('Origin not allowed', { status: 403 });
    const headers = {
      'Access-Control-Allow-Origin': origin || INK_ORIGIN,
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin', 'Cache-Control': 'no-store'
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers });
    try {
      let data;
      if (url.pathname === '/time') data = parisTime();
      else if (url.pathname === '/weather') {
        const upstream = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
          '&current=temperature_2m,precipitation,is_day&daily=sunrise,sunset&timezone=Europe%2FParis', { cf: { cacheTtl: 300 } });
        if (!upstream.ok) throw new Error('weather');
        const weather = await upstream.json();
        const current = weather.current;
        if (!current || typeof current.temperature_2m !== 'number' || !Number.isFinite(current.temperature_2m) ||
            typeof current.precipitation !== 'number' || !Number.isFinite(current.precipitation) ||
            (current.is_day !== 0 && current.is_day !== 1)) throw new Error('weather-format');
        data = { temp_c: current.temperature_2m, raining: current.precipitation > 0, is_day: current.is_day === 1,
          sunrise: weather.daily?.sunrise?.[0] || null, sunset: weather.daily?.sunset?.[0] || null };
      } else if (url.pathname === '/btc') {
        const upstream = await fetch('https://api.binance.com/api/v3/ticker/price?symbol=BTCEUR', { cf: { cacheTtl: 60 } });
        if (!upstream.ok) throw new Error('btc');
        const ticker = await upstream.json();
        const price = Number(ticker.price);
        if (!Number.isFinite(price) || price <= 0) throw new Error('btc-format');
        data = { price };
      } else {
        return new Response(request.method === 'HEAD' ? null : 'Dashboard API : /time, /weather, /btc. Interface : https://toto42perso-droid.github.io/kobo/', {
          headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
      return new Response(request.method === 'HEAD' ? null : JSON.stringify(data), { headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
    } catch {
      return Response.json({ error: 'Source temporairement indisponible' }, { status: 502, headers });
    }
  }
};
