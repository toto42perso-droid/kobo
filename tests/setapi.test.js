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
  w.XMLHttpRequest = function () { throw new Error('Aucune requête réseau autorisée pendant la configuration'); };
  w.eval(source);
  return { dom: dom, win: w, data: function () { return data; }, writes: function () { return writes; }, opened: opened };
}

test('setapi preserves conversations and Gemini, replaces Puter and cleans the URL before saving', function () {
  var old = { provider: 'gemini', remember: false, credentials: { gemini: 'test-gemini', puter: 'old' }, sessions: { puter: { history: [{ role: 'user', content: 'Bonjour' }], draft: 'suite' } }, puterModel: 'custom' };
  var h = setup('#setapi/' + encodeURIComponent('test-token/+='), old);
  assert.equal(h.win.location.href, 'https://example.test/kobo/');
  assert.equal(h.writes(), 1);
  assert.equal(h.data().credentials.puter, 'test-token/+=');
  assert.equal(h.data().credentials.gemini, 'test-gemini');
  assert.equal(h.data().provider, 'puter');
  assert.equal(h.data().remember, true);
  assert.equal(h.data().puterModel, 'cognitivecomputations/dolphin-mistral-24b-venice-edition');
  assert.equal(JSON.stringify(h.data().sessions), JSON.stringify(old.sessions));
  h.win.InkApiSetup.finish();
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

test('real core and AI reload the URL-configured Puter token without a network request', function () {
  var dom = new JSDOM('<section id="app-ai"></section>', { url: 'https://example.test/kobo/#setapi/test-reload-token', runScripts: 'outside-only' });
  var w = dom.window;
  w.eval(fs.readFileSync('js/core.js', 'utf8'));
  w.eval(source);
  assert.equal(w.location.hash, '');
  var stored = w.localStorage.getItem('koboink_os_v1_ai_state_v3');
  assert.equal(JSON.parse(stored).credentials.puter, 'test-reload-token');
  assert.equal(JSON.parse(stored).puterModel, 'cognitivecomputations/dolphin-mistral-24b-venice-edition');
  dom.window.close();
  var reload = new JSDOM('<section id="app-ai"></section>', { url: 'https://example.test/kobo/', runScripts: 'outside-only' });
  var r = reload.window;
  r.localStorage.setItem('koboink_os_v1_ai_state_v3', stored);
  r.eval(fs.readFileSync('js/core.js', 'utf8'));
  r.eval(fs.readFileSync('js/apps/ai.js', 'utf8'));
  r.scrollTo = function () {};
  r.InkOS.openApp('ai');
  assert.equal(r.document.getElementById('ai-puter-token').value, 'test-reload-token');
  assert.equal(r.document.getElementById('ai-puter-model').value, 'cognitivecomputations/dolphin-mistral-24b-venice-edition');
  reload.window.close();
});
