'use strict';
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var JSDOM = require('jsdom').JSDOM;

function shell(records, session, instant) {
  var dom = new JSDOM(fs.readFileSync('index.html', 'utf8'), { url: 'https://toto42perso-droid.github.io/kobo/', runScripts: 'outside-only' });
  var w = dom.window;
  var errors = [];
  w.addEventListener('error', function (e) { errors.push(String(e.error)); e.preventDefault(); });
  w.scrollTo = function () {};
  Object.keys(records || {}).forEach(function (key) { w.localStorage.setItem('koboink_os_v1_' + key, JSON.stringify(records[key])); });
  if (session) { w.sessionStorage.setItem('ink_uno_player', session); }
  var requests = [];
  var sockets = [];
  var intervals = {};
  var timeouts = {};
  var counter = 0;
  w.setInterval = function (fn, delay) { var id = ++counter; intervals[id] = { fn: fn, delay: delay }; return id; };
  w.clearInterval = function (id) { delete intervals[id]; };
  w.setTimeout = function (fn, delay) { var id = ++counter; timeouts[id] = { fn: fn, delay: delay }; return id; };
  w.clearTimeout = function (id) { delete timeouts[id]; };
  function Xhr() { this.headers = {}; requests.push(this); }
  Xhr.prototype.open = function (method, url) { this.method = method; this.url = url; };
  Xhr.prototype.setRequestHeader = function (name, value) { this.headers[name] = value; };
  Xhr.prototype.send = function (body) { this.body = body; };
  Xhr.prototype.abort = function () { this.aborted = true; };
  Xhr.prototype.respond = function (status, data) { this.status = status; this.readyState = 4; this.responseText = typeof data === 'string' ? data : JSON.stringify(data); this.onreadystatechange(); };
  w.XMLHttpRequest = Xhr;
  function Socket(url) { this.url = url; this.readyState = 1; this.messages = []; sockets.push(this); }
  Socket.prototype.send = function (data) { this.messages.push(JSON.parse(data)); };
  Socket.prototype.close = function () { this.closed = true; this.readyState = 3; };
  Socket.prototype.deliver = function (data) { this.onmessage({ data: JSON.stringify(data) }); };
  w.WebSocket = Socket;
  ['js/core.js', 'js/persistence.js', 'js/worker-client.js', 'js/desktop.js', 'js/apps/home.js', 'js/apps/settings.js', 'js/apps/uno.js', 'js/apps/vdm.js', 'js/apps/dashboard.js'].forEach(function (path) { w.eval(fs.readFileSync(path, 'utf8')); });
  w.InkOS.boot();
  var realDate = w.Date;
  var now = instant === undefined ? new realDate().getTime() : instant;
  w.Date = function (value) { return arguments.length ? new realDate(value) : new realDate(now); };
  w.Date.UTC = realDate.UTC;
  function click(id) {
    now += 1000;
    (typeof id === 'string' ? w.document.getElementById(id) : id).click();
  }

  return { w: w, os: w.InkOS, requests: requests, sockets: sockets, intervals: intervals, timeouts: timeouts, click: click, setNow: function (value) { now = value; },
    el: function (id) { return w.document.getElementById(id); },
    saved: function (key) { return JSON.parse(w.localStorage.getItem('koboink_os_v1_' + key)); },
    close: function () { w.close(); assert.deepEqual(errors, []); } };
}

function game(extra) {
  return Object.assign({ type: 'state', status: 'playing', yourTurn: true, joined: 1, humans: 1, mode: 'seven', canStart: false, winner: null,
    top: { id: 't1', color: 'red', value: '3' }, you: { hand: [{ id: 'c1', color: 'red', value: '4' }, { id: 'c2', color: 'wild', value: 'draw4' }] },
    opponents: [{ ai: true, count: 7, turn: false }] }, extra || {});
}

function connectGame(h) {
  h.os.openApp('uno'); h.requests[0].respond(200, []);
  h.el('uno-humans').value = '1'; h.el('uno-ai').value = '1';
  h.click('uno-create');
  var create = h.requests[1];
  assert.deepEqual(JSON.parse(create.body), { humans: 1, ai: 1, level: 'simple' });
  create.respond(200, { room: 'ABCD23', humans: 1, aiN: 1, level: 'simple' });
  if (!h.sockets.length) { h.requests[2].respond(200, { player: 'test-secure-player-12345' }); }
  return h.sockets[0];
}

test('new apps belong to their folders, Bureau has no phantom task and top bar is absent', function () {
  var h = shell();
  var desktop = h.w.InkDesktop.getState();
  assert.equal(desktop.assignments.uno, 'games'); assert.equal(desktop.assignments.vdm, 'reading'); assert.equal(desktop.assignments.dashboard, 'organize');
  assert.equal(h.el('btn-start'), null); assert.equal(h.el('os-start-menu'), null);
  assert.equal(h.w.document.querySelector('.topbar'), null);
  assert.equal(h.el('btn-desktop').textContent, 'Bureau');
  assert.equal(h.os.getOpenedApps().length, 0);
  h.close();
});

test('VDM app safely renders text, restricts source links, removes duplicates and persists cache and draft', function () {
  var h = shell(); h.os.openApp('vdm');
  assert.equal(h.requests[0].url, 'https://vdm.toto42perso.workers.dev/api');
  h.requests[0].respond(200, { vdms: [
    { text: 'Today <script>bad()</script>', url: 'javascript:alert(1)' },
    { text: 'Today <script>bad()</script>', url: 'https://evil.test/' },
    { text: 'Bonjour', url: 'https://www.viedemerde.fr/article/test_1.html' }
  ] });
  assert.equal(h.el('vdm-list').querySelectorAll('article').length, 2);
  assert.equal(h.el('vdm-list').querySelectorAll('script').length, 0);
  assert.equal(h.el('vdm-list').querySelectorAll('a').length, 1);
  assert.match(h.el('vdm-list').textContent, /<script>/);
  h.el('vdm-query').value = 'été & chat'; h.el('vdm-query').dispatchEvent(new h.w.Event('input'));
  h.click('vdm-search');
  assert.match(h.requests[1].url, /\?q=%C3%A9t%C3%A9%20%26%20chat$/);
  h.requests[1].respond(200, { vdms: [{ text: 'Autre histoire', url: '' }] });
  h.click('vdm-more'); h.requests[2].respond(200, { vdms: [{ text: 'Autre histoire' }, { text: 'Suite' }] });
  assert.equal(h.el('vdm-list').querySelectorAll('article').length, 2);
  var stored = h.saved('vdm_state');
  assert.equal(stored.query, 'été & chat'); assert.equal(stored.draft, 'été & chat');
  var reload = shell({ vdm_state: stored }); reload.os.openApp('vdm');
  assert.equal(reload.requests.length, 0); assert.match(reload.el('vdm-list').textContent, /Suite/);
  assert.equal(reload.el('vdm-query').value, 'été & chat');
  h.close(); reload.close();
});

test('VDM retains cache on HTTP failures, cancels hidden requests and ignores stale replies', function () {
  var h = shell({ vdm_state: { items: [{ text: 'Kept', url: '' }] } }); h.os.openApp('vdm');
  h.click('vdm-random'); h.requests[0].respond(502, { error: 'private upstream failure' });
  assert.match(h.el('vdm-list').textContent, /Kept/);
  assert.match(h.el('vdm-status').textContent, /502/);
  assert.doesNotMatch(h.el('vdm-status').textContent, /private/);
  h.click('vdm-random'); h.os.openApp('home');
  assert.equal(h.requests[1].aborted, true);
  h.requests[1].respond(200, { vdms: [{ text: 'Late' }] });
  assert.doesNotMatch(h.el('vdm-list').textContent, /Late/);
  h.close();
});

function weatherData(extra) {
  return { current: Object.assign({ temperature_2m: 8, precipitation: 0.5, is_day: 1 }, extra || {}),
    daily: { sunrise: ['2026-12-07T08:00'], sunset: ['2026-12-07T17:00'] } };
}
function btcData(amount) { return { data: { base: 'BTC', currency: 'EUR', amount: amount || '12345.67' } }; }

test('Dashboard uses direct public APIs, isolates errors and stops minute refresh when hidden', function () {
  var h = shell(null, null, Date.parse('2026-12-07T11:34:56Z')); h.os.openApp('dashboard');
  assert.deepEqual(h.requests.map(function (x) { return new URL(x.url).hostname; }), ['api.open-meteo.com', 'api.coinbase.com']);
  assert.match(h.requests[0].url, /latitude=45.642&longitude=4.686/);
  assert.match(h.requests[0].url, /current=temperature_2m,precipitation,is_day/);
  assert.match(h.requests[1].url, /BTC-EUR/);
  h.requests.forEach(function (x) { assert.equal(x.withCredentials, undefined); assert.deepEqual(x.headers, {}); });
  h.requests[0].respond(200, weatherData()); h.requests[1].respond(200, btcData());
  assert.equal(h.el('dashboard-time').textContent, '12:34');
  assert.equal(h.el('dashboard-btc').textContent, '12345,67 €');
  assert.equal(h.el('dashboard-daynight').textContent, 'Jour');
  assert.equal(h.el('dashboard-rain').textContent, 'Oui');
  assert.match(h.el('dashboard-progress').textContent, /52 %/);
  assert.equal(h.el('dashboard-battery').textContent, 'Non exposée par ce navigateur');
  var timer = Object.values(h.intervals).filter(function (x) { return x.delay === 60000; });
  assert.equal(timer.length, 1); timer[0].fn(); assert.equal(h.requests.length, 2, 'No early polling');
  h.click('dashboard-refresh');
  h.requests[2].respond(500, {}); h.requests[3].respond(200, btcData('0'));
  assert.equal(h.el('dashboard-btc').textContent, '12345,67 €');
  assert.equal(h.el('dashboard-temp').textContent, '8 °C');
  assert.match(h.el('dashboard-status').textContent, /500/);
  h.os.openApp('home'); assert.equal(Object.keys(h.intervals).length, 0);
  var reload = shell({ dashboard_state: h.saved('dashboard_state') }); reload.os.openApp('dashboard');
  assert.equal(reload.el('dashboard-btc').textContent, '12345,67 €');
  reload.os.openApp('home');
  assert.equal(reload.requests.every(function (x) { return x.aborted; }), true);
  reload.requests[0].respond(200, weatherData({ temperature_2m: 20 }));
  assert.equal(reload.el('dashboard-temp').textContent, '8 °C');
  h.close(); reload.close();
});

test('UNO creates server identity without crypto, plays and chooses a wild color without color UI or sounds', function () {
  var h = shell(); Object.defineProperty(h.w, 'crypto', { value: undefined });
  var socket = connectGame(h);
  assert.equal(h.requests[2].url, 'https://infiniuno.toto42perso.workers.dev/api/player');
  assert.match(socket.url, /^wss:\/\/infiniuno\.toto42perso\.workers\.dev\/room\/ABCD23\?/);
  assert.match(socket.url, /player=test-secure-player-12345/);
  socket.deliver(game());
  assert.match(h.el('uno-hand').textContent, /Rouge \[R\]/);
  h.click(h.el('uno-hand').querySelector('[data-uno-card="c1"]'));
  assert.deepEqual(socket.messages[0], { type: 'play', id: 'c1' });
  h.click('uno-draw'); assert.equal(socket.messages.length, 1, 'Wait for acknowledgement; do not duplicate actions');
  socket.deliver(game());
  // Different button so touch debounce from the previous card cannot suppress it.
  h.click(h.el('uno-hand').querySelector('[data-uno-card="c2"]'));
  assert.equal(h.el('uno-colors').style.display, 'block');
  h.click(h.el('uno-colors').querySelector('[data-uno-color="blue"]'));
  assert.deepEqual(socket.messages[1], { type: 'play', id: 'c2', color: 'blue' });
  socket.deliver(game()); h.click('uno-draw'); assert.deepEqual(socket.messages[2], { type: 'draw' });
  h.click('uno-invite'); assert.doesNotMatch(h.el('uno-link').textContent, /test-secure-player/);
  assert.match(h.el('uno-link').textContent, /ABCD23/);
  assert.equal(h.saved('uno_state').room, 'ABCD23');
  assert.doesNotMatch(JSON.stringify(h.saved('uno_state')), /test-secure-player|hand|c1/);
  h.os.openApp('home'); assert.equal(socket.closed, true);
  socket.deliver(game({ winner: 'you' })); assert.doesNotMatch(h.el('uno-summary').textContent, /gagnez/);
  h.os.openApp('uno'); assert.equal(h.sockets.length, 2);
  h.close();
});

test('UNO handles waiting, start mode, invalid state, errors and winner state safely', function () {
  var h = shell(); var socket = connectGame(h);
  socket.deliver(game({ status: 'waiting', canStart: true, yourTurn: false }));
  h.el('uno-mode').value = 'full'; h.el('uno-mode').dispatchEvent(new h.w.Event('change'));
  assert.deepEqual(socket.messages[0], { type: 'mode', mode: 'full' });
  socket.deliver(game({ status: 'waiting', canStart: true, mode: 'full' }));
  h.click('uno-start'); assert.deepEqual(socket.messages[1], { type: 'start', mode: 'full' });
  socket.deliver({ type: 'state', status: 'playing' }); assert.match(h.el('uno-status').textContent, /inattendu/);
  socket.deliver({ type: 'error', message: '<script>unsafe</script>' });
  assert.equal(h.el('uno-status').querySelector('script'), null); assert.match(h.el('uno-status').textContent, /<script>/);
  socket.deliver(game({ winner: 'you' })); assert.match(h.el('uno-summary').textContent, /Vous gagnez/);
  assert.equal(h.el('uno-draw').disabled, true); assert.equal(h.el('uno-again').style.display, 'inline-block');
  h.close();
});

test('UNO shows missing WebSocket/CORS errors and never accepts HTML or hostile room codes', function () {
  var h = shell(); h.os.openApp('uno');
  h.requests[0].onerror(); assert.match(h.el('uno-status').textContent, /CORS/);
  h.el('uno-code').value = '<script>'; h.click('uno-join'); assert.equal(h.sockets.length, 0);
  h.close();
  h = shell({}, 'test-secure-player-12345'); h.w.WebSocket = undefined;
  h.os.openApp('uno'); h.requests[0].respond(200, []);
  h.el('uno-code').value = 'ABCD23'; h.click('uno-join');
  assert.match(h.el('uno-status').textContent, /WebSocket indisponible/);
  h.close();
});

test('Worker XHR handles timeout, unreadable JSON and cancellation without replaying or sending cookies', function () {
  var h = shell(); var messages = [];
  h.w.InkWorkers.request('vdm', 'GET', '/api', null, function (error) { messages.push(error); });
  assert.equal(h.requests[0].withCredentials, undefined);
  h.requests[0].ontimeout(); h.requests[0].respond(200, {}); assert.equal(messages.length, 1);
  h.w.InkWorkers.request('vdm', 'GET', '/api', null, function (error) { messages.push(error); });
  h.requests[1].respond(200, '<html>not json</html>'); assert.match(messages[1], /illisible/);
  var handle = h.w.InkWorkers.request('vdm', 'GET', '/api', null, function () { throw new Error('stale callback'); });
  handle.abort(); h.requests[2].respond(200, { vdms: [] });
  assert.equal(h.requests.length, 3);
  h.close();
});

test('UNO reconnects at most three times and never replays a previous move', function () {
  var h = shell(); var socket = connectGame(h);
  socket.deliver(game()); h.click('uno-draw'); assert.equal(socket.messages.length, 1);
  for (var i = 0; i < 3; i++) {
    socket.onclose();
    var entry = Object.entries(h.timeouts).filter(function (pair) { return pair[1].delay === 2000; })[0];
    assert.ok(entry); delete h.timeouts[entry[0]]; entry[1].fn();
    socket = h.sockets[h.sockets.length - 1];
    assert.equal(socket.messages.length, 0);
  }
  socket.onclose();
  assert.equal(Object.values(h.timeouts).filter(function (x) { return x.delay === 2000; }).length, 0);
  assert.match(h.el('uno-status').textContent, /Utilisez Reconnecter/);
  assert.equal(h.sockets.length, 4);
  h.close();
});

test('all three Worker interfaces initialize without modern browser convenience APIs', function () {
  var h = shell();
  ['fetch', 'Promise', 'URL', 'URLSearchParams', 'AudioContext', 'ResizeObserver', 'IntersectionObserver'].forEach(function (name) { h.w[name] = undefined; });
  Object.defineProperty(h.w, 'crypto', { value: undefined });
  ['vdm', 'dashboard', 'uno'].forEach(function (id) { h.os.openApp(id); });
  assert.equal(h.os.getCurrentAppId(), 'uno');
  assert.equal(h.requests.length, 4);
  assert.equal(h.requests.slice(0, 3).every(function (x) { return x.aborted; }), true);
  h.close();
});

test('VDM and Dashboard cache records are included in the portable backup without the UNO player secret', function () {
  var h = shell({ vdm_state: { query: '', items: [{ text: 'A saved VDM', url: '' }] },
    dashboard_state: { btc: { price: 100 }, btcAt: 1 } }, 'private-player-123456');
  h.os.openApp('vdm'); h.os.openApp('dashboard'); h.os.openApp('home');
  var records = h.os.getStoredRecords().records;
  assert.match(records.vdm_state, /A saved VDM/); assert.match(records.dashboard_state, /100/);
  assert.doesNotMatch(JSON.stringify(records), /private-player-123456/);
  h.close();
});

test('desktop and Worker apps show no automatic help or installation tutorials but retain controls and statuses', function () {
  var h = shell();
  assert.equal(h.w.document.querySelector('.desktop-hint'), null);
  ['uno', 'vdm', 'dashboard'].forEach(function (id) {
    h.os.openApp(id);
    assert.doesNotMatch(h.el('app-' + id).textContent, /Première installation|instructions dans docs|Cartes identifiées|Aucun chargement automatique|Aucun compteur FPS/);
    assert.ok(h.el(id + '-status'));
    assert.ok(h.el('app-' + id).querySelector('button'));
  });
  assert.equal(h.w.document.querySelectorAll('[title], [role="tooltip"], [data-tooltip]').length, 0);
  h.close();
});

test('Dashboard computes Paris winter/summer time, both DST transitions, midnight and leap years without networking or Intl', function () {
  [
    ['2026-12-07T12:00:00Z', '13:00', '07/12/2026', 341],
    ['2026-07-07T12:00:00Z', '14:00', '07/07/2026', 188],
    ['2026-03-29T00:30:00Z', '01:30', '29/03/2026', 88],
    ['2026-03-29T01:30:00Z', '03:30', '29/03/2026', 88],
    ['2026-10-25T00:30:00Z', '02:30', '25/10/2026', 298],
    ['2026-10-25T01:30:00Z', '02:30', '25/10/2026', 298],
    ['2026-12-31T23:00:00Z', '00:00', '01/01/2027', 1],
    ['2024-12-31T12:00:00Z', '13:00', '31/12/2024', 366]
  ].forEach(function (entry) {
    var h = shell(null, null, Date.parse(entry[0])); h.w.Intl = undefined; h.w.fetch = undefined;
    h.os.openApp('dashboard');
    assert.equal(h.el('dashboard-time').textContent, entry[1]);
    assert.equal(h.el('dashboard-date').textContent, entry[2]);
    assert.equal(h.saved('dashboard_state').time.dayOfYear, entry[3]);
    assert.equal(h.requests.length, 2, 'Only weather and BTC go over the network');
    h.requests[0].onerror(); h.requests[1].ontimeout();
    assert.equal(h.el('dashboard-time').textContent, entry[1]);
    assert.doesNotMatch(h.el('dashboard-status').textContent, /Worker|Installez/);
    h.close();
  });
});

test('Dashboard refreshes BTC at one minute and weather at ten minutes without overlapping requests', function () {
  var start = Date.parse('2026-12-07T12:00:00Z');
  var h = shell(null, null, start); h.os.openApp('dashboard');
  var tick = Object.values(h.intervals)[0].fn;
  h.requests[0].respond(200, weatherData()); h.requests[1].respond(200, btcData());
  h.setNow(start + 60000); tick();
  assert.equal(h.requests.length, 3); assert.match(h.requests[2].url, /coinbase/);
  assert.equal(h.el('dashboard-time').textContent, '13:01');
  h.setNow(start + 120000); tick(); assert.equal(h.requests.length, 3, 'No overlapping polling');
  h.requests[2].respond(200, btcData());
  h.setNow(start + 600000); tick();
  assert.equal(h.requests.length, 5); assert.match(h.requests[3].url, /open-meteo/); assert.match(h.requests[4].url, /coinbase/);
  h.os.openApp('home'); assert.equal(h.requests.slice(3).every(function (x) { return x.aborted; }), true);
  h.close();
});

test('Dashboard rejects malformed public API data, wrong BTC currency and duplicate callbacks without losing its cache', function () {
  var h = shell(); h.os.openApp('dashboard');
  h.requests[0].respond(200, weatherData()); h.requests[1].respond(200, btcData());
  h.click('dashboard-refresh');
  h.requests[2].respond(200, weatherData({ temperature_2m: 999, precipitation: -1 }));
  h.requests[3].respond(200, { data: { base: 'BTC', currency: 'USD', amount: '100' } });
  assert.equal(h.el('dashboard-temp').textContent, '8 °C'); assert.equal(h.el('dashboard-btc').textContent, '12345,67 €');
  assert.match(h.el('dashboard-status').textContent, /Format inattendu/);
  h.click('dashboard-refresh');
  h.requests[4].respond(200, '<html>'); h.requests[5].ontimeout();
  assert.match(h.el('dashboard-status').textContent, /illisible/);
  h.requests[5].respond(200, btcData('99999'));
  assert.equal(h.el('dashboard-btc').textContent, '12345,67 €');
  h.close();
});

test('UNO records personal results once and retains the last room without storing identity or hands', function () {
  var h = shell(); var socket = connectGame(h);
  socket.deliver(game({ winner: 'you', status: 'playing' })); socket.deliver(game({ winner: 'you', status: 'playing' }));
  assert.equal(h.saved('uno_history').items.length, 1); assert.equal(h.saved('uno_history').items[0].won, true);
  assert.doesNotMatch(JSON.stringify(h.saved('uno_history')), /test-secure-player|hand|player/);
  h.click('uno-leave'); assert.equal(h.saved('uno_state').lastRoom, 'ABCD23'); h.click('uno-resume');
  assert.match(h.sockets[h.sockets.length - 1].url, /room\/ABCD23/); h.close();
});
