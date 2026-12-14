'use strict';
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var JSDOM = require('jsdom').JSDOM;

function harness(app, path) {
  var dom = new JSDOM('<div id="app"></div>', {
    url: 'https://example.test/' + (path || ''), runScripts: 'outside-only'
  });
  var win = dom.window;
  var apps = {};
  var requests = [];
  var saved = {};
  win.InkOS = {
    registerApp: function (definition) { apps[definition.id] = definition; },
    escapeHtml: function (value) {
      var div = win.document.createElement('div');
      div.textContent = String(value || '');
      return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },
    loadJson: function (key, fallback) { return saved[key] || fallback; },
    saveJson: function (key, value) { saved[key] = value; },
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

test('Google AI link encodes questions; Gemini uses official API without persisting key', function () {
  var h = harness('ai');
  h.el('ai-question').value = 'Bonjour & météo ?';
  h.el('ai-question').dispatchEvent(new h.win.Event('input'));
  assert.match(h.el('ai-google').href, /udm=50/);
  assert.equal(new URL(h.el('ai-google').href).searchParams.get('q'), 'Bonjour & météo ?');
  h.click('ai-send');
  assert.equal(h.requests.length, 0);
  h.el('ai-key').value = 'test-only';
  h.click('ai-send');
  assert.equal(h.requests[0].headers['x-goog-api-key'], 'test-only');
  assert.match(h.requests[0].url, /^https:\/\/generativelanguage.googleapis.com/);
  assert.equal(JSON.parse(h.requests[0].body).contents[0].role, 'user');
  h.requests[0].respond(200, JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Réponse <script>test</script>' }] } }] }));
  assert.match(h.el('ai-log').textContent, /Réponse/);
  assert.equal(h.el('ai-log').querySelectorAll('script').length, 0);
  assert.deepEqual(h.saved, {});
  h.click('ai-clear');
  assert.equal(h.el('ai-key').value, '');
  assert.equal(h.el('ai-log').textContent, '');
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
    assert.equal(win.InkOS.getRegisteredApps().length, 18);
    assert.match(dom.window.document.body.textContent, /Frandroid/);
    assert.doesNotMatch(dom.window.document.body.textContent, /kobo/i);
    win.close();
  });
});
