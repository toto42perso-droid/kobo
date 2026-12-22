/* Préparation périodique en mémoire, téléchargement uniquement après un geste utilisateur. ES5. */
(function (window, document) {
  'use strict';
  var config = window.InkOS.loadJson('backup_preferences', {}) || {};
  var prepared = ''; var preparedAt = 0;
  function render() {
    var line = document.getElementById('auto-backup-status'); if (!line) { return; }
    line.textContent = (preparedAt ? 'Copie préparée : ' + new Date(preparedAt).toLocaleString() : 'Aucune copie préparée') +
      (config.requestedAt ? ' · Dernier export demandé : ' + new Date(config.requestedAt).toLocaleString() : ' · Aucun export demandé');
    if (!config.requestedAt || new Date().getTime() - config.requestedAt > 604800000) { line.textContent += ' · Export à prévoir'; }
  }
  function prepare() {
    try { prepared = window.InkPersistence.exportBackup(false); preparedAt = new Date().getTime(); }
    catch (error) { prepared = ''; preparedAt = 0; }
    render();
  }
  window.setInterval(function () { if (config.enabled !== false) { prepare(); } }, 300000);
  window.InkBackups = { mount: function (container) {
    var panel = document.createElement('div'); panel.className = 'panel';
    panel.innerHTML = '<h2>Copies automatiques</h2><label class="option-toggle"><input id="auto-backup-enabled" type="checkbox">Préparer une copie sans identifiants toutes les cinq minutes pendant cette session</label><button type="button" class="btn" id="auto-backup-export">Télécharger la copie préparée</button><p id="auto-backup-status" role="status"></p>';
    container.appendChild(panel); var box = document.getElementById('auto-backup-enabled'); box.checked = config.enabled !== false;
    box.onchange = function () { config.enabled = box.checked; window.InkOS.saveJson('backup_preferences', config); };
    window.InkOS.bindTap(document.getElementById('auto-backup-export'), function () {
      prepare(); if (!prepared) { return; } window.InkWorkspace.exportText('ink-os-backup.json', prepared);
      config.requestedAt = new Date().getTime(); window.InkOS.saveJson('backup_preferences', config); render();
    }); render();
  }, prepare: prepare };
})(window, document);
