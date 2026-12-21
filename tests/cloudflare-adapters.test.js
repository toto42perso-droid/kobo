'use strict';
var test = require('node:test');
var assert = require('node:assert/strict');
var INK = 'https://toto42perso-droid.github.io';

function request(url, method, origin) {
  return new Request(url, { method: method || 'GET', headers: origin === undefined ? { Origin: INK } : (origin ? { Origin: origin } : {}) });
}

test('UNO adapter permits Ink OS preflight and forwards the original room APIs and Durable Object bindings', async function () {
  var withInkCors = (await import('../workers/uno-adapter.mjs')).withInkCors;
  var calls = [];
  var worker = withInkCors({ fetch: async function (req, env, ctx) { calls.push({ req: req, env: env, ctx: ctx }); return Response.json({ room: 'ABCD23' }); } });
  var preflight = await worker.fetch(request('https://uno.test/api/rooms', 'OPTIONS'));
  assert.equal(preflight.status, 204); assert.equal(calls.length, 0);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), INK);
  assert.equal(preflight.headers.get('Access-Control-Allow-Headers'), 'Content-Type');
  var env = { GAME_ROOM: {}, LOBBY: {} }; var ctx = {};
  var res = await worker.fetch(request('https://uno.test/api/rooms', 'POST'), env, ctx);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), INK);
  assert.equal((await res.json()).room, 'ABCD23');
  assert.equal(calls[0].env, env); assert.equal(calls[0].ctx, ctx);
  var denied = await worker.fetch(request('https://uno.test/api/rooms', 'GET', 'https://evil.test'));
  assert.equal(denied.status, 403); assert.equal(calls.length, 1);
  var id = await worker.fetch(request('https://uno.test/api/player', 'POST'));
  assert.match((await id.json()).player, /^[0-9a-f-]{36}$/);
  assert.equal(calls.length, 1);
  assert.equal((await worker.fetch(request('https://uno.test/api/player', 'GET'))).status, 405);
});

test('UNO adapter never wraps a WebSocket upgrade, rejects foreign origins and preserves the landing page', async function () {
  var withInkCors = (await import('../workers/uno-adapter.mjs')).withInkCors;
  var upgrade = { status: 101, webSocket: {} };
  var worker = withInkCors({ fetch: function () { return upgrade; } });
  assert.equal(await worker.fetch(request('https://uno.test/room/ABCD23')), upgrade);
  assert.equal(await worker.fetch(request('https://uno.test/low', 'GET', null)), upgrade);
  assert.equal((await worker.fetch(request('https://uno.test/room/ABCD23', 'GET', 'https://evil.test'))).status, 403);
});

test('Dashboard time handles Paris winter, summer, DST transition, leap year and local midnight', async function () {
  var parisTime = (await import('../workers/dashboard-api.mjs')).parisTime;
  var winter = parisTime(new Date('2026-12-07T12:00:00Z'));
  assert.equal(winter.time, '13:00:00'); assert.equal(winter.timeZone, 'Europe/Paris');
  assert.equal(parisTime(new Date('2026-07-07T12:00:00Z')).time, '14:00:00');
  assert.equal(parisTime(new Date('2026-03-29T00:30:00Z')).time, '01:30:00');
  assert.equal(parisTime(new Date('2026-03-29T01:30:00Z')).time, '03:30:00');
  var midnight = parisTime(new Date('2026-12-31T23:00:00Z'));
  assert.equal(midnight.date, '01/01/2027'); assert.equal(midnight.minutesOfDay, 0); assert.equal(midnight.dayOfYear, 1);
  assert.equal(parisTime(new Date('2024-12-31T12:00:00Z')).dayOfYear, 366);
});

test('Dashboard weather uses current precipitation and day state, not the first hourly entry', async function () {
  var worker = (await import('../workers/dashboard-api.mjs')).default;
  var oldFetch = global.fetch;
  var upstream;
  global.fetch = async function (url) {
    upstream = url;
    return Response.json({ current: { temperature_2m: 9.5, precipitation: 0, is_day: 1 },
      hourly: { precipitation: [4] }, daily: { sunrise: ['2026-12-07T08:00'], sunset: ['2026-12-07T17:00'] } });
  };
  try {
    var res = await worker.fetch(request('https://hey.test/weather'));
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), INK);
    assert.match(upstream, /current=temperature_2m,precipitation,is_day/);
    assert.match(upstream, /latitude=45.642&longitude=4.686/);
    assert.deepEqual(await res.json(), { temp_c: 9.5, raining: false, is_day: true, sunrise: '2026-12-07T08:00', sunset: '2026-12-07T17:00' });
  } finally { global.fetch = oldFetch; }
});

test('Dashboard API preflight, source errors, invalid BTC and HEAD responses never fabricate values', async function () {
  var worker = (await import('../workers/dashboard-api.mjs')).default;
  assert.equal((await worker.fetch(request('https://hey.test/time', 'OPTIONS'))).status, 204);
  assert.equal((await worker.fetch(request('https://hey.test/time', 'GET', 'https://evil.test'))).status, 403);
  assert.equal((await worker.fetch(request('https://hey.test/time', 'POST'))).status, 405);
  var head = await worker.fetch(request('https://hey.test/time', 'HEAD'));
  assert.equal(head.status, 200); assert.equal(await head.text(), '');
  var oldFetch = global.fetch;
  try {
    global.fetch = async function () { return new Response('private-source-error', { status: 503 }); };
    var res = await worker.fetch(request('https://hey.test/btc'));
    assert.equal(res.status, 502); assert.equal(res.headers.get('Access-Control-Allow-Origin'), INK);
    assert.deepEqual(await res.json(), { error: 'Source temporairement indisponible' });
    global.fetch = async function () { return Response.json({ price: 0 }); };
    assert.equal((await worker.fetch(request('https://hey.test/btc'))).status, 502);
    global.fetch = async function () { return Response.json({ price: '50000.50' }); };
    assert.equal((await (await worker.fetch(request('https://hey.test/btc'))).json()).price, 50000.5);
  } finally { global.fetch = oldFetch; }
});
