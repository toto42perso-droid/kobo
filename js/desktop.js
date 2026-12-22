/* Organisation du bureau et préférences persistantes — ES5 strict. */
(function (window, document) {
  'use strict';
  var state = null;
  var DEFAULT_FOLDERS = [
    { id: 'reading', name: 'Lire & s’informer' },
    { id: 'online', name: 'Internet & IA' },
    { id: 'organize', name: 'Organisation' },
    { id: 'games', name: 'Loisirs' },
    { id: 'system', name: 'Système' }
  ];
  var DEFAULT_ASSIGNMENTS = {
    agenda: 'organize', shopping: 'organize', cards: 'reading', dictionary: 'reading', budget: 'organize', journal: 'organize', search: 'system', trash: 'system', diagnostics: 'system',
    uno: 'games', vdm: 'reading', dashboard: 'organize',
    reader: 'reading', rss: 'reading', wiki: 'reading', weather: 'reading',
    browser: 'online', ai: 'online', notes: 'organize', todo: 'organize',
    calc: 'organize', pomodoro: 'organize', sketch: 'games', chess: 'games',
    sudoku: 'games', mines: 'games', terminal: 'system', sensors: 'system', settings: 'system'
  };

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function cleanName(value, fallback, limit) {
    return typeof value === 'string' && value.replace(/^\s+|\s+$/g, '') ?
      value.replace(/^\s+|\s+$/g, '').substring(0, limit) : fallback;
  }
  function normalize(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var folders = [];
    var used = {};
    var source = raw.folders instanceof Array ? raw.folders : DEFAULT_FOLDERS;
    var i;
    for (i = 0; i < source.length && folders.length < 12; i++) {
      var f = source[i];
      if (f && typeof f.id === 'string' && /^[a-z][a-z0-9-]{0,50}$/.test(f.id) && !used[f.id]) {
        folders.push({ id: f.id, name: cleanName(f.name, 'Dossier', 40) });
        used[f.id] = true;
      }
    }
    if (!folders.length) { folders = clone(DEFAULT_FOLDERS); }
    var assignments = {};
    var apps = window.InkOS.getRegisteredApps();
    for (i = 0; i < apps.length; i++) {
      var id = apps[i].id;
      if (id === 'home') { continue; }
      var folderId = raw.assignments && raw.assignments[id] || DEFAULT_ASSIGNMENTS[id];
      var valid = false;
      var j;
      for (j = 0; j < folders.length; j++) { if (folders[j].id === folderId) { valid = true; } }
      assignments[id] = valid ? folderId : folders[0].id;
    }
    var options = raw.options || {};
    return {
      folders: folders, assignments: assignments,
      options: {
        name: cleanName(options.name, 'Mon bureau', 50),
        layout: options.layout === 'list' ? 'list' : 'tiles',
        density: options.density === 'compact' ? 'compact' : 'comfortable',
        fontFamily: options.fontFamily === 'serif' ? 'serif' : 'sans',
        showDescriptions: options.showDescriptions !== false
      }
    };
  }
  function getState() {
    if (!state) { state = normalize(window.InkOS.loadJson('desktop_state', null)); }
    return clone(state);
  }
  function save(next) {
    state = normalize(next);
    var stored = window.InkOS.saveJson('desktop_state', state);
    var event = document.createEvent('Event');
    event.initEvent('ink-desktop-change', false, false);
    document.dispatchEvent(event);
    return stored;
  }
  function setOptions(options) {
    var next = getState();
    var key;
    for (key in next.options) {
      if (Object.prototype.hasOwnProperty.call(options, key)) { next.options[key] = options[key]; }
    }
    return save(next);
  }
  function createFolder(name) {
    var next = getState();
    name = cleanName(name, '', 40);
    if (!name || next.folders.length >= 12) { return false; }
    var id = 'folder-' + new Date().getTime();
    while (next.folders.some(function (folder) { return folder.id === id; })) { id += '-1'; }
    next.folders.push({ id: id, name: name });
    save(next);
    return id;
  }
  function renameFolder(id, name) {
    var next = getState();
    name = cleanName(name, '', 40);
    if (!name) { return false; }
    var i;
    for (i = 0; i < next.folders.length; i++) {
      if (next.folders[i].id === id) { next.folders[i].name = name; save(next); return true; }
    }
    return false;
  }
  function deleteFolder(id) {
    var next = getState();
    if (next.folders.length <= 1) { return false; }
    var before = next.folders.length;
    next.folders = next.folders.filter(function (folder) { return folder.id !== id; });
    if (before === next.folders.length) { return false; }
    var key;
    for (key in next.assignments) {
      if (Object.prototype.hasOwnProperty.call(next.assignments, key) && next.assignments[key] === id) {
        next.assignments[key] = next.folders[0].id;
      }
    }
    save(next);
    return true;
  }
  window.InkDesktop = {
    getState: getState, save: save, setOptions: setOptions,
    createFolder: createFolder, renameFolder: renameFolder, deleteFolder: deleteFolder
  };
})(window, document);
