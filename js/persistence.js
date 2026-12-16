/* Brouillons et sauvegardes portables, sans API de stockage moderne. */
(function (window, document) {
  'use strict';
  var drafts = window.InkOS.loadJson('form_drafts', {}) || {};
  function ignored(field) {
    if (!field.id || /key|token|password|secret/i.test(field.id)) { return true; }
    if (/^(password|file|button|submit|reset|hidden)$/i.test(field.type || '')) { return true; }
    var node = field;
    while (node && node !== document) {
      if (node.getAttribute && node.getAttribute('data-draft-ignore') === 'true') { return true; }
      node = node.parentNode;
    }
    return false;
  }
  function captureForms(id) {
    var view = document.getElementById('app-' + id);
    if (!view || view.getAttribute('data-draft-ignore') === 'true') { return; }
    var fields = view.querySelectorAll('input, textarea, select');
    var saved = {};
    var i;
    for (i = 0; i < fields.length; i++) {
      var field = fields[i];
      if (!ignored(field)) { saved[field.id] = { value: field.value, checked: !!field.checked }; }
    }
    drafts[id] = saved;
    window.InkOS.saveJson('form_drafts', drafts);
  }
  function restoreForms(id) {
    var view = document.getElementById('app-' + id);
    var saved = drafts[id];
    if (!view || !saved) { return; }
    var fields = view.querySelectorAll('input, textarea, select');
    var i;
    for (i = 0; i < fields.length; i++) {
      var field = fields[i];
      var value = saved[field.id];
      if (!ignored(field) && value && typeof value.value === 'string') {
        field.value = value.value;
        if (field.type === 'checkbox' || field.type === 'radio') { field.checked = !!value.checked; }
      }
    }
  }
  function scrubSecrets(value) {
    if (!value || typeof value !== 'object') { return; }
    var keys = Object.keys(value);
    var i;
    for (i = 0; i < keys.length; i++) {
      var key = keys[i];
      if (/credential|api.?key|auth.?token|password|secret/i.test(key)) { delete value[key]; }
      else { scrubSecrets(value[key]); }
    }
  }
  function exportBackup(includeSecrets) {
    window.InkOS.saveAll();
    var snapshot = window.InkOS.getStoredRecords();
    var records = snapshot.records;
    if (!includeSecrets) {
      Object.keys(records).forEach(function (key) {
        if (key === 'sketch_png') { return; }
        try {
          var data = JSON.parse(records[key]); scrubSecrets(data);
          if (key === 'ai_state_v3') { data.remember = false; }
          records[key] = JSON.stringify(data);
        } catch (e) { delete records[key]; /* Échec fermé : ne pas exposer un champ illisible. */ }
      });
    }
    return JSON.stringify({ format: 'ink-os-backup', version: 1, createdAt: new Date().toISOString(),
      includesSecrets: !!includeSecrets, storageReadable: snapshot.readable, records: records }, null, 2);
  }
  function importBackup(text) {
    if (typeof text !== 'string' || text.length > 6000000) { throw new Error('Fichier vide ou trop volumineux (6 millions de caractères maximum).'); }
    var data = JSON.parse(text);
    if (!data || data.format !== 'ink-os-backup' || data.version !== 1 || !data.records || typeof data.records !== 'object' || data.records instanceof Array) {
      throw new Error('Format de sauvegarde non reconnu.');
    }
    var keys = Object.keys(data.records);
    if (keys.length > 200) { throw new Error('Trop de rubriques dans la sauvegarde.'); }
    var records = {};
    var i;
    for (i = 0; i < keys.length; i++) {
      var key = keys[i];
      var value = data.records[key];
      if (!/^[a-z][a-z0-9_]{0,80}$/.test(key) || key === 'constructor' || key === 'prototype' || typeof value !== 'string') {
        throw new Error('Rubrique invalide. Aucune donnée importée.');
      }
      if (key === 'sketch_png') {
        if (!/^data:image\/png;base64,[a-zA-Z0-9+/=\s]+$/.test(value)) { throw new Error('Image de dessin invalide.'); }
      } else {
        var parsed = JSON.parse(value);
        // Ce cache HTML est reconstruit depuis Open-Meteo, jamais exécuté depuis un fichier importé.
        if (key === 'weather_state' && parsed && typeof parsed === 'object') { parsed.lastReportHtml = ''; value = JSON.stringify(parsed); }
      }
      records[key] = value;
    }
    var before = window.InkOS.getStoredRecords();
    if (!before.readable) { throw new Error('Stockage inaccessible. Import annulé.'); }
    for (i = 0; i < keys.length; i++) {
      if (!window.InkOS.setItem(keys[i], records[keys[i]])) {
        var j;
        for (j = 0; j <= i; j++) {
          var name = keys[j];
          if (Object.prototype.hasOwnProperty.call(before.records, name)) { window.InkOS.setItem(name, before.records[name]); }
          else { window.InkOS.removeItem(name); }
        }
        throw new Error('Stockage insuffisant. Restauration des anciennes valeurs tentée ; gardez votre fichier de secours.');
      }
    }
    return keys.length;
  }
  document.addEventListener('input', function () {
    var id = window.InkOS.getCurrentAppId(); if (id) { captureForms(id); }
  }, false);
  document.addEventListener('change', function () {
    var id = window.InkOS.getCurrentAppId(); if (id) { captureForms(id); }
  }, false);
  window.InkPersistence = { captureForms: captureForms, restoreForms: restoreForms,
    exportBackup: exportBackup, importBackup: importBackup };
})(window, document);
