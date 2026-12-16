'use strict';
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var JSDOM = require('jsdom').JSDOM;
var PREFIX = 'koboink_os_v1_';

function environment(records) {
  var dom = new JSDOM(fs.readFileSync('index.html', 'utf8'), { url: 'https://example.test/', runScripts: 'outside-only' });
  var w = dom.window;
  var errors = [];
  w.addEventListener('error', function (e) { errors.push(String(e.error)); e.preventDefault(); });
  Object.keys(records || {}).forEach(function (key) { w.localStorage.setItem(PREFIX + key, records[key]); });
  w.scrollTo = function () {};
  w.XMLHttpRequest = function () { throw new Error('No network request expected'); };
  ['js/core.js', 'js/persistence.js', 'js/desktop.js', 'js/apps/home.js', 'js/apps/settings.js',
    'js/apps/ai.js', 'js/apps/mines.js', 'js/apps/pomodoro.js'].forEach(function (path) { w.eval(fs.readFileSync(path, 'utf8')); });
  w.InkOS.registerApp({ id: 'notes', title: 'Notes', init: function (view) {
    view.innerHTML = '<textarea id="draft-text"></textarea><input id="draft-password" type="password">';
  } });
  w.InkOS.boot();
  return { w: w, os: w.InkOS, persistence: w.InkPersistence,
    el: function (id) { return w.document.getElementById(id); },
    input: function (id, value) { var field = w.document.getElementById(id); field.value = value; field.dispatchEvent(new w.Event('input', { bubbles: true })); },
    close: function () { w.close(); assert.deepEqual(errors, []); } };
}

test('reload restores open tasks, active app and unsent drafts without storing password drafts', function () {
  var h = environment();
  h.os.openApp('notes'); h.input('draft-text', 'Brouillon non envoyé'); h.input('draft-password', 'not-in-drafts');
  h.os.openApp('settings'); h.os.openApp('notes');
  h.w.dispatchEvent(new h.w.Event('pagehide'));
  var records = h.os.getStoredRecords().records;
  assert.doesNotMatch(records.form_drafts, /not-in-drafts/);
  var reboot = environment(records);
  assert.equal(reboot.el('app-notes').className, 'app-view active');
  assert.equal(reboot.el('draft-text').value, 'Brouillon non envoyé');
  assert.deepEqual(Array.from(reboot.os.getOpenedApps()), ['notes', 'settings']);
  reboot.os.closeApp('settings');
  assert.deepEqual(JSON.parse(reboot.os.getItem('session_state')).opened, ['notes']);
  h.close(); reboot.close();
});

test('quota failures stay visible and export recovers pending in-memory data', function () {
  var h = environment();
  var nativeSet = h.w.Storage.prototype.setItem;
  h.w.Storage.prototype.setItem = function (key, value) {
    if (key === PREFIX + 'notes_state') { throw new Error('quota'); }
    return nativeSet.call(this, key, value);
  };
  assert.equal(h.os.saveJson('notes_state', { text: 'Dernière version à récupérer' }), false);
  h.os.saveJson('other_state', { fine: true });
  assert.equal(h.os.getSaveStatus().ok, false);
  assert.equal(h.el('os-save-warning').style.display, 'block');
  var backup = JSON.parse(h.persistence.exportBackup(false));
  assert.match(backup.records.notes_state, /Dernière version/);
  assert.equal(h.w.localStorage.getItem(PREFIX + 'notes_state'), null);
  h.w.Storage.prototype.setItem = nativeSet;
  h.os.saveJson('notes_state', { text: 'Dernière version à récupérer' });
  assert.equal(h.os.getSaveStatus().ok, true);
  assert.equal(h.el('os-save-warning').style.display, 'none');
  h.close();
});

test('backup includes credentials only on explicit export choice and can be imported before reload', function () {
  var h = environment(); h.os.openApp('ai');
  h.input('ai-puter-token', 'sensitive-test-token');
  h.input('ai-question', 'Brouillon IA');
  var redacted = h.persistence.exportBackup(false);
  assert.doesNotMatch(redacted, /sensitive-test-token/);
  var complete = h.persistence.exportBackup(true);
  assert.match(complete, /sensitive-test-token/);
  var restored = environment();
  var count = restored.persistence.importBackup(complete);
  assert.ok(count > 0);
  restored.os.suspendSavingForReload();
  restored.w.dispatchEvent(new restored.w.Event('pagehide'));
  var reboot = environment(restored.os.getStoredRecords().records);
  assert.equal(reboot.el('ai-puter-token').value, 'sensitive-test-token');
  assert.equal(reboot.el('ai-question').value, 'Brouillon IA');
  assert.equal(reboot.el('ai-puter-model').value, 'cognitivecomputations/dolphin-mistral-24b-venice-edition');
  assert.equal(reboot.el('ai-puter-token').type, 'password');
  h.close(); restored.close(); reboot.close();
});

test('invalid backups are fully validated before writing; imported weather HTML is discarded', function () {
  var h = environment(); h.os.saveJson('notes_state', { text: 'Original' });
  var invalid = { format: 'ink-os-backup', version: 1,
    records: { notes_state: '{"text":"Changed"}', bad_key: 'not JSON' } };
  assert.throws(function () { h.persistence.importBackup(JSON.stringify(invalid)); });
  assert.match(h.os.getItem('notes_state'), /Original/);
  invalid.records = { weather_state: '{"city":"Paris","lastReportHtml":"<img src=x onerror=evil()>"}' };
  h.persistence.importBackup(JSON.stringify(invalid));
  assert.equal(JSON.parse(h.os.getItem('weather_state')).lastReportHtml, '');
  h.close();
});

test('Mines grid is restored exactly rather than being regenerated', function () {
  var h = environment(); h.os.openApp('mines');
  h.el('mns-btn-mode').click();
  h.el('mns-board').querySelector('.mines-cell').click();
  var before = h.os.getItem('mines_state');
  assert.equal(JSON.parse(before).flagged[0], true);
  var reboot = environment(h.os.getStoredRecords().records);
  assert.equal(reboot.os.getItem('mines_state'), before);
  assert.match(reboot.el('mns-board').querySelector('.mines-cell').textContent, /⚑/);
  h.close(); reboot.close();
});

test('timer deadline is applied on reload and restored in pause, not reset to 25 minutes', function () {
  var deadline = Date.now() + 42000;
  var h = environment({ pomodoro_state: JSON.stringify({ remainingSec: 90, sessionsDone: 3, modeLabel: 'Focus', deadline: deadline }),
    session_state: JSON.stringify({ opened: ['pomodoro'], active: 'pomodoro' }) });
  var timer = JSON.parse(h.os.getItem('pomodoro_state'));
  assert.ok(timer.remainingSec > 38 && timer.remainingSec <= 42);
  assert.equal(timer.deadline, null);
  assert.equal(timer.sessionsDone, 3);
  assert.match(h.el('pomo-status').textContent, /EN PAUSE/);
  h.close();
});

test('import rolls back previous writes if a later record exceeds quota', function () {
  var h = environment(); h.os.saveJson('notes_state', { text: 'Original' });
  var set = h.w.Storage.prototype.setItem;
  h.w.Storage.prototype.setItem = function (key, value) {
    if (key === PREFIX + 'large_record') { throw new Error('quota'); }
    set.call(this, key, value);
  };
  var backup = { format: 'ink-os-backup', version: 1,
    records: { notes_state: '{"text":"Replaced"}', large_record: '{"large":true}' } };
  assert.throws(function () { h.persistence.importBackup(JSON.stringify(backup)); }, /insuffisant/);
  assert.match(h.os.getItem('notes_state'), /Original/);
  assert.equal(h.os.getItem('large_record'), null);
  h.close();
});
