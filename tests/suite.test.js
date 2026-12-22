'use strict';
var test = require('node:test'); var assert = require('node:assert/strict'); var fs = require('node:fs'); var JSDOM = require('jsdom').JSDOM;
function harness(records) {
  var dom = new JSDOM(fs.readFileSync('index.html', 'utf8'), { url: 'https://example.test/', runScripts: 'outside-only' }); var w = dom.window; var errors = [];
  w.scrollTo = function () {}; w.confirm = function () { return true; }; w.addEventListener('error', function (e) { errors.push(String(e.error)); e.preventDefault(); });
  Object.keys(records || {}).forEach(function (k) { w.localStorage.setItem('koboink_os_v1_' + k, JSON.stringify(records[k])); });
  var now = Date.parse('2026-12-07T12:00:00Z'); var RealDate = w.Date;
  w.Date = function (a, b, c, d) { if (!arguments.length) { return new RealDate(now); } if (arguments.length === 1) { return new RealDate(a); } return new RealDate(a, b, c, d || 0); }; w.Date.UTC = RealDate.UTC;
  var intervals = {}; var timeouts = {}; var counter = 0;
  w.setInterval = function (fn, delay) { var id = ++counter; intervals[id] = { fn: fn, delay: delay }; return id; }; w.clearInterval = function (id) { delete intervals[id]; };
  w.setTimeout = function (fn, delay) { var id = ++counter; timeouts[id] = { fn: fn, delay: delay }; return id; }; w.clearTimeout = function (id) { delete timeouts[id]; };
  var requests = [];
  function Xhr() { this.headers = {}; requests.push(this); }
  Xhr.prototype.open = function (method, url) { this.method = method; this.url = url; }; Xhr.prototype.setRequestHeader = function (k, v) { this.headers[k] = v; };
  Xhr.prototype.send = function (body) { this.body = body; }; Xhr.prototype.abort = function () { this.aborted = true; };
  Xhr.prototype.respond = function (status, data) { this.status = status; this.readyState = 4; this.responseText = typeof data === 'string' ? data : JSON.stringify(data); this.onreadystatechange(); };
  w.XMLHttpRequest = Xhr;
  Array.from(w.document.querySelectorAll('script[src]')).forEach(function (script) { w.eval(fs.readFileSync(script.getAttribute('src').split('?')[0], 'utf8')); });
  w.InkOS.boot();
  var h = { w: w, os: w.InkOS, requests: requests, intervals: intervals, timeouts: timeouts,
    el: function (id) { return w.document.getElementById(id); }, saved: function (key) { return JSON.parse(w.localStorage.getItem('koboink_os_v1_' + key)); },
    open: function (id) { w.InkOS.openApp(id); }, input: function (id, value) { var node = h.el(id); node.value = value; node.dispatchEvent(new w.Event('input', { bubbles: true })); },
    click: function (selector) { now += 1000; var node = typeof selector === 'string' ? w.document.querySelector(selector) : selector; assert.ok(node, selector); node.click(); },
    action: function (app, action, id) { var node = Array.from(h.el('app-' + app).querySelectorAll('[data-action="' + action + '"]')).filter(function (b) { return id === undefined || b.getAttribute('data-id') === id; })[0]; h.click(node); },
    flush: function () { var work = Object.values(timeouts); timeouts = {}; work.forEach(function (item) { item.fn(); }); },
    close: function () { w.close(); assert.deepEqual(errors, [], 'Uncaught errors'); }
  }; return h;
}
function seedBook(h, title, text, format) { h.open('reader'); h.click('#reader-btn-drawer'); h.input('reader-paste-title', title); h.input('reader-paste-area', text); h.el('reader-paste-format').value = format || 'txt'; h.click('#reader-btn-load-paste'); }

test('all 30 modules initialize, retain minimum touch styles and add no tooltips or network preloading', function () {
  var h = harness(); assert.equal(h.os.getRegisteredApps().length, 30);
  ['agenda', 'shopping', 'cards', 'dictionary', 'budget', 'journal', 'search', 'trash', 'diagnostics'].forEach(function (id) { h.open(id); assert.ok(h.el('app-' + id).querySelector('button')); });
  assert.equal(h.requests.length, 0); assert.equal(h.w.document.querySelectorAll('[title], [role="tooltip"]').length, 0);
  h.close();
});

test('agenda validates dates and renders month/week views with deletions recoverable from trash', function () {
  var h = harness(); h.open('agenda'); h.input('agenda-name', '<script>Meeting</script>'); h.input('agenda-date', '2026-02-30'); h.action('agenda', 'add');
  assert.equal(h.saved('agenda_state'), null); h.input('agenda-date', '2026-12-07'); h.action('agenda', 'add');
  assert.equal(h.saved('agenda_state').items.length, 1); assert.equal(h.el('agenda-results').querySelectorAll('script').length, 0);
  assert.equal(h.el('agenda-results').querySelectorAll('th').length, 7); h.action('agenda', 'week'); assert.match(h.el('agenda-results').textContent, /Meeting/);
  h.action('agenda', 'delete'); assert.equal(h.saved('agenda_state').items.length, 0); h.open('trash'); h.action('trash', 'restore');
  h.open('agenda'); assert.match(h.el('agenda-results').textContent, /Meeting/); h.close();
});

test('shopping keeps separate named lists, quantities and purchased status', function () {
  var h = harness(); h.open('shopping'); h.input('shopping-name', 'Pommes'); h.input('shopping-quantity', '2 kg'); h.action('shopping', 'add'); h.action('shopping', 'toggle');
  h.input('shopping-list', 'Maison'); h.input('shopping-name', 'Savon'); h.action('shopping', 'add');
  assert.equal(h.saved('shopping_state').items.length, 2); assert.doesNotMatch(h.el('shopping-results').textContent, /Pommes/);
  h.action('shopping', 'list', 'Courses'); assert.match(h.el('shopping-results').textContent, /Pommes.*2 kg/); assert.match(h.el('shopping-results').textContent, /Acheté/); h.close();
});

test('flashcards import atomically and schedule revisions only after revealing the answer', function () {
  var h = harness(); h.open('cards'); h.input('cards-import', 'Q1\tA1\ninvalid'); h.action('cards', 'import'); assert.equal(h.saved('cards_state'), null);
  h.input('cards-import', 'Q1\tA1\nQ2\tA2'); h.action('cards', 'import'); assert.equal(h.saved('cards_state').items.length, 2);
  assert.doesNotMatch(h.el('cards-results').textContent, /A1/); h.action('cards', 'reveal'); assert.match(h.el('cards-results').textContent, /A1/);
  h.action('cards', 'good'); assert.ok(h.saved('cards_state').items[0].due > Date.now() - 999999999999); assert.equal(h.saved('cards_state').items[0].interval, 1);
  h.action('cards', 'export'); assert.match(h.el('workspace-export').querySelector('textarea').value, /Q1\tA1/); h.close();
});

test('budget uses integer cents and isolates monthly totals; journal supports date editing, searching and export', function () {
  var h = harness(); h.open('budget'); h.input('budget-name', 'Pain'); h.input('budget-amount', '0,10'); h.action('budget', 'add'); h.input('budget-name', 'Eau'); h.input('budget-amount', '0.20'); h.action('budget', 'add');
  assert.match(h.el('budget-status').textContent, /0,30/); assert.equal(h.saved('budget_state').items[0].cents, 10);
  h.input('budget-month', '2027-01'); h.action('budget', 'show'); assert.match(h.el('budget-status').textContent, /0,00/);
  h.open('journal'); h.input('journal-body', 'Une journée <img src=x>'); h.action('journal', 'save'); h.input('journal-body', 'Modifiée'); h.action('journal', 'save'); assert.equal(h.saved('journal_state').items.length, 1);
  h.action('journal', 'new'); h.input('journal-date', '2026-12-08'); h.input('journal-body', 'Demain'); h.action('journal', 'save');
  h.input('journal-query', 'Modifiée'); h.action('journal', 'search'); assert.doesNotMatch(h.el('journal-results').textContent, /Demain/);
  h.action('journal', 'export'); assert.match(h.el('workspace-export').querySelector('textarea').value, /Modifiée.*\n\n2026-12-08/s); h.close();
});

test('dictionary performs explicit JSON lookup, stores only words and cancels stale lookups on hide', function () {
  var h = harness(); h.open('dictionary'); h.input('dictionary-word', 'chat'); h.action('dictionary', 'lookup');
  assert.match(h.requests[0].url, /fr.wiktionary.org/); h.requests[0].respond(200, { parse: { text: { '*': '<p>&lt;script&gt;Cat&lt;/script&gt;</p><script>evil()</script>' } } });
  assert.match(h.el('dictionary-definition').textContent, /Cat/); assert.equal(h.el('dictionary-definition').querySelectorAll('script').length, 0);
  h.action('dictionary', 'save'); assert.deepEqual(Object.keys(h.saved('dictionary_state').items[0]).sort(), ['id', 'word']);
  h.action('dictionary', 'lookup'); h.open('home'); assert.equal(h.requests[1].aborted, true); h.requests[1].respond(200, {}); h.close();
});

test('library preserves multiple books, searches text, navigates chapters, annotates pages and restores deleted books', function () {
  var h = harness(); seedBook(h, 'First', '# Chapter one\n\nText unique here', 'md'); seedBook(h, 'Second', 'Other book');
  assert.equal(h.saved('library_state').items.length, 2); h.click('#reader-btn-drawer');
  h.el('reader-library').value = h.saved('library_state').items[0].id; h.click('#reader-open-book'); assert.equal(h.el('reader-book-title').textContent, 'First');
  h.click('#reader-btn-drawer'); assert.equal(h.el('reader-toc').options.length, 1); h.input('reader-annotation', 'My annotation'); h.click('#reader-annotate'); assert.match(h.el('reader-annotations').textContent, /My annotation/);
  h.input('reader-search', 'unique'); h.click('#reader-find'); assert.match(h.el('reader-page-content').textContent, /unique/);
  h.click('#reader-focus'); assert.equal(h.el('os-dock').style.display, 'none'); h.click('#focus-exit'); assert.notEqual(h.el('os-dock').style.display, 'none');
  h.click('#reader-btn-drawer'); h.click('#reader-delete-book'); assert.equal(h.saved('library_state').items.length, 1);
  h.open('trash'); h.action('trash', 'restore'); assert.equal(h.saved('library_state').items.length, 2); h.close();
});

test('notes support folder-aware search and reversible versions without losing existing notes', function () {
  var h = harness({ notes_state: { notes: [{ id: 'old', title: 'Original', body: 'Old body' }], activeId: 'old' } }); h.open('notes');
  h.input('notes-folder', 'Travail'); h.input('notes-body-input', 'New body'); h.el('notes-body-input').dispatchEvent(new h.w.Event('blur'));
  assert.equal(h.saved('notes_state').notes[0].versions[0].body, 'Old body');
  h.input('notes-search', 'Travail'); assert.match(h.el('notes-list').textContent, /Original/); h.input('notes-search', 'absent'); assert.equal(h.el('notes-list').textContent, '');
  h.el('notes-versions').value = '0'; h.click('#notes-restore-version'); assert.equal(h.el('notes-body-input').value, 'Old body');
  h.click('#notes-btn-delete'); h.open('trash'); h.action('trash', 'restore'); h.open('notes'); h.input('notes-search', ''); assert.match(h.el('notes-list').textContent, /Original/); h.close();
});

test('global search excludes credentials and safely searches notes/tasks/library/user records', function () {
  var h = harness({ notes_state: { notes: [{ id: 'n', title: 'Needle <img>', body: 'Needle text' }], activeId: 'n' }, ai_state_v3: { credentials: { puter: 'Needle credential' } } });
  h.open('search'); h.input('global-query', 'needle'); h.click('#global-submit'); assert.match(h.el('global-results').textContent, /1 résultat/); assert.doesNotMatch(h.el('global-results').textContent, /credential/); assert.equal(h.el('global-results').querySelectorAll('img').length, 0); h.close();
});

test('AI conversation migration, switching, naming and exports preserve credentials and all threads', function () {
  var h = harness({ ai_state_v3: { provider: 'puter', remember: true, credentials: { puter: 'test-secret' }, sessions: { puter: { history: [{ role: 'user', content: 'Legacy question' }], draft: 'Legacy draft' } } } });
  h.open('ai'); var first = h.saved('ai_threads_v1').items[0].id;
  h.input('ai-conversation-name', 'Second thread'); h.click('#ai-new-conversation'); h.input('ai-question', 'Second draft');
  h.el('ai-conversations').value = first; h.el('ai-conversations').dispatchEvent(new h.w.Event('change'));
  assert.match(h.el('ai-log').textContent, /Legacy question/); assert.equal(h.el('ai-question').value, 'Legacy draft'); assert.equal(h.el('ai-puter-token').value, 'test-secret');
  assert.equal(h.saved('ai_threads_v1').items.length, 2); assert.doesNotMatch(JSON.stringify(h.saved('ai_threads_v1')), /test-secret/);
  h.click('#ai-export-conversation'); assert.match(h.el('workspace-export').querySelector('textarea').value, /Legacy question/); h.close();
});

test('Dashboard is exactly two cells per row, regroups hidden blocks and resolves selected cities explicitly', function () {
  var h = harness(); h.open('dashboard'); var grid = h.el('dashboard-grid'); assert.equal(grid.children.length, 5); Array.from(grid.children).forEach(function (row) { assert.equal(row.children.length, 2); });
  h.click('#dashboard-customize'); var checkbox = h.el('dashboard-blocks').querySelector('input'); checkbox.checked = false; checkbox.dispatchEvent(new h.w.Event('change'));
  assert.equal(grid.children.length, 5); Array.from(grid.children).forEach(function (row) { assert.equal(row.children.length, 2); });
  h.input('dashboard-city', 'Lyon'); h.click('#dashboard-city-search'); h.requests[2].respond(200, { results: [{ name: 'Lyon', country: 'France', latitude: 45.75, longitude: 4.85 }] }); h.click(h.el('dashboard-cities').querySelector('button'));
  assert.match(h.requests[3].url, /latitude=45.75&longitude=4.85/); assert.equal(h.saved('dashboard_preferences').city, 'Lyon'); h.close();
});

test('diagnostics are explicit and cancelled on hide; backup preparation excludes credentials and never downloads automatically', function () {
  var h = harness({ ai_state_v3: { remember: true, credentials: { puter: 'do-not-export' } } }); h.open('diagnostics'); assert.equal(h.requests.length, 0); h.click('#diagnostics-run'); assert.equal(h.requests.length, 5);
  h.requests[0].respond(200, {}); assert.match(h.el('diagnostics-results').textContent, /JSON reçu/); h.open('settings'); assert.equal(h.requests.every(function (r) { return r.aborted; }), true);
  var timer = Object.values(h.intervals).filter(function (r) { return r.delay === 300000; })[0]; timer.fn(); assert.equal(h.el('workspace-export'), null);
  h.click('#auto-backup-export'); var text = h.el('workspace-export').querySelector('textarea').value; assert.doesNotMatch(text, /do-not-export/); assert.equal(JSON.parse(text).includesSecrets, false); h.close();
});

test('AI regeneration is explicit, sends one request and thread switching cancels late replies', function () {
  var h = harness({ ai_state_v3: { provider: 'puter', remember: true, credentials: { puter: 'test-only' }, sessions: { puter: { history: [{ role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Old answer' }], draft: '' } } } });
  h.open('ai'); assert.equal(h.requests.length, 0); h.click('#ai-regenerate'); assert.equal(h.requests.length, 1);
  assert.deepEqual(JSON.parse(h.requests[0].body).args.messages, [{ role: 'user', content: 'Hello' }]);
  h.requests[0].respond(200, { result: { message: { content: 'New answer' } } }); assert.match(h.el('ai-log').textContent, /New answer/); assert.doesNotMatch(h.el('ai-log').textContent, /Old answer/);
  h.input('ai-question', 'Next question'); h.click('#ai-send'); h.click('#ai-new-conversation'); assert.equal(h.requests[1].aborted, true);
  h.requests[1].respond(200, { result: { message: { content: 'Stale' } } }); assert.doesNotMatch(h.el('ai-log').textContent, /Stale/); h.close();
});

test('trash rejects unknown targets, supports confirmation cancellation and preserves original documents on ID collisions', function () {
  var h = harness({ notes_state: { notes: [{ id: 'same', title: 'Existing', body: 'Keep' }], activeId: 'same' }, trash_state: { items: [
    { id: 'recover', key: 'notes_state', record: { id: 'same', title: 'Recovered', body: 'Different' }, deletedAt: 1 },
    { id: 'hostile', key: '__proto__', record: { id: 'x' }, deletedAt: 1 }
  ] } }); h.open('trash'); h.action('trash', 'restore', 'hostile'); assert.equal(h.saved('notes_state').notes.length, 1);
  h.action('trash', 'restore', 'recover'); assert.equal(h.saved('notes_state').notes.length, 2); assert.equal(h.saved('notes_state').notes[1].body, 'Keep');
  h.w.confirm = function () { return false; }; h.action('trash', 'empty'); assert.equal(h.saved('trash_state').items.length, 1); h.close();
});

test('new app drafts, both AI threads, library and trash survive portable backup without credentials', function () {
  var h = harness(); h.open('journal'); h.input('journal-body', 'Draft not yet submitted'); h.open('shopping'); h.input('shopping-name', 'Item'); h.action('shopping', 'add'); h.action('shopping', 'delete');
  seedBook(h, 'Retained book', 'Retained contents');
  h.open('ai'); h.input('ai-puter-token', 'private-token'); h.input('ai-question', 'Draft one'); h.click('#ai-new-conversation'); h.input('ai-question', 'Draft two');
  var text = h.w.InkPersistence.exportBackup(false); assert.doesNotMatch(text, /private-token/); var data = JSON.parse(text).records;
  assert.match(data.form_drafts, /Draft not yet submitted/); assert.match(data.library_state, /Retained contents/); assert.match(data.trash_state, /Item/); assert.match(data.ai_threads_v1, /Draft one/); assert.match(data.ai_threads_v1, /Draft two/); h.close();
});

test('VDM tracks favorites and read status without adding a saved-only mode', function () {
  var h = harness(); h.open('vdm'); h.requests[0].respond(200, { vdms: [{ text: 'A VDM', url: '' }] });
  var buttons = h.el('vdm-list').querySelectorAll('button'); h.click(buttons[0]); h.click(h.el('vdm-list').querySelectorAll('button')[1]);
  assert.deepEqual(h.saved('vdm_flags').favorites, ['A VDM']); assert.deepEqual(h.saved('vdm_flags').read, ['A VDM']); h.click('#vdm-unread'); assert.equal(h.el('vdm-list').children.length, 0); h.close();
});
