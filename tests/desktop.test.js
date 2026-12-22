'use strict';
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var JSDOM = require('jsdom').JSDOM;
var PREFIX = 'koboink_os_v1_';

function shell(saved) {
  var dom = new JSDOM(fs.readFileSync('index.html', 'utf8'), {
    url: 'https://example.test/', runScripts: 'outside-only'
  });
  var win = dom.window;
  var errors = [];
  win.addEventListener('error', function (event) { errors.push(String(event.error || event.message)); event.preventDefault(); });
  var closeWindow = win.close.bind(win);
  win.close = function () { closeWindow(); assert.deepEqual(errors, [], 'Uncaught browser errors'); };
  win.scrollTo = function () {};
  var now = 10000;
  var RealDate = win.Date;
  // Each helper click is a distinct physical action, beyond the touch/click debounce.
  win.Date = function () { return new RealDate(now); };
  Object.keys(saved || {}).forEach(function (key) { win.localStorage.setItem(PREFIX + key, JSON.stringify(saved[key])); });
  ['js/core.js', 'js/persistence.js', 'js/desktop.js', 'js/apps/home.js', 'js/apps/settings.js'].forEach(function (path) {
    win.eval(fs.readFileSync(path, 'utf8'));
  });
  ['notes', 'browser', 'reader', 'rss', 'chess'].forEach(function (id) {
    win.document.getElementById('app-' + id).setAttribute('data-inits', '0');
    win.InkOS.registerApp({ id: id, title: id === 'rss' ? 'Actualités Frandroid' : id, shortTitle: id,
      init: function (element) {
        element.setAttribute('data-inits', Number(element.getAttribute('data-inits')) + 1);
        element.innerHTML = '<textarea id="draft-' + id + '"></textarea>';
      }
    });
  });
  win.InkOS.boot();
  return { win: win, os: win.InkOS, desktop: win.InkDesktop, dom: dom,
    el: function (id) { return win.document.getElementById(id); },
    click: function (selector) {
      now += 1000;
      var target = win.document.querySelector(selector);
      assert.ok(target, 'Missing control: ' + selector);
      target.click();
    },
    change: function (selector, value) {
      var target = win.document.querySelector(selector);
      if (target.type === 'checkbox') { target.checked = value; } else { target.value = value; }
      target.dispatchEvent(new win.Event('change', { bubbles: true }));
    }
  };
}

function ids(h) { return Array.prototype.slice.call(h.os.getOpenedApps()); }

test('desktop begins with five folders and no phantom tasks; opens, switches and closes applications', function () {
  var h = shell({ os_state: { activeApp: 'notes', fontSize: 'l', nightMode: false } });
  assert.deepEqual(ids(h), []);
  assert.equal(h.el('btn-show-desktop'), null);
  assert.equal(h.el('btn-desktop').textContent, 'Bureau');
  assert.equal(h.el('os-tasks').textContent.indexOf('Bureau'), -1);
  assert.equal(h.el('home-content').querySelectorAll('.favorites-grid').length, 0);
  assert.equal(h.el('app-home').className, 'app-view active');
  assert.equal(h.el('home-content').querySelectorAll('[data-folder]').length, 5);
  assert.equal(h.el('os-tasks').querySelectorAll('button').length, 0);
  h.os.openApp('notes'); h.el('draft-notes').value = 'Un brouillon important';
  h.os.openApp('browser'); h.os.openApp('notes');
  assert.deepEqual(ids(h), ['notes', 'browser']);
  assert.equal(h.el('os-tasks').querySelectorAll('[data-task-open]').length, 2);
  assert.equal(h.el('os-tasks').querySelector('[aria-current="page"]').textContent, 'notes');
  h.click('#btn-desktop');
  assert.deepEqual(ids(h), ['notes', 'browser']);
  h.click('[data-task-open="notes"]');
  h.click('[data-task-close="notes"]');
  assert.deepEqual(ids(h), ['browser']);
  assert.equal(h.el('app-browser').className, 'app-view active');
  h.os.openApp('notes');
  assert.equal(h.el('draft-notes').value, 'Un brouillon important');
  assert.equal(h.el('app-notes').getAttribute('data-inits'), '1');
  h.os.closeApp('browser'); h.os.closeApp('notes');
  assert.deepEqual(ids(h), []);
  assert.equal(h.el('app-home').className, 'app-view active');
  h.win.close();
});

test('Bureau replaces Start, returns to root folders and preserves open tasks', function () {
  var h = shell();
  assert.equal(h.el('btn-start'), null);
  assert.equal(h.el('os-start-menu'), null);
  assert.equal(h.win.document.querySelector('.topbar'), null);
  h.click('[data-folder="games"]');
  h.os.openApp('chess');
  h.click('#btn-desktop');
  assert.equal(h.os.getCurrentAppId(), 'home');
  assert.equal(h.el('home-content').querySelectorAll('[data-folder]').length, 5);
  assert.deepEqual(ids(h), ['chess']);
  h.win.close();
});

test('folder editor creates, renames and moves applications without favorites or data loss', function () {
  var h = shell();
  h.win.localStorage.setItem(PREFIX + 'notes_state', 'keep-me');
  h.os.openApp('settings'); h.click('#set-organize-desktop');
  h.el('folder-new-name').value = 'Mes documents';
  h.click('[data-home-action="create-folder"]');
  var config = h.desktop.getState();
  var folder = config.folders[config.folders.length - 1];
  assert.equal(folder.name, 'Mes documents');
  h.change('[data-move-app="notes"]', folder.id);
  assert.equal(h.desktop.getState().assignments.notes, folder.id);
  assert.equal(h.el('home-editor').querySelectorAll('[data-pin-app]').length, 0);
  h.change('#folder-edit-id', folder.id);
  h.el('folder-rename').value = 'Travail';
  h.click('[data-home-action="rename-folder"]');
  assert.equal(h.desktop.getState().folders.slice(-1)[0].name, 'Travail');
  h.click('#btn-desktop');
  h.click('[data-folder="' + folder.id + '"]');
  assert.equal(h.el('home-content').querySelectorAll('[data-launch]').length, 1);
  assert.equal(h.el('home-content').querySelector('[data-launch]').getAttribute('data-launch'), 'notes');
  h.desktop.deleteFolder(folder.id);
  assert.equal(h.desktop.getState().assignments.notes, 'reading');
  assert.equal(h.win.localStorage.getItem(PREFIX + 'notes_state'), 'keep-me');
  assert.equal(h.el('home-content').querySelectorAll('[data-folder]').length, 5);
  assert.equal(h.el('home-content').querySelectorAll('.favorites-grid').length, 0);
  assert.doesNotMatch(h.el('app-home').textContent, /favori/i);
  h.win.close();
});

test('personalization persists and survives reboot while tasks start a new session', function () {
  var h = shell();
  h.os.openApp('settings');
  h.el('set-desktop-name').value = 'Mon coin lecture';
  h.el('set-layout').value = 'list'; h.el('set-density').value = 'compact';
  h.el('set-typeface').value = 'serif'; h.el('set-descriptions').checked = false;
  h.click('#set-save-desktop');
  assert.match(h.win.document.body.className, /desktop-list/);
  assert.match(h.win.document.body.className, /density-compact/);
  assert.match(h.win.document.body.className, /type-serif/);
  assert.match(h.win.document.body.className, /hide-descriptions/);
  h.os.setNightMode(true); h.os.setFontSize('xl');
  var saved = { desktop_state: h.desktop.getState(), os_state: h.os.getOsState() };
  var reboot = shell(saved);
  assert.equal(reboot.el('desktop-title').textContent, 'Mon coin lecture');
  assert.match(reboot.win.document.body.className, /font-xl night-mode/);
  assert.match(reboot.win.document.body.className, /desktop-list/);
  assert.deepEqual(ids(reboot), []);
  reboot.os.openApp('settings');
  var before = JSON.stringify(reboot.desktop.getState().folders);
  reboot.click('#set-reset-look');
  assert.equal(reboot.desktop.getState().options.layout, 'tiles');
  assert.equal(JSON.stringify(reboot.desktop.getState().folders), before);
  assert.equal(reboot.os.getOsState().nightMode, false);
  h.win.close(); reboot.win.close();
});

test('corrupt or hostile desktop preferences are normalized; folder names render as text', function () {
  var h = shell({ desktop_state: { folders: [null, { id: '../bad', name: 'bad' }],
    pinned: ['home', 'unknown', 'notes', 'notes'], options: { layout: 'grid', density: 'invalid', name: '<img src=x>' } } });
  assert.equal(h.desktop.getState().folders.length, 5);
  assert.equal(typeof h.desktop.getState().pinned, 'undefined');
  assert.equal(h.desktop.getState().options.layout, 'tiles');
  assert.equal(h.el('desktop-title').querySelectorAll('img').length, 0);
  h.desktop.createFolder('<script>bad()</script>');
  assert.equal(h.el('home-content').querySelectorAll('script').length, 0);
  var config = h.desktop.getState();
  while (config.folders.length > 1) { h.desktop.deleteFolder(config.folders[0].id); config = h.desktop.getState(); }
  assert.equal(h.desktop.deleteFolder(config.folders[0].id), false);
  h.win.close();
});

test('personalization works in memory when localStorage refuses writes', function () {
  var h = shell();
  h.win.Storage.prototype.setItem = function () { throw new Error('quota exceeded'); };
  h.os.openApp('settings');
  h.el('set-desktop-name').value = 'Temporaire';
  h.click('#set-save-desktop');
  assert.equal(h.desktop.getState().options.name, 'Temporaire');
  assert.match(h.el('set-desktop-status').textContent, /stockage est indisponible/);
  h.win.close();
});

test('closing calls the cleanup hook, but switching and showing desktop keep the app open', function () {
  var h = shell();
  var closed = 0;
  var view = h.win.document.createElement('section');
  view.id = 'app-probe';
  h.el('os-viewport').appendChild(view);
  h.os.registerApp({ id: 'probe', title: 'Probe', onClose: function () { closed++; } });
  h.os.openApp('probe'); h.os.openApp('notes'); h.os.openApp('home');
  assert.equal(closed, 0);
  h.os.closeApp('probe');
  assert.equal(closed, 1);
  h.os.closeApp('probe');
  assert.equal(closed, 1);
  h.win.close();
});


test('both entrypoints expose Bureau without the top bar or Start menu', function () {
  ['index.html', 'site/index.html'].forEach(function (path) {
    var dom = new JSDOM(fs.readFileSync(path, 'utf8'));
    assert.equal(dom.window.document.querySelector('.topbar'), null);
    assert.equal(dom.window.document.getElementById('os-start-menu'), null);
    assert.equal(dom.window.document.getElementById('btn-desktop').textContent, 'Bureau');
    dom.window.close();
  });
});

test('task close controls keep their accessible names but never show a tooltip after rerendering', function () {
  var h = shell();
  ['notes', 'browser', 'reader'].forEach(function (id) {
    h.os.openApp(id);
    var close = h.win.document.querySelector('[data-task-close="' + id + '"]');
    assert.equal(close.getAttribute('aria-label'), 'Fermer ' + id);
    assert.equal(close.hasAttribute('title'), false);
    assert.equal(h.win.document.querySelectorAll('[title]').length, 0);
  });
  h.os.closeApp('notes'); h.os.openApp('notes');
  assert.equal(h.win.document.querySelectorAll('[title]').length, 0);
  h.win.close();
});

test('desktop omits the eyebrow, folder heading and customization shortcuts but settings keep organization accessible', function () {
  var h = shell();
  assert.doesNotMatch(h.el('app-home').textContent, /INK OS \/ ESPACE PERSONNEL|Mes dossiers|Organiser les dossiers|Personnaliser/);
  assert.equal(h.el('home-organize'), null);
  assert.equal(h.el('home-content').querySelectorAll('[data-folder]').length, 5);
  var style = h.win.document.createElement('style'); style.textContent = fs.readFileSync('css/eink.css', 'utf8'); h.win.document.head.appendChild(style);
  [false, true].forEach(function (night) {
    h.os.setNightMode(night);
    var computed = h.win.getComputedStyle(h.el('btn-desktop'));
    assert.equal(computed.backgroundColor, 'rgb(0, 0, 0)'); assert.equal(computed.color, 'rgb(255, 255, 255)');
  });
  h.os.openApp('settings'); h.click('#set-organize-desktop');
  assert.equal(h.el('home-editor').style.display, 'block');
  assert.ok(h.el('folder-new-name'));
  h.click('#btn-desktop'); assert.equal(h.el('home-editor').style.display, 'none');
  h.win.close();
});
