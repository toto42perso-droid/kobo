/* Outils communs : documents utilisateur, corbeille et exports explicites. ES5. */
(function (window, document) {
  'use strict';
  var os = window.InkOS;
  var counter = 0;
  var targets = { ai_threads_v1: 'items', notes_state: 'notes', todo_state: 'tasks', library_state: 'items', agenda_state: 'items',
    shopping_state: 'items', cards_state: 'items', budget_state: 'items', journal_state: 'items' };
  function id() { counter++; return 'r' + new Date().getTime() + '_' + counter + '_' + Math.floor(Math.random() * 1000000); }
  function read(key) { var value = os.loadJson(key, {}); return value && typeof value === 'object' ? value : {}; }
  function items(key) { var value = read(key); return value.items instanceof Array ? value.items.filter(function (row) { return row && typeof row === 'object' && !(row instanceof Array); }) : []; }
  function emit(key) { var event = document.createEvent('Event'); event.initEvent('ink-records-changed', false, false); event.recordKey = key; document.dispatchEvent(event); }
  function put(key, values) { var result = os.saveJson(key, { items: values }); emit(key); return result; }
  function archive(key, record) {
    if (!Object.prototype.hasOwnProperty.call(targets, key) || !record || typeof record !== 'object') { return false; }
    var rows = items('trash_state');
    rows.unshift({ id: id(), key: key, record: JSON.parse(JSON.stringify(record)), deletedAt: new Date().getTime() });
    return os.saveJson('trash_state', { items: rows });
  }
  function restore(entryId) {
    var rows = items('trash_state'); var entry = null;
    rows.forEach(function (row) { if (row && row.id === entryId) { entry = row; } });
    if (!entry || !Object.prototype.hasOwnProperty.call(targets, entry.key) || !entry.record || typeof entry.record !== 'object') { return false; }
    var data = read(entry.key); var field = targets[entry.key]; var records = data[field] instanceof Array ? data[field] : [];
    var record = JSON.parse(JSON.stringify(entry.record));
    var recovered = records.some(function (row) { return row && row.recoveredFrom === entry.id; });
    if (!recovered) {
      if (records.some(function (row) { return row && row.id === record.id; })) { record.id = id(); }
      record.recoveredFrom = entry.id; records.unshift(record); data[field] = records;
      if (!os.saveJson(entry.key, data)) { return false; }
    }
    var cleaned = os.saveJson('trash_state', { items: rows.filter(function (row) { return row.id !== entryId; }) });
    emit(entry.key); return cleaned;
  }
  function exportText(name, text) {
    var old = document.getElementById('workspace-export'); if (old) { if (old.closeExport) { old.closeExport(); } else { old.parentNode.removeChild(old); } }
    var panel = document.createElement('div'); panel.id = 'workspace-export'; panel.className = 'export-dialog';
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-label', 'Exporter');
    var area = document.createElement('textarea'); area.value = text; area.readOnly = true; area.setAttribute('aria-label', 'Contenu exporté'); area.setAttribute('data-draft-ignore', 'true');
    var close = document.createElement('button'); close.type = 'button'; close.className = 'btn'; close.textContent = 'Fermer';
    var url = ''; var api = window.URL || window.webkitURL;
    panel.appendChild(close);
    try {
      if (api && api.createObjectURL && window.Blob) {
        url = api.createObjectURL(new window.Blob([text], { type: 'text/plain;charset=utf-8' }));
        var link = document.createElement('a'); link.href = url; link.download = name; link.className = 'btn'; link.textContent = 'Télécharger'; panel.appendChild(link);
      }
    } catch (ignore) {}
    panel.appendChild(area); document.body.appendChild(panel);
    var previous = document.activeElement;
    function hide() { if (url) { api.revokeObjectURL(url); } if (panel.parentNode) { panel.parentNode.removeChild(panel); } if (previous && previous.focus) { previous.focus(); } }
    panel.closeExport = hide; close.onclick = hide;
    panel.onkeydown = function (event) {
      if (event.keyCode === 27) { hide(); }
      if (event.keyCode === 9) {
        var controls = panel.querySelectorAll('button, a, textarea'); var last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === close) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); close.focus(); }
      }
    };
    close.focus();
  }
  function json(url, callback) {
    var xhr = new window.XMLHttpRequest(); var ended = false;
    function finish(error, data) { if (!ended) { ended = true; callback(error, data); } }
    try {
      xhr.open('GET', url, true); xhr.timeout = 20000;
      xhr.onreadystatechange = function () {
        if (ended || xhr.readyState !== 4 || xhr.status === 0) { return; }
        if (xhr.status < 200 || xhr.status >= 300) { finish('HTTP ' + xhr.status); return; }
        var data; try { data = JSON.parse(xhr.responseText); } catch (ignore) { finish('Réponse illisible'); return; }
        finish(null, data);
      };
      xhr.onerror = function () { finish('Erreur réseau, TLS ou CORS'); };
      xhr.ontimeout = function () { finish('Délai dépassé'); };
      xhr.send(null);
    } catch (ignoreSend) { window.setTimeout(function () { finish('Service indisponible'); }, 0); }
    return { abort: function () { ended = true; xhr.abort(); } };
  }
  function focus(value) {
    var dock = document.getElementById('os-dock'); var button = document.getElementById('focus-exit');
    if (!button && !value) { return; }
    if (!button) {
      button = document.createElement('button'); button.type = 'button'; button.id = 'focus-exit'; button.className = 'btn'; button.textContent = 'Afficher la barre';
      button.onclick = function () { focus(false); }; document.body.appendChild(button);
    }
    if (dock) { dock.style.display = value ? 'none' : ''; }
    button.style.display = value ? 'block' : 'none';
  }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function dateValid(value) { if (!/^\d{4}-\d\d-\d\d$/.test(value)) { return false; } var d = new Date(value + 'T12:00:00'); return !isNaN(d.getTime()) && d.getDate() === Number(value.slice(8)) && d.getMonth() + 1 === Number(value.slice(5, 7)); }
  window.InkWorkspace = { id: id, read: read, items: items, put: put, archive: archive, restore: restore,
    exportText: exportText, json: json, focus: focus, today: today, dateValid: dateValid, emit: emit };
})(window, document);
