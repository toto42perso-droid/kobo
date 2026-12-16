'use strict';
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var vm = require('node:vm');
var JSDOM = require('jsdom').JSDOM;
var source = fs.readFileSync('js/setapi.js', 'utf8');

function setup(hash, initial, fail) {
  var dom = new JSDOM('<section id="app-ai"></section>', { url: 'https://example.test/kobo/' + hash, runScripts: 'outside-only' });
  var w = dom.window;
  var data = w.JSON.parse(JSON.stringify(initial || {}));
  var writes = 0;
  var opened = [];
  w.InkOS = {
    loadJson: function () { return data; },
    saveJson: function (key, value) { assert.equal(key, 'ai_state_v3'); writes++; data = value; return !fail; },
    openApp: function (id) { opened.push(id); }
  };
  var requests = [];
  function Xhr() { this.headers = {}; requests.push(this); }
  Xhr.prototype.open = function (method, url) {
    assert.equal(w.location.hash, '', 'Clean URL before any network call');
    this.method = method; this.url = url;
  };
  Xhr.prototype.setRequestHeader = function (name, value) { this.headers[name] = value; };
  Xhr.prototype.send = function (body) { this.body = body; };
  Xhr.prototype.abort = function () { this.aborted = true; };
  Xhr.prototype.respond = function (status, body) { this.status = status; this.responseText = body; this.readyState = 4; this.onreadystatechange(); };
  w.XMLHttpRequest = Xhr;
  w.eval(source);
  return { dom: dom, win: w, data: function () { return data; }, writes: function () { return writes; }, opened: opened, requests: requests };
}

test('setapi preserves conversations and Gemini, replaces Puter and cleans the URL before saving', function () {
  var old = { provider: 'gemini', remember: false, credentials: { gemini: 'test-gemini', puter: 'old' }, sessions: { puter: { history: [{ role: 'user', content: 'Bonjour' }], draft: 'suite' } }, puterModel: 'custom' };
  var h = setup('#setapi/' + encodeURIComponent('test-token/+='), old);
  assert.equal(h.win.location.href, 'https://example.test/kobo/');
  assert.equal(h.writes(), 0);
  h.win.InkApiSetup.finish();
  assert.equal(h.requests.length, 1);
  assert.equal(h.data().credentials.puter, 'old');
  h.requests[0].respond(200, '{"uuid":"test-user"}');
  assert.equal(h.writes(), 1);
  assert.equal(h.data().credentials.puter, 'test-token/+=');
  assert.equal(h.data().credentials.gemini, 'test-gemini');
  assert.equal(h.data().provider, 'puter');
  assert.equal(h.data().remember, true);
  assert.equal(h.data().puterModel, 'cognitivecomputations/dolphin-mistral-24b-venice-edition');
  assert.equal(JSON.stringify(h.data().sessions), JSON.stringify(old.sessions));
  assert.deepEqual(h.opened, ['ai']);
  assert.match(h.win.document.body.textContent, /enregistré/);
  assert.equal(h.win.document.body.textContent.indexOf('test-token'), -1);
  h.win.close();
});

test('setapi validates malformed, empty, oversized and whitespace tokens without changing saved state', function () {
  ['', '%ZZ', '%20', 'abc%0Adef', new Array(16386).join('a')].forEach(function (token) {
    var h = setup('#setapi/' + token, { credentials: { puter: 'existing' }, puterModel: 'keep-on-invalid' });
    assert.equal(h.writes(), 0);
    assert.equal(h.data().credentials.puter, 'existing');
    assert.equal(h.data().puterModel, 'keep-on-invalid');
    assert.equal(h.win.location.hash, '');
    h.win.InkApiSetup.finish();
    assert.match(h.win.document.body.textContent, /non enregistré/);
    h.win.close();
  });
});

test('setapi reports storage failure rather than claiming durable success', function () {
  var h = setup('#setapi/test-only', null, true);
  h.win.InkApiSetup.finish();
  h.requests[0].respond(200, '{"uuid":"test-user"}');
  assert.match(h.win.document.body.textContent, /ÉCHEC/);
  h.win.close();
});

test('ordinary page hashes do not change credentials or open the assistant', function () {
  var h = setup('#other');
  assert.equal(h.writes(), 0);
  assert.equal(h.win.InkApiSetup, undefined);
  h.win.close();
});

test('404 routing handles project root and site paths, cleans before redirect, and stays same-origin', function () {
  var html = fs.readFileSync('404.html', 'utf8');
  var script = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
  require('acorn').parse(script, { ecmaVersion: 5 });
  ['/kobo/', '/kobo/site/', '/'].forEach(function (base) {
    var events = [];
    var w = { location: { pathname: base + 'setapi/test%2Ftoken', protocol: 'https:', host: 'example.test', replace: function (url) { events.push(url); } }, history: { replaceState: function (state, title, url) { events.push(url); } } };
    vm.runInNewContext(script, { window: w });
    assert.deepEqual(events, ['https://example.test' + base, 'https://example.test' + base + '#setapi/test%2Ftoken']);
  });
  assert.equal(/<script[^>]+src=|<link|<img|<iframe/.test(html), false);
  assert.match(html, /name="referrer" content="no-referrer"/);
  assert.match(fs.readFileSync('.github/workflows/deploy.yml', 'utf8'), /cp index.html 404.html/);
});

function fullApp(url, stored) {
  var html = fs.readFileSync('index.html', 'utf8');
  var dom = new JSDOM(html, { url: url, runScripts: 'outside-only' });
  var w = dom.window;
  w.scrollTo = function () {};
  if (stored) { w.localStorage.setItem('koboink_os_v1_ai_state_v3', stored); }
  var requests = [];
  function Xhr() { this.headers = {}; requests.push(this); }
  Xhr.prototype.open = function (method, target) { this.method = method; this.url = target; };
  Xhr.prototype.setRequestHeader = function (name, value) { this.headers[name] = value; };
  Xhr.prototype.send = function (body) { this.body = body; };
  Xhr.prototype.abort = function () { this.aborted = true; };
  Xhr.prototype.respond = function (status, body) { this.status = status; this.responseText = body; this.readyState = 4; this.onreadystatechange(); };
  w.XMLHttpRequest = Xhr;
  ['js/core.js', 'js/setapi.js', 'js/apps/ai.js'].forEach(function (path) { w.eval(fs.readFileSync(path, 'utf8')); });
  if (w.InkApiSetup) { w.InkApiSetup.finish(); }
  return { dom: dom, win: w, requests: requests };
}

test('verified setapi token survives reload and produces exactly the same AI request as manual entry', function () {
  var candidate = 'test-exact-token/+=%';
  var app = fullApp('https://example.test/kobo/#setapi/' + encodeURIComponent(candidate));
  assert.equal(app.win.location.hash, '');
  assert.equal(JSON.parse(app.win.localStorage.getItem('koboink_os_v1_ai_state_v3')).credentials.puter, '');
  var verify = app.requests[0];
  assert.equal(verify.method, 'GET');
  assert.equal(verify.url, 'https://api.puter.com/whoami');
  assert.equal(verify.headers.Authorization, 'Bearer ' + candidate);
  assert.equal(verify.body, null);
  verify.respond(200, '{"uuid":"test-user"}');
  assert.equal(app.win.document.getElementById('ai-puter-token').value, candidate);
  assert.equal(app.win.document.getElementById('ai-puter-model').value, 'cognitivecomputations/dolphin-mistral-24b-venice-edition');
  var stored = app.win.localStorage.getItem('koboink_os_v1_ai_state_v3');
  app.win.document.getElementById('ai-question').value = 'Bonjour';
  app.win.document.getElementById('ai-send').click();
  var importedRequest = app.requests[1];
  assert.equal(JSON.parse(importedRequest.body).auth_token, candidate);
  var reload = fullApp('https://example.test/kobo/', stored);
  reload.win.InkOS.openApp('ai');
  assert.equal(reload.win.document.getElementById('ai-puter-token').value, candidate);
  // Independent manual entry, without loading setapi or saved credentials.
  var manual = fullApp('https://example.test/kobo/');
  manual.win.InkOS.openApp('ai');
  manual.win.document.getElementById('ai-puter-token').value = candidate;
  manual.win.document.getElementById('ai-question').value = 'Bonjour';
  manual.win.document.getElementById('ai-send').click();
  assert.equal(importedRequest.url, manual.requests[0].url);
  assert.equal(importedRequest.method, manual.requests[0].method);
  assert.equal(JSON.stringify(importedRequest.headers), JSON.stringify(manual.requests[0].headers));
  assert.equal(importedRequest.withCredentials, manual.requests[0].withCredentials);
  assert.equal(importedRequest.body, manual.requests[0].body);
  [app, reload, manual].forEach(function (h) { h.win.close(); });
});

test('setapi never replaces existing credentials or histories on a revoked, expired or invalid token', function () {
  [
    { code: 'reauth_required', reason: 'session_revoked', reauth_token: 'private-response' },
    { error: { code: 'reauth_required', reason: 'session_expired' } },
    { code: 'token_auth_failed', message: 'private-response' },
    { code: 'token_missing' }
  ].forEach(function (error) {
    var initial = { provider: 'gemini', puterModel: 'keep-model', remember: false, credentials: { puter: 'working-test-token', gemini: 'keep-gemini' }, sessions: { puter: { history: [{ role: 'user', content: 'Keep history' }], draft: 'Keep draft' } } };
    var h = setup('#setapi/revoked-test-token', initial);
    h.win.InkApiSetup.finish();
    assert.equal(h.writes(), 0);
    h.requests[0].respond(401, JSON.stringify(error));
    assert.equal(h.writes(), 0);
    assert.equal(JSON.stringify(h.data()), JSON.stringify(initial));
    assert.match(h.win.document.body.textContent, /identifiant existant.*conservés/);
    assert.doesNotMatch(h.win.document.body.textContent, /revoked-test-token|private-response/);
    if (error.reason === 'session_revoked') { assert.match(h.win.document.body.textContent, /session_revoked/); }
    assert.equal(h.requests.length, 1);
    h.win.close();
  });
});

test('setapi network, timeout and unexpected success responses preserve the original token with no retry', function () {
  ['network', 'timeout', '{}', '<html>private-error</html>', '{"error":"private-error"}'].forEach(function (mode) {
    var h = setup('#setapi/new-test-token', { credentials: { puter: 'working-test-token' } });
    h.win.InkApiSetup.finish();
    if (mode === 'network') { h.requests[0].onerror(); }
    else if (mode === 'timeout') { h.requests[0].ontimeout(); }
    else { h.requests[0].respond(200, mode); }
    assert.equal(h.writes(), 0);
    assert.equal(h.data().credentials.puter, 'working-test-token');
    assert.match(h.win.document.body.textContent, /non enregistré/);
    assert.doesNotMatch(h.win.document.body.textContent, /new-test-token|private-error/);
    h.requests[0].respond(200, '{"uuid":"late-user"}');
    assert.equal(h.writes(), 0);
    assert.equal(h.requests.length, 1);
    h.win.close();
  });
});

test('manual credential edits cancel setapi verification so a delayed response cannot undo the edit', function () {
  var h = setup('#setapi/url-test-token', { remember: false });
  var field = h.win.document.createElement('input');
  field.id = 'ai-puter-token';
  h.win.document.body.appendChild(field);
  h.win.InkApiSetup.finish();
  field.value = 'manual-test-token';
  field.dispatchEvent(new h.win.Event('input', { bubbles: true }));
  assert.equal(h.requests[0].aborted, true);
  h.requests[0].respond(200, '{"uuid":"late-user"}');
  assert.equal(h.writes(), 0);
  assert.equal(field.value, 'manual-test-token');
  assert.match(h.win.document.body.textContent, /annulée/);
  h.win.close();
});

test('setapi refuses to overwrite settings changed programmatically and preserves new drafts while verifying', function () {
  var h = setup('#setapi/url-test-token', { credentials: { puter: 'old-test-token' }, sessions: {} });
  h.win.InkApiSetup.finish();
  h.data().credentials.puter = 'manual-test-token';
  h.requests[0].respond(200, '{"uuid":"test-user"}');
  assert.equal(h.writes(), 0);
  assert.equal(h.data().credentials.puter, 'manual-test-token');
  assert.match(h.win.document.body.textContent, /réglages IA ont changé/);
  h.win.close();
  h = setup('#setapi/url-test-token', { credentials: { puter: 'old-test-token' }, sessions: {} });
  h.win.InkApiSetup.finish();
  h.data().sessions.puter = { draft: 'Typed while checking', history: [] };
  h.requests[0].respond(200, '{"uuid":"test-user"}');
  assert.equal(h.data().credentials.puter, 'url-test-token');
  assert.equal(h.data().sessions.puter.draft, 'Typed while checking');
  h.win.close();
});

test('leaving the page cancels a pending setapi import and ignores any late success', function () {
  var h = setup('#setapi/url-test-token', { credentials: { puter: 'old-test-token' } });
  h.win.InkApiSetup.finish();
  h.win.dispatchEvent(new h.win.Event('pagehide'));
  assert.equal(h.requests[0].aborted, true);
  h.requests[0].respond(200, '{"uuid":"late-user"}');
  assert.equal(h.writes(), 0);
  assert.equal(h.data().credentials.puter, 'old-test-token');
  h.win.close();
});
