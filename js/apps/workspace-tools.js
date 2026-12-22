/* Recherche transversale, corbeille et diagnostic réseau à la demande. ES5. */
(function (window, document) {
  'use strict';
  var os = window.InkOS; var ws = window.InkWorkspace;
  function e(text) { return os.escapeHtml(String(text || '')); }
  function bind(root, fn) { os.bindTap(root, function (event) { var node = event.target; while (node && node !== root) { if (node.getAttribute && node.getAttribute('data-action')) { fn(node.getAttribute('data-action'), node.getAttribute('data-id')); return; } node = node.parentNode; } }); }
  var indexes = [ ['notes_state', 'notes', 'notes'], ['todo_state', 'tasks', 'todo'], ['library_state', 'items', 'reader'],
    ['agenda_state', 'items', 'agenda'], ['shopping_state', 'items', 'shopping'], ['cards_state', 'items', 'cards'], ['budget_state', 'items', 'budget'], ['journal_state', 'items', 'journal'] ];
  os.registerApp({ id: 'search', title: 'Recherche globale', shortTitle: 'Recherche', icon: '?', init: function (root) {
    root.innerHTML = '<h1>Recherche globale</h1><label for="global-query">Rechercher dans vos contenus</label><input id="global-query" type="text"><button id="global-submit" type="button" class="btn">Rechercher</button><div id="global-results"></div>';
    os.bindTap(document.getElementById('global-submit'), function () {
      os.saveAll(); var q = document.getElementById('global-query').value.toLowerCase().replace(/^\s+|\s+$/g, ''); var html = ''; var count = 0;
      if (!q) { document.getElementById('global-results').textContent = ''; return; }
      indexes.forEach(function (index) {
        var data = ws.read(index[0]); var rows = data[index[1]];
        if (!(rows instanceof Array)) { return; }
        rows.forEach(function (row) {
          if (!row || typeof row !== 'object') { return; }
          var text = [row.title, row.body, row.text, row.rawText, row.name, row.question, row.answer, row.date].filter(function (v) { return typeof v === 'string'; }).join(' ');
          var at = text.toLowerCase().indexOf(q);
          if (at < 0) { return; } count++;
          html += '<article class="panel"><strong>' + e(index[2]) + ' — ' + e(row.title || row.name || row.date || row.question || row.text) + '</strong><p>' + e(text.substring(Math.max(0, at - 60), at + 180)) + '</p><button type="button" class="btn" data-action="open" data-id="' + index[2] + '">Ouvrir l’application</button></article>';
        });
      });
      document.getElementById('global-results').innerHTML = '<p>' + count + ' résultat(s)</p>' + html;
    });
    bind(root, function (action, id) { if (action === 'open') { os.openApp(id); } });
  } });
  var trashRoot;
  function renderTrash() {
    if (!trashRoot) { return; }
    var html = ''; ws.items('trash_state').forEach(function (row) {
      if (!row || !row.record) { return; }
      html += '<article class="panel"><h2>' + e(row.record.title || row.record.name || row.record.text || row.record.date || row.record.question || 'Document') + '</h2><p>' + e(row.key) + ' · ' + e(new Date(row.deletedAt).toLocaleString()) + '</p><button class="btn" type="button" data-action="restore" data-id="' + e(row.id) + '">Restaurer</button><button class="btn" type="button" data-action="delete" data-id="' + e(row.id) + '">Supprimer définitivement</button></article>';
    }); trashRoot.innerHTML = html || '<p>Corbeille vide.</p>';
  }
  os.registerApp({ id: 'trash', title: 'Corbeille', shortTitle: 'Corbeille', icon: 'X', init: function (root) {
    root.innerHTML = '<h1>Corbeille</h1><button class="btn" type="button" data-action="empty">Vider la corbeille</button><p id="trash-status" role="status"></p><div id="trash-results"></div>'; trashRoot = document.getElementById('trash-results');
    bind(root, function (action, id) {
      if (action === 'restore') { document.getElementById('trash-status').textContent = ws.restore(id) ? 'Restauré.' : 'Restauration impossible : stockage ou format.'; }
      else if (action === 'delete' || action === 'empty') {
        if (!window.confirm('Suppression définitive ?')) { return; }
        os.saveJson('trash_state', { items: action === 'empty' ? [] : ws.items('trash_state').filter(function (row) { return row.id !== id; }) });
      } renderTrash();
    });
  }, onShow: renderTrash });
  var active = []; var version = 0;
  function stop() { version++; active.forEach(function (r) { r.abort(); }); active = []; }
  os.registerApp({ id: 'diagnostics', title: 'Diagnostic réseau', shortTitle: 'Réseau', icon: 'NET', init: function (root) {
    root.innerHTML = '<h1>Diagnostic réseau</h1><button type="button" class="btn" id="diagnostics-run">Tester les services</button><div id="diagnostics-results" role="status"></div>';
    os.bindTap(document.getElementById('diagnostics-run'), function () {
      stop(); var current = version; var results = document.getElementById('diagnostics-results'); results.innerHTML = '';
      [ ['Site', 'data/frandroid.json'], ['Météo', 'https://api.open-meteo.com/v1/forecast?latitude=45.642&longitude=4.686&current=temperature_2m'],
        ['Bitcoin', 'https://api.coinbase.com/v2/prices/BTC-EUR/spot'], ['VDM', 'https://vdm.toto42perso.workers.dev/api'], ['UNO', 'https://infiniuno.toto42perso.workers.dev/api/rooms'] ].forEach(function (source) {
        var row = document.createElement('p'); row.className = 'panel'; row.textContent = source[0] + ' : test…'; results.appendChild(row);
        var started = new Date().getTime(); var url = source[1]; if (source[0] === 'Site' && /\/site\//.test(window.location.pathname)) { url = '../' + url; }
        active.push(ws.json(url, function (error) { if (version !== current) { return; } row.textContent = source[0] + ' : ' + (error || 'JSON reçu · ' + (new Date().getTime() - started) + ' ms'); }));
      });
    });
  }, onHide: stop, onClose: stop });
})(window, document);
