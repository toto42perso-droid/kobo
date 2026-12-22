'use strict';
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var JSDOM = require('jsdom').JSDOM;

function harness(app, path, initial, pendingTabAuth, device) {
  var dom = new JSDOM('<div id="app"></div>', {
    url: 'https://example.test/' + (path || ''), runScripts: 'outside-only'
  });
  var win = dom.window;
  Object.defineProperty(win.navigator, 'userAgent', { value: device === 'reader' ? 'Mozilla/5.0 (Linux; U; armv7l) AppleWebKit/538.1' : 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', configurable: true });
  if (device === 'no-crypto') { Object.defineProperty(win, 'crypto', { value: undefined }); }
  if (pendingTabAuth) { win.sessionStorage.setItem('ink_puter_tab_auth_v1', JSON.stringify(pendingTabAuth)); }
  var errors = [];
  win.addEventListener('error', function (event) { errors.push(String(event.error || event.message)); event.preventDefault(); });
  var closeWindow = win.close.bind(win);
  win.close = function () { closeWindow(); assert.deepEqual(errors, [], 'Uncaught browser errors'); };
  var apps = {};
  var requests = [];
  var saved = JSON.parse(JSON.stringify(initial || {}));
  win.InkOS = {
    registerApp: function (definition) { apps[definition.id] = definition; },
    escapeHtml: function (value) {
      var div = win.document.createElement('div');
      div.textContent = String(value || '');
      return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },
    loadJson: function (key, fallback) { return saved[key] ? win.JSON.parse(JSON.stringify(saved[key])) : fallback; },
    saveJson: function (key, value) { saved[key] = JSON.parse(JSON.stringify(value)); return true; },
    bindTap: function (element, handler) { element.addEventListener('click', handler); }
  };
  function Xhr() { this.headers = {}; requests.push(this); }
  Xhr.prototype.open = function (method, url) { this.method = method; this.url = url; };
  Xhr.prototype.setRequestHeader = function (key, value) { this.headers[key] = value; };
  Xhr.prototype.send = function (body) { this.body = body; };
  Xhr.prototype.abort = function () { this.aborted = true; };
  Xhr.prototype.respond = function (status, body) {
    this.status = status; this.responseText = body; this.readyState = 4;
    this.onreadystatechange();
  };
  win.XMLHttpRequest = Xhr;
  if (device === 'reader') {
    var mockOS = win.InkOS;
    win.eval(fs.readFileSync('js/core.js', 'utf8'));
    mockOS.bindTap = win.InkOS.bindTap;
    win.InkOS = mockOS;
  }
  win.eval(fs.readFileSync('js/apps/' + app + '.js', 'utf8'));
  apps[app].init(win.document.getElementById('app'));
  return { win: win, app: apps[app], requests: requests, saved: saved,
    click: function (id) { win.document.getElementById(id).click(); },
    el: function (id) { return win.document.getElementById(id); } };
}

test('weather requests a fresh forecast on every opening and preserves cached report on failure', function () {
  var h = harness('weather');
  assert.equal(h.requests.length, 0);
  h.app.onShow();
  assert.equal(h.requests.length, 1);
  assert.match(h.requests[0].url, /api.open-meteo.com/);
  assert.match(h.requests[0].url, /&_=/);
  h.el('wth-report-box').textContent = 'Ancien bulletin';
  h.app.onShow();
  assert.equal(h.requests.length, 2);
  assert.equal(h.requests[0].aborted, true);
  h.requests[1].ontimeout();
  assert.match(h.el('wth-status').textContent, /non actualisé/);
  assert.equal(h.el('wth-report-box').textContent, 'Ancien bulletin');
  h.win.close();
});

test('Frandroid uses same-origin snapshot on root and /site/, refreshes and caches it', function () {
  ['', 'site/'].forEach(function (path) {
    var h = harness('rss', path);
    h.app.onShow();
    assert.equal(h.requests.length, 1);
    assert.match(h.requests[0].url, path ? /^\.\.\/data\/frandroid.json/ : /^data\/frandroid.json/);
    h.requests[0].respond(200, JSON.stringify({ updatedAt: '2026-12-07T10:00:00Z', items: [
      { title: '<script>Title</script>', summary: 'Résumé Frandroid', date: 'Aujourd’hui', link: 'https://www.frandroid.com/test' }
    ] }));
    assert.match(h.el('news-list').textContent, /Résumé Frandroid/);
    assert.equal(h.el('news-list').querySelectorAll('script').length, 0);
    assert.equal(h.saved.frandroid_news.items.length, 1);
    assert.match(h.el('news-status').textContent, /2026-12-07/);
    h.app.onShow();
    assert.equal(h.requests.length, 2);
    h.win.close();
  });
});

test('Frandroid falls back to official XML and retains cache when all requests fail', function () {
  var h = harness('rss');
  h.app.onShow();
  h.requests[0].respond(404, '');
  assert.match(h.requests[1].url, /frandroid.com%2Ffeed/);
  h.requests[1].respond(200, '<rss><channel><item><title>Tech</title><description>&lt;p&gt;Résumé&lt;/p&gt;</description><link>https://www.frandroid.com/tech</link></item></channel></rss>');
  assert.match(h.el('news-list').textContent, /Tech/);
  h.app.onShow();
  h.requests[2].respond(503, '');
  h.requests[3].ontimeout();
  h.requests[4].onerror();
  assert.match(h.el('news-list').textContent, /Tech/);
  assert.match(h.el('news-status').textContent, /Copie conservée/);
  h.win.close();
});

test('browser retries CORS relay, resolves relative URLs and rebuilds safe text only', function () {
  var h = harness('browser');
  h.el('brw-url-input').value = 'example.org/a/b';
  h.click('brw-btn-go');
  h.requests[0].respond(503, '');
  assert.match(h.requests[1].url, /corsproxy.io/);
  h.requests[1].respond(200, '<html><body><main><p>Hello <a href="../next?q=1">Next</a></p><script>evil()</script><a href="data:text/html,evil">Bad</a><img src=x onerror="evil()"></main></body></html>');
  assert.match(h.el('brw-viewport').textContent, /Hello/);
  assert.equal(h.el('brw-viewport').querySelectorAll('script, img, iframe, [onclick]').length, 0);
  assert.equal(h.el('brw-direct').href, 'https://example.org/a/b');
  h.el('brw-viewport').querySelector('button').click();
  assert.match(h.requests[2].url, /https%3A%2F%2Fexample.org%2Fnext%3Fq%3D1/);
  h.el('brw-url-input').value = 'javascript:alert(1)';
  h.click('brw-btn-go');
  assert.equal(h.requests.length, 3);
  assert.match(h.el('brw-status').textContent, /invalide/);
  h.win.close();
});

test('browser supports old DOMParser implementations and ignores stale responses', function () {
  var h = harness('browser');
  h.win.DOMParser = function () { this.parseFromString = function () { throw new Error('HTML unsupported'); }; };
  h.el('brw-url-input').value = 'first.example'; h.click('brw-btn-go');
  h.el('brw-url-input').value = 'second.example'; h.click('brw-btn-go');
  h.requests[0].respond(200, '<p>Stale</p>');
  assert.doesNotMatch(h.el('brw-viewport').textContent, /Stale/);
  h.requests[1].respond(200, '<p>Current</p>');
  assert.match(h.el('brw-viewport').textContent, /Current/);
  h.win.close();
});

test('Puter sends the verified envelope and persists the token when remembering is enabled', function () {
  var h = harness('ai');
  h.el('ai-question').value = 'Bonjour';
  h.click('ai-send');
  assert.equal(h.requests.length, 0);
  h.el('ai-puter-token').value = 'test-only';
  h.el('ai-puter-model').value = 'example/model';
  h.click('ai-send');
  var request = h.requests[0];
  assert.equal(request.url, 'https://api.puter.com/drivers/call');
  assert.equal(request.withCredentials, true);
  assert.equal(request.headers['Content-Type'], 'text/plain;actually=json');
  var payload = JSON.parse(request.body);
  assert.equal(payload.auth_token, 'test-only');
  assert.equal(payload.interface, 'puter-chat-completion');
  assert.equal(payload.driver, 'ai-chat');
  assert.equal(payload.method, 'complete');
  assert.equal(payload.args.model, 'example/model');
  assert.equal(payload.args.stream, false);
  assert.equal(payload.args.messages[0].content, 'Bonjour');
  request.respond(200, JSON.stringify({ success: true, result: { message: { content: [
    { type: 'text', text: 'Réponse <script>bad()</script>' }
  ] } } }));
  assert.match(h.el('ai-log').textContent, /Réponse/);
  assert.equal(h.el('ai-log').querySelectorAll('script').length, 0);
  assert.equal(h.saved.ai_state_v3.credentials.puter, 'test-only');
  assert.equal(h.saved.ai_state_v3.sessions.puter.history.length, 2);
  h.click('ai-clear');
  assert.equal(h.el('ai-puter-token').value, 'test-only');
  assert.equal(h.el('ai-log').textContent, '');
  h.win.close();
});

test('Gemini remains available without sending Puter conversation history or token', function () {
  var h = harness('ai');
  h.el('ai-question').value = 'Question Puter';
  h.el('ai-puter-token').value = 'puter-secret';
  h.click('ai-send');
  h.requests[0].respond(200, JSON.stringify({ message: { content: 'Puter reply' } }));
  h.el('ai-provider').value = 'gemini';
  h.el('ai-provider').dispatchEvent(new h.win.Event('change'));
  assert.equal(h.el('ai-log').textContent, '');
  h.el('ai-question').value = 'Question Gemini';
  h.el('ai-key').value = 'test-only';
  h.click('ai-send');
  assert.match(h.requests[1].url, /^https:\/\/generativelanguage.googleapis.com/);
  assert.equal(h.requests[1].headers['x-goog-api-key'], 'test-only');
  var payload = JSON.parse(h.requests[1].body);
  assert.equal(payload.contents.length, 1);
  assert.equal(payload.contents[0].parts[0].text, 'Question Gemini');
  assert.doesNotMatch(h.requests[1].body, /puter-secret|Question Puter/);
  h.requests[1].respond(200, JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Gemini reply' }] } }] }));
  assert.match(h.el('ai-log').textContent, /Gemini reply/);
  assert.ok(h.saved.ai_state_v3);
  h.win.close();
});

test('Puter errors, timeout and cancellation never replay requests or expose tokens', function () {
  var h = harness('ai');
  h.el('ai-question').value = 'Test'; h.el('ai-puter-token').value = 'secret';
  h.click('ai-send');
  h.requests[0].respond(401, '{"auth_token":"secret"}');
  assert.match(h.el('ai-status').textContent, /401/);
  assert.doesNotMatch(h.el('ai-status').textContent, /secret/);
  h.click('ai-send'); h.requests[1].ontimeout();
  h.requests[1].respond(200, '{"message":{"content":"Too late"}}');
  assert.equal(h.el('ai-log').textContent, '');
  h.click('ai-send'); h.click('ai-stop');
  assert.equal(h.requests[2].aborted, true);
  h.requests[2].respond(200, '{"message":{"content":"Canceled"}}');
  assert.equal(h.el('ai-log').textContent, '');
  assert.equal(h.requests.length, 3);
  h.win.close();
});

test('Puter sign-in accepts only its exact popup origin, source and attempt id', function () {
  var h = harness('ai');
  var popup = { closed: false, close: function () { popup.closed = true; } };
  var openedUrl;
  h.win.open = function (url) { openedUrl = url; return popup; };
  h.click('ai-puter-connect');
  var attempt = new URL(openedUrl).searchParams.get('msg_id');
  assert.equal(new URL(openedUrl).origin, 'https://puter.com');
  function message(origin, source, id) {
    h.win.dispatchEvent(new h.win.MessageEvent('message', { origin: origin, source: source,
      data: { msg: 'puter.token', msg_id: id, success: true, token: 'safe-token' } }));
  }
  message('https://evil.example', popup, attempt);
  message('https://puter.com', h.win, attempt);
  message('https://puter.com', popup, 'wrong-attempt');
  assert.equal(h.el('ai-puter-token').value, '');
  message('https://puter.com', popup, attempt);
  assert.equal(h.el('ai-puter-token').value, 'safe-token');
  assert.equal(popup.closed, true);
  h.click('ai-clear-credentials');
  message('https://puter.com', popup, attempt);
  assert.equal(h.el('ai-puter-token').value, '');
  assert.ok(h.saved.ai_state_v3);
  h.win.close();
});

test('Puter sign-in reports blocked popups without making an AI request', function () {
  var h = harness('ai');
  h.win.open = function () { return null; };
  h.click('ai-puter-connect');
  assert.match(h.el('ai-status').textContent, /bloquée/);
  assert.equal(h.requests.length, 0);
  h.win.close();
});

test('both entrypoints load all renamed modules and version subresources', function () {
  ['index.html', 'site/index.html'].forEach(function (file) {
    var html = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(html, /kobo/i);
    var dom = new JSDOM(html, { url: 'https://example.test/', runScripts: 'outside-only' });
    var win = dom.window;
    win.scrollTo = function () {};
    var scripts = dom.window.document.querySelectorAll('script[src]');
    Array.prototype.forEach.call(scripts, function (script) {
      assert.match(script.getAttribute('src'), /\?v=/);
      var path = script.getAttribute('src').replace(/^\.\.\//, '').split('?')[0];
      win.eval(fs.readFileSync(path, 'utf8'));
    });
    win.InkOS.boot();
    assert.equal(win.InkOS.getRegisteredApps().length, 21);
    assert.equal(win.document.querySelectorAll('#home-content [data-folder]').length, 5);
    assert.equal(win.document.querySelectorAll('.favorites-grid, #btn-show-desktop').length, 0);
    assert.doesNotMatch(dom.window.document.body.textContent, /kobo/i);
    win.close();
  });
});

test('AI credentials, separate full histories and unsent draft survive initialization', function () {
  var h = harness('ai');
  assert.equal(h.el('ai-puter-model').value, 'cognitivecomputations/dolphin-mistral-24b-venice-edition');
  h.el('ai-puter-token').value = 'save-test';
  h.el('ai-question').value = 'Question conservée';
  h.click('ai-send');
  h.requests[0].respond(200, '{"message":{"content":"Réponse conservée"}}');
  h.el('ai-question').value = 'Brouillon suivant';
  h.el('ai-question').dispatchEvent(new h.win.Event('input', { bubbles: true }));
  var reboot = harness('ai', '', h.saved);
  assert.equal(reboot.el('ai-question').value, 'Brouillon suivant');
  assert.equal(reboot.el('ai-puter-token').value, 'save-test');
  assert.match(reboot.el('ai-log').textContent, /Question conservée/);
  assert.match(reboot.el('ai-log').textContent, /Réponse conservée/);
  assert.equal(reboot.requests.length, 0);
  reboot.el('ai-remember').checked = false;
  reboot.el('ai-remember').dispatchEvent(new reboot.win.Event('change', { bubbles: true }));
  assert.equal(typeof reboot.saved.ai_state_v3.credentials, 'undefined');
  var privateReload = harness('ai', '', reboot.saved);
  assert.equal(privateReload.el('ai-puter-token').value, '');
  assert.equal(privateReload.el('ai-question').value, 'Brouillon suivant');
  h.win.close(); reboot.win.close(); privateReload.win.close();
});

test('credential copy uses legacy user-gesture copy with honest manual fallback', function () {
  var h = harness('ai'); h.el('ai-puter-token').value = 'copy-test';
  h.win.document.execCommand = function (command) {
    assert.equal(command, 'copy'); assert.equal(h.el('ai-copy-value').value, 'copy-test'); return true;
  };
  h.click('ai-token-copy');
  assert.match(h.el('ai-status').textContent, /copié/);
  assert.equal(h.el('ai-copy-value').value, '');
  assert.equal(h.el('ai-puter-token').type, 'password');
  h.win.document.execCommand = function () { return false; };
  h.click('ai-token-copy');
  assert.match(h.el('ai-status').textContent, /non prise en charge/);
  assert.equal(h.el('ai-copy-panel').style.display, 'block');
  assert.equal(h.el('ai-copy-value').selectionStart, 0);
  assert.equal(h.el('ai-copy-value').selectionEnd, 'copy-test'.length);
  h.click('ai-copy-hide');
  assert.equal(h.el('ai-copy-value').value, '');
  h.win.close();
});

test('full AI history is retained even when only recent exchanges are sent as context', function () {
  var h = harness('ai'); h.el('ai-puter-token').value = 'test-context';
  var i;
  for (i = 0; i < 9; i++) {
    h.el('ai-question').value = 'Question ' + i;
    h.click('ai-send');
    h.requests[i].respond(200, '{"message":{"content":"Reply"}}');
  }
  assert.equal(h.saved.ai_state_v3.sessions.puter.history.length, 18);
  assert.equal(JSON.parse(h.requests[8].body).args.messages.length, 13);
  h.win.close();
});

test('published sources never embed an account JWT and authId stays a nonce', function () {
  var paths = ['index.html', 'site/index.html', 'js/core.js', 'js/desktop.js', 'js/persistence.js'];
  fs.readdirSync('js/apps').forEach(function (name) { if (/\.js$/.test(name)) { paths.push('js/apps/' + name); } });
  paths.forEach(function (path) {
    var containsToken = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(fs.readFileSync(path, 'utf8'));
    assert.equal(containsToken, false, 'Retirer le jeton de compte avant publication : ' + path);
  });
  assert.equal(/var authId = '';/.test(fs.readFileSync('js/apps/ai.js', 'utf8')), true, 'authId doit être initialisé vide, pas avec un identifiant de compte.');
});

test('Puter no-referrer origin handshake replies only to the active trusted popup without secrets', function () {
  var h = harness('ai', '?private=do-not-forward');
  h.el('ai-puter-token').value = 'private-token';
  var replies = [];
  function popup() {
    return { closed: false, close: function () { this.closed = true; }, postMessage: function (data, origin) { replies.push({ data: data, origin: origin }); } };
  }
  var first = popup();
  var current = first;
  var url;
  h.win.open = function (value) { url = value; return current; };
  function deliver(origin, source, data) {
    h.win.dispatchEvent(new h.win.MessageEvent('message', { origin: origin, source: source, data: data }));
  }
  deliver('https://puter.com', first, { msg: 'requestOrigin' });
  h.click('ai-puter-connect');
  deliver('https://evil.example', first, { msg: 'requestOrigin' });
  deliver('https://puter.com.evil.example', first, { msg: 'requestOrigin' });
  deliver('https://puter.com', h.win, { msg: 'requestOrigin' });
  deliver('https://puter.com', first, null);
  deliver('https://puter.com', first, 'requestOrigin');
  assert.equal(replies.length, 0);
  deliver('https://puter.com', first, { msg: 'requestOrigin' });
  assert.equal(replies.length, 1);
  assert.equal(JSON.stringify(replies[0]), '{"data":{"msg":"originResponse"},"origin":"https://puter.com"}');
  assert.equal(h.el('ai-puter-token').value, 'private-token');
  assert.equal(h.requests.length, 0);
  current = popup();
  h.click('ai-puter-connect');
  deliver('https://puter.com', first, { msg: 'requestOrigin' });
  assert.equal(replies.length, 1);
  deliver('https://puter.com', current, { msg: 'requestOrigin' });
  assert.equal(replies.length, 2);
  deliver('https://puter.com', current, { msg: 'puter.token', msg_id: new URL(url).searchParams.get('msg_id'), success: true, token: 'new-test-token' });
  assert.equal(h.el('ai-puter-token').value, 'new-test-token');
  deliver('https://puter.com', current, { msg: 'requestOrigin' });
  assert.equal(replies.length, 2);
  assert.equal(h.saved.ai_state_v3.credentials.puter, 'new-test-token');
  h.win.close();
});

test('Puter origin handshake send failures are handled without exposing secrets', function () {
  var h = harness('ai');
  var popup = { closed: false, close: function () { this.closed = true; }, postMessage: function () { throw new Error('private-details'); } };
  h.win.open = function () { return popup; };
  h.click('ai-puter-connect');
  h.win.dispatchEvent(new h.win.MessageEvent('message', { origin: 'https://puter.com', source: popup, data: { msg: 'requestOrigin' } }));
  assert.match(h.el('ai-status').textContent, /Échange.*impossible/);
  assert.doesNotMatch(h.el('ai-status').textContent, /private-details/);
  h.app.onClose();
  h.win.close();
});

test('Puter access verification uses whoami only, confirms a valid account, and keeps drafts and credentials', function () {
  var h = harness('ai');
  h.click('ai-puter-verify');
  assert.equal(h.requests.length, 0);
  h.el('ai-puter-token').value = 'test-access';
  h.el('ai-question').value = 'Keep this draft';
  h.click('ai-puter-verify');
  var xhr = h.requests[0];
  assert.equal(xhr.method, 'GET');
  assert.equal(xhr.url, 'https://api.puter.com/whoami');
  assert.equal(xhr.headers.Authorization, 'Bearer test-access');
  assert.equal(xhr.withCredentials, true);
  assert.equal(xhr.body, null);
  xhr.respond(200, JSON.stringify({ uuid: 'test-user', username: 'private-name' }));
  assert.match(h.el('ai-status').textContent, /Accès au compte Puter confirmé/);
  assert.match(h.el('ai-status').textContent, /ne valide pas encore le modèle/);
  assert.doesNotMatch(h.el('ai-status').textContent, /test-access|private-name|test-user/);
  assert.equal(h.el('ai-question').value, 'Keep this draft');
  assert.equal(h.el('ai-puter-token').value, 'test-access');
  assert.equal(h.el('ai-log').textContent, '');
  h.win.close();
});

test('Puter access verification distinguishes known auth causes without revealing raw errors or retrying', function () {
  [
    { response: { code: 'reauth_required', reason: 'session_expired' }, text: /session a expiré/ },
    { response: { error: { code: 'reauth_required', reason: 'session_revoked' } }, text: /session a été révoquée/ },
    { response: { error: 'reauth_required' }, text: /exige une nouvelle connexion/ },
    { response: { code: 'token_auth_failed' }, text: /ne reconnaît pas/ },
    { response: { code: 'token_missing' }, text: /ne pas avoir reçu/ },
    { response: { code: 'unknown-private', message: 'test-private-token' }, text: /refuse cet identifiant/ }
  ].forEach(function (item) {
    var h = harness('ai');
    h.el('ai-puter-token').value = 'test-private-token';
    h.click('ai-puter-verify');
    item.response.private = 'test-private-token';
    h.requests[0].respond(401, JSON.stringify(item.response));
    assert.match(h.el('ai-status').textContent, item.text);
    assert.doesNotMatch(h.el('ai-status').textContent, /test-private-token|unknown-private/);
    assert.equal(h.requests.length, 1);
    assert.equal(h.el('ai-puter-token').value, 'test-private-token');
    h.win.close();
  });
});

test('Puter access verification handles non-JSON, invalid success, network, timeout and stop', function () {
  var h = harness('ai');
  h.el('ai-puter-token').value = 'test-only';
  h.click('ai-puter-verify'); h.requests[0].respond(200, '{}');
  assert.match(h.el('ai-status').textContent, /accès non confirmé/);
  h.click('ai-puter-verify'); h.requests[1].respond(200, '<html>private</html>');
  assert.match(h.el('ai-status').textContent, /illisible/);
  h.click('ai-puter-verify'); h.requests[2].respond(503, '<html>private</html>');
  assert.match(h.el('ai-status').textContent, /503/);
  assert.doesNotMatch(h.el('ai-status').textContent, /private/);
  h.click('ai-puter-verify'); h.requests[3].onerror();
  assert.match(h.el('ai-status').textContent, /ne prouve pas/);
  h.click('ai-puter-verify'); h.requests[4].ontimeout();
  assert.match(h.el('ai-status').textContent, /délai dépassé/);
  h.click('ai-puter-verify'); h.click('ai-stop');
  assert.equal(h.requests[5].aborted, true);
  h.requests[5].respond(200, '{"uuid":"late"}');
  assert.match(h.el('ai-status').textContent, /arrêtée/);
  h.win.close();
});

test('verification cannot duplicate an active request or submit a question', function () {
  var h = harness('ai');
  h.el('ai-puter-token').value = 'test-only';
  h.el('ai-question').value = 'A question';
  h.click('ai-puter-verify'); h.click('ai-puter-verify'); h.click('ai-send');
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].url, 'https://api.puter.com/whoami');
  assert.equal(h.requests[0].body, null);
  h.win.close();
});

test('AI calls explain recognized Puter authentication errors but never erase or resend the credential', function () {
  var h = harness('ai');
  h.el('ai-puter-token').value = 'private-credential';
  h.el('ai-question').value = 'A question'; h.click('ai-send');
  h.requests[0].respond(401, '{"code":"reauth_required","reason":"session_expired","reauth_token":"private-credential"}');
  assert.match(h.el('ai-status').textContent, /session a expiré/);
  assert.doesNotMatch(h.el('ai-status').textContent, /private-credential/);
  assert.equal(h.requests.length, 1);
  assert.equal(h.el('ai-question').value, 'A question');
  assert.equal(h.el('ai-puter-token').value, 'private-credential');
  h.win.close();
});

test('Puter credentials with whitespace or Bearer prefix are rejected locally before any request', function () {
  var h = harness('ai');
  h.el('ai-question').value = 'A question';
  h.el('ai-puter-token').value = 'Bearer test-only';
  h.click('ai-send'); h.click('ai-puter-verify');
  assert.equal(h.requests.length, 0);
  assert.match(h.el('ai-status').textContent, /sans préfixe Bearer/);
  h.win.close();
});

function clickSameTab(h) {
  var link = h.el('ai-puter-connect-tab');
  var allowed;
  function capture(event) { allowed = !event.defaultPrevented; event.preventDefault(); }
  link.addEventListener('click', capture);
  link.click();
  link.removeEventListener('click', capture);
  return allowed;
}

test('second Puter sign-in navigates a native same-tab link with origin-only referrer and saves drafts first', function () {
  var h = harness('ai', '?private=secret-fragment#setapi-already-cleaned');
  h.win.open = function () { throw new Error('Must not open a new window'); };
  h.el('ai-question').value = 'Draft before leaving';
  h.el('ai-puter-token').value = 'old-private-token';
  var saves = 0;
  h.win.InkOS.saveAll = function () { saves++; return true; };
  assert.equal(clickSameTab(h), true);
  var link = h.el('ai-puter-connect-tab');
  assert.equal(link.target, '_self');
  assert.equal(link.getAttribute('referrerpolicy'), 'origin');
  var url = new URL(link.href);
  assert.equal(url.origin, 'https://puter.com');
  assert.equal(url.pathname, '/action/sign-in');
  assert.equal(url.searchParams.get('cross_origin_isolated'), 'true');
  assert.equal(url.searchParams.get('request_auth'), 'true');
  var pending = JSON.parse(h.win.sessionStorage.getItem('ink_puter_tab_auth_v1'));
  assert.match(pending.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(url.searchParams.get('signin_session'), pending.id);
  assert.equal(url.searchParams.get('msg_id'), pending.id);
  assert.doesNotMatch(link.href + JSON.stringify(pending), /old-private-token|secret-fragment|Draft/);
  assert.equal(h.saved.ai_state_v3.sessions.puter.draft, 'Draft before leaving');
  assert.equal(saves, 1);
  assert.equal(h.requests.length, 0);
  assert.ok(h.el('ai-puter-connect'));
  h.win.close();
});

test('same-tab Puter return collects a token through the pinned relay once and never calls AI', function () {
  var h = harness('ai');
  h.el('ai-question').value = 'Keep draft';
  h.el('ai-puter-token').value = 'old';
  assert.equal(clickSameTab(h), true);
  var pending = JSON.parse(h.win.sessionStorage.getItem('ink_puter_tab_auth_v1'));
  h.win.dispatchEvent(new h.win.Event('pageshow'));
  h.win.dispatchEvent(new h.win.Event('pageshow'));
  h.click('ai-send'); h.click('ai-puter-verify');
  assert.equal(h.requests.length, 1);
  var xhr = h.requests[0];
  assert.equal(xhr.url, 'https://api.puter.com/login/wait');
  assert.equal(xhr.method, 'POST');
  assert.equal(xhr.headers['Content-Type'], 'application/json');
  assert.equal(xhr.headers.Authorization, undefined);
  assert.equal(xhr.timeout, 15000);
  assert.equal(xhr.withCredentials, true);
  assert.deepEqual(JSON.parse(xhr.body), { session: pending.id });
  xhr.respond(200, '{"auth_token":"new-test-token"}');
  assert.equal(h.el('ai-puter-token').value, 'new-test-token');
  assert.equal(h.saved.ai_state_v3.credentials.puter, 'new-test-token');
  assert.equal(h.el('ai-question').value, 'Keep draft');
  assert.equal(h.win.sessionStorage.getItem('ink_puter_tab_auth_v1'), null);
  assert.match(h.el('ai-status').textContent, /Jeton reçu/);
  assert.doesNotMatch(h.el('ai-status').textContent, /new-test-token/);
  h.win.dispatchEvent(new h.win.Event('pageshow'));
  assert.equal(h.requests.length, 1);
  h.win.close();
});

test('same-tab attempt resumes on a full reload but stale or malformed sessions never call the relay', function () {
  var valid = { id: '12345678-1234-4123-8123-123456789abc', created: Date.now() };
  var h = harness('ai', '', {}, valid);
  assert.equal(h.requests.length, 1);
  h.requests[0].respond(200, '{"auth_token":"reloaded-test-token"}');
  assert.equal(h.el('ai-puter-token').value, 'reloaded-test-token');
  h.win.close();
  [{ id: valid.id, created: Date.now() - 700000 }, { id: 'https://evil.test', created: Date.now() }, { id: valid.id, created: 'bad' }].forEach(function (pending) {
    var bad = harness('ai', '', {}, pending);
    assert.equal(bad.requests.length, 0);
    assert.equal(bad.win.sessionStorage.getItem('ink_puter_tab_auth_v1'), null);
    assert.match(bad.el('ai-status').textContent, /expirée ou invalide/);
    bad.win.close();
  });
});

test('same-tab relay failure keeps old token and drafts without retrying or reflecting raw server messages', function () {
  [
    { status: 408, body: '{"message":"private-detail"}' },
    { status: 200, body: '{"auth_token":""}' },
    { status: 200, body: '{"auth_token":"Bearer invalid"}' },
    { status: 200, body: '<html>private-detail</html>' }
  ].forEach(function (response) {
    var h = harness('ai');
    h.el('ai-puter-token').value = 'old-token';
    h.el('ai-question').value = 'Draft';
    clickSameTab(h); h.win.dispatchEvent(new h.win.Event('pageshow'));
    h.requests[0].respond(response.status, response.body);
    assert.equal(h.el('ai-puter-token').value, 'old-token');
    assert.equal(h.el('ai-question').value, 'Draft');
    assert.doesNotMatch(h.el('ai-status').textContent, /private-detail/);
    assert.equal(h.win.sessionStorage.getItem('ink_puter_tab_auth_v1'), null);
    h.win.dispatchEvent(new h.win.Event('pageshow'));
    assert.equal(h.requests.length, 1);
    h.win.close();
  });
});

test('stopping a same-tab retrieval aborts it and ignores late responses', function () {
  var h = harness('ai');
  clickSameTab(h); h.win.dispatchEvent(new h.win.Event('pageshow'));
  h.click('ai-stop');
  assert.equal(h.requests[0].aborted, true);
  assert.equal(h.win.sessionStorage.getItem('ink_puter_tab_auth_v1'), null);
  h.requests[0].respond(200, '{"auth_token":"late-token"}');
  assert.equal(h.el('ai-puter-token').value, '');
  assert.match(h.el('ai-status').textContent, /arrêtée/);
  h.win.close();
});

test('same-tab navigation is cancelled when storage or saving is unavailable', function () {
  var h = harness('ai');
  h.win.InkOS.saveAll = function () { return false; };
  assert.equal(clickSameTab(h), false);
  assert.match(h.el('ai-status').textContent, /Départ annulé/);
  assert.equal(h.win.sessionStorage.getItem('ink_puter_tab_auth_v1'), null);
  h.win.close();
  h = harness('ai');
  Object.defineProperty(h.win, 'sessionStorage', { get: function () { throw new Error('denied'); } });
  assert.equal(clickSameTab(h), false);
  assert.match(h.el('ai-status').textContent, /impossible/);
  assert.equal(h.requests.length, 0);
  h.win.close();
});

test('reader WebKit538 both connection controls handle touch once, stay local and do not open Puter', function () {
  var h = harness('ai', '', {}, null, 'reader');
  h.win.open = function () { throw new Error('No popup on the reader'); };
  var focused = 0;
  h.el('ai-local-token').focus = function () { focused++; };
  ['ai-puter-connect', 'ai-puter-connect-tab'].forEach(function (id) {
    var button = h.el(id);
    assert.match(button.textContent, /jeton/);
    var start = new h.win.Event('touchstart', { bubbles: true, cancelable: true });
    Object.defineProperty(start, 'touches', { value: [{ clientX: 20, clientY: 20 }] });
    button.dispatchEvent(start);
    var end = new h.win.Event('touchend', { bubbles: true, cancelable: true });
    Object.defineProperty(end, 'changedTouches', { value: [{ clientX: 21, clientY: 22 }] });
    button.dispatchEvent(end);
    assert.equal(end.defaultPrevented, true);
    button.click();
  });
  assert.equal(focused, 2, 'Each touch + synthetic click must activate once');
  assert.equal(h.win.location.href, 'https://example.test/');
  assert.equal(h.el('ai-local-login').style.display, 'block');
  assert.match(h.el('ai-status').textContent, /Connexion locale/);
  assert.match(h.el('ai-local-login').textContent, /PC ou téléphone/);
  assert.equal(h.requests.length, 0);
  assert.equal(h.win.sessionStorage.getItem('ink_puter_tab_auth_v1'), null);
  h.win.close();
});

test('reader connection controls ignore scrolling gestures and handle a mouse or keyboard click', function () {
  var h = harness('ai', '', {}, null, 'reader');
  var focused = 0;
  h.el('ai-local-token').focus = function () { focused++; };
  var button = h.el('ai-puter-connect');
  var start = new h.win.Event('touchstart');
  Object.defineProperty(start, 'touches', { value: [{ clientX: 20, clientY: 20 }] });
  button.dispatchEvent(start);
  var end = new h.win.Event('touchend');
  Object.defineProperty(end, 'changedTouches', { value: [{ clientX: 20, clientY: 120 }] });
  button.dispatchEvent(end);
  assert.equal(focused, 0);
  button.click();
  assert.equal(focused, 1);
  assert.equal(h.requests.length, 0);
  h.win.close();
});

test('without secure randomness both connection buttons use local token entry instead of failing', function () {
  var h = harness('ai', '', {}, null, 'no-crypto');
  h.win.open = function () { throw new Error('No popup without secure randomness'); };
  h.click('ai-puter-connect');
  assert.equal(clickSameTab(h), false);
  assert.equal(h.el('ai-local-login').style.display, 'block');
  assert.equal(h.requests.length, 0);
  h.win.close();
});

test('manual reader token activation restores Dolphin, preserves drafts and Gemini and does not claim authentication', function () {
  var initial = { provider: 'puter', remember: true, puterModel: 'other-model', credentials: { puter: 'old-token', gemini: 'keep-gemini' }, sessions: { puter: { history: [{ role: 'user', content: 'Keep this history' }], draft: 'Keep draft' } } };
  var h = harness('ai', '', { ai_state_v3: initial }, null, 'reader');
  h.el('ai-puter-token').value = ' new-test-token ';
  h.click('ai-puter-apply');
  assert.equal(h.saved.ai_state_v3.credentials.puter, 'new-test-token');
  assert.equal(h.saved.ai_state_v3.credentials.gemini, 'keep-gemini');
  assert.equal(h.saved.ai_state_v3.puterModel, 'cognitivecomputations/dolphin-mistral-24b-venice-edition');
  assert.equal(h.saved.ai_state_v3.sessions.puter.draft, 'Keep draft');
  assert.equal(h.saved.ai_state_v3.sessions.puter.history[0].content, 'Keep this history');
  assert.match(h.el('ai-status').textContent, /enregistré localement/);
  assert.match(h.el('ai-status').textContent, /ne valide pas/);
  assert.doesNotMatch(h.el('ai-status').textContent, /new-test-token/);
  assert.equal(h.requests.length, 0);
  h.win.close();
});

test('manual token entry rejects malformed values, respects remember choice and signals save failure', function () {
  ['', 'Bearer test-token', new Array(16386).join('x')].forEach(function (token) {
    var h = harness('ai');
    h.el('ai-puter-token').value = token; h.click('ai-puter-apply');
    assert.match(h.el('ai-status').textContent, /sans préfixe Bearer/);
    assert.equal(h.requests.length, 0);
    h.win.close();
  });
  var h = harness('ai');
  h.el('ai-remember').checked = false;
  h.el('ai-puter-token').value = 'test-token'; h.click('ai-puter-apply');
  assert.equal(h.saved.ai_state_v3.credentials, undefined);
  assert.match(h.el('ai-status').textContent, /mémoire seulement/);
  h.win.close();
  h = harness('ai');
  h.win.InkOS.saveJson = function () { return false; };
  h.el('ai-puter-token').value = 'test-token'; h.click('ai-puter-apply');
  assert.match(h.el('ai-status').textContent, /ÉCHEC de sauvegarde/);
  assert.equal(h.el('ai-puter-token').value, 'test-token');
  h.win.close();
});

test('reader connection visibly opens a fullscreen dialog with its own input and close action', function () {
  var h = harness('ai', '', {}, null, 'reader');
  var dialog = h.el('ai-local-login');
  assert.equal(dialog.style.display, 'none');
  h.el('ai-puter-connect').focus();
  h.click('ai-puter-connect');
  assert.equal(dialog.style.display, 'block');
  assert.equal(dialog.getAttribute('role'), 'dialog');
  assert.equal(dialog.getAttribute('aria-modal'), 'true');
  assert.equal(h.win.document.activeElement, h.el('ai-local-token'));
  assert.match(h.el('ai-local-status').textContent, /Connexion locale/);
  h.el('ai-local-token').value = 'unsaved-private-token';
  h.click('ai-local-close');
  assert.equal(dialog.style.display, 'none');
  assert.equal(h.el('ai-local-token').value, '');
  assert.equal(h.el('ai-puter-token').value, '');
  assert.equal(h.win.document.activeElement, h.el('ai-puter-connect'));
  assert.equal(h.requests.length, 0);
  var css = fs.readFileSync('css/eink.css', 'utf8');
  assert.match(css, /\.reader-login-screen\s*\{[^}]*position:\s*fixed;[^}]*width:\s*100%;[^}]*height:\s*100%;/);
  h.win.close();
});

test('dialog validation and save feedback are visible inside the dialog, not only below it', function () {
  var h = harness('ai');
  // Blocked popup uses the same dialog on a recent browser.
  h.win.open = function () { return null; };
  h.click('ai-puter-connect');
  h.el('ai-puter-token').value = 'old-test-token';
  h.el('ai-local-token').value = 'Bearer invalid';
  h.click('ai-local-save');
  assert.match(h.el('ai-local-status').textContent, /sans préfixe Bearer/);
  assert.equal(h.el('ai-puter-token').value, 'old-test-token');
  h.el('ai-local-token').value = 'new-dialog-token';
  h.click('ai-local-save');
  assert.equal(h.el('ai-puter-token').value, 'new-dialog-token');
  assert.equal(h.el('ai-local-token').value, '');
  assert.equal(h.saved.ai_state_v3.credentials.puter, 'new-dialog-token');
  assert.match(h.el('ai-local-status').textContent, /enregistré localement/);
  assert.match(h.el('ai-local-status').textContent, /ne valide pas/);
  assert.doesNotMatch(h.el('ai-local-status').textContent, /new-dialog-token/);
  assert.equal(h.requests.length, 0);
  h.win.close();
});

test('reader dialog closes with Escape and is cleaned up when the app closes', function () {
  var h = harness('ai');
  h.win.open = function () { return null; };
  h.click('ai-puter-connect');
  h.el('ai-local-token').value = 'private-draft';
  h.el('ai-local-login').dispatchEvent(new h.win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.equal(h.el('ai-local-login').style.display, 'none');
  assert.equal(h.el('ai-local-token').value, '');
  h.click('ai-puter-connect');
  h.el('ai-local-token').value = 'private-draft';
  h.app.onClose();
  assert.equal(h.el('ai-local-login').style.display, 'none');
  assert.equal(h.el('ai-local-token').value, '');
  h.win.close();
});

test('browser and reader navigation retain accessible labels without hover tooltips', function () {
  [
    { app: 'browser', labels: { 'brw-btn-back': 'Précédent', 'brw-btn-fwd': 'Suivant' } },
    { app: 'reader', labels: { 'reader-tap-left': 'Page précédente', 'reader-tap-right': 'Page suivante' } }
  ].forEach(function (entry) {
    var h = harness(entry.app);
    assert.equal(h.win.document.querySelectorAll('[title], [role="tooltip"]').length, 0);
    Object.keys(entry.labels).forEach(function (id) {
      assert.equal(h.el(id).getAttribute('aria-label'), entry.labels[id]);
    });
    h.win.close();
  });
});

test('browser sources and both HTML entries contain no native or custom tooltip declarations', function () {
  function checkDirectory(directory) {
    fs.readdirSync(directory, { withFileTypes: true }).forEach(function (entry) {
      var path = directory + '/' + entry.name;
      if (entry.isDirectory()) { checkDirectory(path); }
      else if (/\.(js|css)$/.test(entry.name)) {
        assert.doesNotMatch(fs.readFileSync(path, 'utf8'), /\btitle\s*=\s*["']|setAttribute\(\s*["']title["']|\brole\s*=\s*["']tooltip["']|data-tooltip/i, path);
      }
    });
  }
  checkDirectory('js'); checkDirectory('css');
  ['index.html', 'site/index.html', '404.html'].forEach(function (path) {
    var dom = new JSDOM(fs.readFileSync(path, 'utf8'));
    assert.equal(dom.window.document.querySelectorAll('[title], [role="tooltip"], [data-tooltip]').length, 0, path);
    dom.window.close();
  });
});

test('reader opens empty rather than showing a tutorial, including the unchanged saved welcome book', function () {
  var legacy = JSON.parse(fs.readFileSync('tests/fixtures/legacy-reader.json', 'utf8'));
  [{}, { reader_state: legacy }].forEach(function (initial) {
    var h = harness('reader', '', initial);
    h.app.onResize();
    assert.equal(h.el('reader-book-title').textContent, 'Aucun document');
    assert.doesNotMatch(h.win.document.body.textContent, /Bienvenue|Tapotez|Navigation sans défilement/);
    h.app.onResize();
    assert.equal(h.saved.reader_state.rawText, '');
    if (initial.reader_state) {
      assert.equal(h.saved.reader_state.fontSizePx, 30);
      assert.equal(h.saved.reader_state.marginPx, 24);
      assert.equal(h.saved.reader_state.bookmarks['Mon livre'], 5);
    }
    h.win.close();
  });
});

test('removing the welcome tutorial preserves imported books, changed welcome text and empty documents', function () {
  var legacy = JSON.parse(fs.readFileSync('tests/fixtures/legacy-reader.json', 'utf8'));
  [
    { title: 'Mon livre', rawText: 'Mon texte personnel', format: 'txt' },
    { title: legacy.title, rawText: legacy.rawText + '\nMon ajout personnel', format: 'md' },
    { title: 'Copie personnelle', rawText: legacy.rawText, format: 'md' },
    { title: 'Vide', rawText: '', format: 'txt' }
  ].forEach(function (record) {
    var h = harness('reader', '', { reader_state: record });
    h.app.onResize();
    assert.equal(h.saved.reader_state.title, record.title);
    assert.equal(h.saved.reader_state.rawText, record.rawText);
    assert.equal(h.saved.reader_state.format, record.format);
    h.win.close();
  });
});

test('browser, encyclopedia and Puter login show no introductory tutorials and keep safety notices', function () {
  var browser = harness('browser');
  assert.equal(browser.el('brw-viewport').textContent.trim(), '');
  assert.match(browser.win.document.body.textContent, /pages privées/);
  browser.win.close();
  var wiki = harness('wiki');
  assert.equal(wiki.el('wiki-article').textContent.trim(), '');
  wiki.win.close();
  var ai = harness('ai', '', {}, null, 'reader');
  assert.equal(ai.el('ai-tab-login-help'), null);
  ai.click('ai-puter-connect');
  assert.equal(ai.el('ai-local-login').style.display, 'block');
  assert.doesNotMatch(ai.el('ai-local-login').textContent, /Sur PC ou téléphone|Alternative : ouvrez/);
  assert.match(ai.el('ai-local-login').textContent, /Ne partagez pas votre jeton/);
  assert.match(ai.win.document.body.textContent, /sans chiffrement/);
  ai.win.close();
});

test('deleting one AI conversation preserves credentials, models and the other service after reload', function () {
  var initial = { ai_state_v3: { provider: 'puter', remember: true, credentials: { puter: 'puter-test', gemini: 'gemini-test' },
    puterModel: 'my/puter-model', geminiModel: 'gemini-model', sessions: {
      puter: { history: [{ role: 'user', content: 'Private Puter conversation' }], draft: 'Puter draft' },
      gemini: { history: [{ role: 'user', content: 'Gemini conversation' }], draft: 'Gemini draft' }
    } } };
  var h = harness('ai', '', initial);
  h.click('ai-clear');
  var state = h.saved.ai_state_v3;
  assert.deepEqual(state.sessions.puter, { history: [], draft: '' });
  assert.deepEqual(state.sessions.gemini, initial.ai_state_v3.sessions.gemini);
  assert.deepEqual(state.credentials, initial.ai_state_v3.credentials);
  assert.equal(state.puterModel, 'my/puter-model'); assert.equal(state.geminiModel, 'gemini-model');
  var reload = harness('ai', '', h.saved);
  assert.equal(reload.el('ai-puter-token').value, 'puter-test');
  assert.equal(reload.el('ai-log').textContent, '');
  reload.el('ai-provider').value = 'gemini'; reload.el('ai-provider').dispatchEvent(new reload.win.Event('change'));
  assert.match(reload.el('ai-log').textContent, /Gemini conversation/);
  assert.equal(reload.el('ai-question').value, 'Gemini draft');
  reload.click('ai-clear');
  assert.equal(reload.saved.ai_state_v3.credentials.gemini, 'gemini-test');
  assert.deepEqual(reload.saved.ai_state_v3.sessions.gemini.history, []);
  h.win.close(); reload.win.close();
});

test('deleting AI credentials clears every local credential field but keeps both conversations and drafts', function () {
  var initial = { ai_state_v3: { provider: 'puter', remember: true, credentials: { puter: 'puter-test', gemini: 'gemini-test' },
    sessions: { puter: { history: [{ role: 'user', content: 'Keep Puter' }], draft: 'Keep draft' },
      gemini: { history: [{ role: 'assistant', content: 'Keep Gemini' }], draft: 'Gemini draft' } } } };
  var h = harness('ai', '', initial);
  h.click('ai-token-show'); h.click('ai-token-copy');
  h.el('ai-local-token').value = 'unapplied-token';
  h.click('ai-clear-credentials');
  assert.equal(h.el('ai-puter-token').value, ''); assert.equal(h.el('ai-key').value, '');
  assert.equal(h.el('ai-local-token').value, ''); assert.equal(h.el('ai-copy-value').value, '');
  assert.equal(h.el('ai-copy-panel').style.display, 'none');
  assert.equal(h.el('ai-puter-token').type, 'password');
  assert.equal(h.el('ai-token-show').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(h.saved.ai_state_v3.credentials, { puter: '', gemini: '' });
  assert.deepEqual(h.saved.ai_state_v3.sessions, initial.ai_state_v3.sessions);
  var reload = harness('ai', '', h.saved);
  assert.equal(reload.el('ai-puter-token').value, ''); assert.equal(reload.el('ai-key').value, '');
  assert.match(reload.el('ai-log').textContent, /Keep Puter/);
  assert.equal(reload.el('ai-question').value, 'Keep draft');
  h.win.close(); reload.win.close();
});

test('both AI deletion controls cancel pending requests and reject late responses', function () {
  ['ai-clear', 'ai-clear-credentials'].forEach(function (id) {
    var h = harness('ai');
    h.el('ai-puter-token').value = 'test-token'; h.el('ai-question').value = 'Question pending'; h.click('ai-send');
    h.click(id);
    assert.equal(h.requests[0].aborted, true);
    var saved = JSON.stringify(h.saved);
    h.requests[0].respond(200, JSON.stringify({ result: { message: { content: 'Late answer' } } }));
    assert.doesNotMatch(h.el('ai-log').textContent, /Late answer/);
    assert.equal(JSON.stringify(h.saved), saved);
    h.win.close();
  });
});

test('AI omits the exact informational paragraphs requested for removal', function () {
  var h = harness('ai');
  assert.doesNotMatch(h.win.document.body.textContent, /Conversations, modèles et brouillons sauvegardés|Attention : identifiants enregistrés|Arrêter interrompt l’attente locale/);
  assert.equal(h.el('ai-clear').textContent, 'Supprimer la conversation');
  assert.equal(h.el('ai-clear-credentials').textContent, 'Supprimer les identifiants');
  h.win.close();
});
