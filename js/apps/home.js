/* Bureau : dossiers, favoris et organisation tactile, sans glisser-déposer. */
(function (window, document) {
  'use strict';
  var els = {};
  var currentFolder = '';
  var editing = false;
  var DESCRIPTIONS = {
    browser: 'Pages Web en lecture texte', reader: 'Livres et documents', wiki: 'Encyclopédie',
    weather: 'Prévisions actualisées à l’ouverture', rss: 'Actualités Frandroid', ai: 'Google IA & Gemini',
    notes: 'Vos idées et brouillons', todo: 'Listes de tâches', calc: 'Calculs et conversions',
    pomodoro: 'Minuteur et chronomètre', sketch: 'Carnet de dessin', chess: 'Échecs', sudoku: 'Grilles de Sudoku',
    mines: 'Démineur', terminal: 'Terminal WebSocket', sensors: 'Informations de l’appareil', settings: 'Apparence et préférences'
  };
  function escape(value) { return window.InkOS.escapeHtml(value); }
  function message(value) { els.message.textContent = value; }
  function appCard(app) {
    return '<button type="button" class="launcher-tile app-tile" data-launch="' + app.id + '">' +
      '<span class="launcher-tile-icon">' + escape(app.icon) + '</span>' +
      '<span class="launcher-tile-title">' + escape(app.shortTitle) + '</span>' +
      '<span class="launcher-tile-desc">' + escape(DESCRIPTIONS[app.id] || app.title) + '</span></button>';
  }
  function optionsHtml(config, selected) {
    var html = '';
    var i;
    for (i = 0; i < config.folders.length; i++) {
      var folder = config.folders[i];
      html += '<option value="' + folder.id + '"' + (selected === folder.id ? ' selected' : '') + '>' + escape(folder.name) + '</option>';
    }
    return html;
  }
  function renderEditor(config, apps) {
    var html = '<div class="panel"><h2>Organiser le bureau</h2>' +
      '<p>Les modifications sont enregistrées automatiquement. Chaque application appartient à un dossier ; ses données restent intactes.</p>' +
      '<label for="folder-new-name">Nom du nouveau dossier (12 dossiers maximum)</label>' +
      '<input id="folder-new-name" type="text" maxlength="40" placeholder="Ex. Mes outils">' +
      '<button type="button" class="btn" data-home-action="create-folder">Créer un dossier</button>' +
      '<h3>Renommer ou supprimer un dossier</h3>' +
      '<label for="folder-edit-id">Dossier à modifier</label><select id="folder-edit-id">' + optionsHtml(config, '') + '</select>' +
      '<label for="folder-rename">Nouveau nom</label><input id="folder-rename" type="text" maxlength="40">' +
      '<button type="button" class="btn" data-home-action="rename-folder">Renommer</button>' +
      '<button type="button" class="btn" data-home-action="delete-folder">Supprimer ce dossier</button>' +
      '<p>Supprimer un dossier ne supprime aucune application ni donnée : ses applications rejoignent le premier dossier restant. Le dernier dossier ne peut pas être supprimé.</p>' +
      '<h3>Ranger les applications &amp; choisir les favoris</h3>';
    var i;
    for (i = 0; i < apps.length; i++) {
      var app = apps[i];
      if (app.id === 'home') { continue; }
      html += '<div class="organize-row"><label for="move-' + app.id + '">' + escape(app.title) + '</label>' +
        '<select id="move-' + app.id + '" data-move-app="' + app.id + '">' + optionsHtml(config, config.assignments[app.id]) + '</select>' +
        '<label class="favorite-toggle"><input type="checkbox" data-pin-app="' + app.id + '"' +
        (config.pinned.indexOf(app.id) !== -1 ? ' checked' : '') + '> Favori du bureau</label></div>';
    }
    els.editor.innerHTML = html + '</div>';
    var select = document.getElementById('folder-edit-id');
    var rename = document.getElementById('folder-rename');
    function syncName() { rename.value = select.options[select.selectedIndex].text; }
    select.addEventListener('change', syncName, false);
    syncName();
  }
  function render() {
    if (!els.content) { return; }
    var config = window.InkDesktop.getState();
    var apps = window.InkOS.getRegisteredApps();
    var folder = null;
    var i;
    var j;
    for (i = 0; i < config.folders.length; i++) { if (config.folders[i].id === currentFolder) { folder = config.folders[i]; } }
    if (!folder) { currentFolder = ''; }
    els.title.textContent = config.options.name;
    els.organize.setAttribute('aria-expanded', editing ? 'true' : 'false');
    els.organize.textContent = editing ? 'Terminer l’organisation' : 'Organiser les dossiers';
    var html = '';
    if (folder) {
      html = '<div class="folder-breadcrumb"><button type="button" class="btn" data-home-action="root">Retour au bureau</button>' +
        '<h2>' + escape(folder.name) + '</h2></div><div class="launcher-grid">';
      var count = 0;
      for (i = 0; i < apps.length; i++) {
        if (config.assignments[apps[i].id] === folder.id) { html += appCard(apps[i]); count++; }
      }
      html += '</div>' + (count ? '' : '<p>Dossier vide. Ajoutez des applications avec « Organiser les dossiers ».</p>');
    } else {
      html = '<section aria-label="Favoris"><h2>Mes favoris</h2><div class="launcher-grid favorites-grid">';
      for (i = 0; i < config.pinned.length; i++) {
        for (j = 0; j < apps.length; j++) { if (apps[j].id === config.pinned[i]) { html += appCard(apps[j]); } }
      }
      html += '</div>' + (config.pinned.length ? '' : '<p>Aucun favori. Choisissez-en dans « Organiser les dossiers ».</p>') +
        '</section><section aria-label="Dossiers du bureau"><h2>Mes dossiers</h2><div class="launcher-grid">';
      for (i = 0; i < config.folders.length; i++) {
        var f = config.folders[i];
        var titles = [];
        for (j = 0; j < apps.length; j++) { if (config.assignments[apps[j].id] === f.id) { titles.push(apps[j].shortTitle); } }
        html += '<button type="button" class="launcher-tile folder-tile" data-folder="' + f.id + '">' +
          '<span class="folder-symbol" aria-hidden="true">[ + ]</span>' +
          '<span class="launcher-tile-title">' + escape(f.name) + '</span>' +
          '<span class="folder-count">' + titles.length + ' application' + (titles.length === 1 ? '' : 's') + '</span>' +
          '<span class="launcher-tile-desc">' + escape(titles.slice(0, 3).join(' · ')) + '</span></button>';
      }
      html += '</div></section>';
    }
    els.content.innerHTML = html;
    els.editor.style.display = editing ? 'block' : 'none';
    if (editing) { renderEditor(config, apps); }
  }
  function init(container) {
    container.innerHTML = '<div class="desktop-header"><p class="desktop-eyebrow">INK OS / ESPACE PERSONNEL</p>' +
      '<h1 id="desktop-title">Mon bureau</h1><p>Vos favoris à portée de main. Le reste, bien rangé.</p>' +
      '<div class="toolbar"><button class="btn" type="button" id="home-organize" aria-expanded="false" aria-controls="home-editor">Organiser les dossiers</button>' +
      '<button class="btn" type="button" data-home-action="settings">Personnaliser</button></div></div>' +
      '<div id="home-message" role="status" aria-live="polite"></div><div id="home-editor" style="display:none;"></div>' +
      '<div id="home-content"></div><p class="desktop-hint">Démarrer donne accès à toutes les applications. La barre du bas affiche uniquement vos applications ouvertes ; X les retire de la barre sans effacer vos données.</p>';
    els.title = document.getElementById('desktop-title');
    els.message = document.getElementById('home-message');
    els.organize = document.getElementById('home-organize');
    els.editor = document.getElementById('home-editor');
    els.content = document.getElementById('home-content');
    window.InkOS.bindTap(els.organize, function () { editing = !editing; message(''); render(); });
    window.InkOS.bindTap(container, function (evt) {
      var node = evt.target;
      while (node && node !== container) {
        if (node.getAttribute) {
          var launch = node.getAttribute('data-launch');
          var folderId = node.getAttribute('data-folder');
          var action = node.getAttribute('data-home-action');
          if (launch) { window.InkOS.openApp(launch); return; }
          if (folderId) { currentFolder = folderId; render(); return; }
          if (action === 'root') { currentFolder = ''; render(); return; }
          if (action === 'settings') { window.InkOS.openApp('settings'); return; }
          if (action === 'create-folder') {
            var id = window.InkDesktop.createFolder(document.getElementById('folder-new-name').value);
            message(id ? 'Dossier créé.' : 'Saisissez un nom (12 dossiers maximum).'); return;
          }
          if (action === 'rename-folder') {
            var renamed = window.InkDesktop.renameFolder(document.getElementById('folder-edit-id').value, document.getElementById('folder-rename').value);
            message(renamed ? 'Dossier renommé.' : 'Saisissez un nom valide.'); return;
          }
          if (action === 'delete-folder') {
            var removed = window.InkDesktop.deleteFolder(document.getElementById('folder-edit-id').value);
            message(removed ? 'Dossier supprimé ; applications conservées dans le premier dossier.' : 'Impossible de supprimer le dernier dossier.'); return;
          }
        }
        node = node.parentNode;
      }
    });
    els.editor.addEventListener('change', function (evt) {
      var node = evt.target;
      var app = node.getAttribute('data-move-app');
      var pin = node.getAttribute('data-pin-app');
      if (!app && !pin) { return; }
      var next = window.InkDesktop.getState();
      if (app) { next.assignments[app] = node.value; }
      if (pin) {
        var index = next.pinned.indexOf(pin);
        if (node.checked && index === -1) { next.pinned.push(pin); }
        if (!node.checked && index !== -1) { next.pinned.splice(index, 1); }
      }
      var stored = window.InkDesktop.save(next);
      message(stored ? 'Organisation enregistrée.' : 'Organisation appliquée, mais stockage indisponible : elle ne survivra pas au rechargement.');
    }, false);
    document.addEventListener('ink-desktop-change', render, false);
    document.addEventListener('ink-organize', function () { editing = true; currentFolder = ''; render(); }, false);
    render();
  }
  window.InkOS.registerApp({ id: 'home', title: 'Bureau', shortTitle: 'Bureau', icon: '⊞', init: init, onShow: render });
})(window, document);
