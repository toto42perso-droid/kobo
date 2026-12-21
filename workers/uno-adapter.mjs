/* Module à ajouter AU Worker UNO ; conserver ses exports Lobby et GameRoom. */
const INK_ORIGIN = 'https://toto42perso-droid.github.io';

export function withInkCors(originalWorker) {
  return {
    async fetch(request, env, ctx) {
      const url = new URL(request.url);
      const origin = request.headers.get('Origin');
      const allowed = origin === INK_ORIGIN || origin === url.origin;
      const api = url.pathname === '/api/rooms' || url.pathname === '/api/player';
      const websocket = url.pathname.startsWith('/room/');
      if (!api && !websocket) return originalWorker.fetch(request, env, ctx);
      if (origin && !allowed) return new Response('Origin not allowed', { status: 403 });
      if (websocket) return originalWorker.fetch(request, env, ctx);
      const cors = {
        'Access-Control-Allow-Origin': origin && allowed ? origin : INK_ORIGIN,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Vary': 'Origin',
        'Cache-Control': 'no-store'
      };
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      if (url.pathname === '/api/player') {
        if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors });
        return Response.json({ player: crypto.randomUUID() }, { headers: cors });
      }
      if (request.method !== 'GET' && request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors });
      try {
        const response = await originalWorker.fetch(request, env, ctx);
        const headers = new Headers(response.headers);
        Object.keys(cors).forEach((key) => headers.set(key, cors[key]));
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      } catch {
        return Response.json({ error: 'UNO service unavailable' }, { status: 502, headers: cors });
      }
    }
  };
}
