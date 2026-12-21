/* ==========================================================================
   Application 9 : Paramètres Système — ES5 STRICT
   Taille de police globale (S, M, L, XL), Mode Nuit E-Ink (inversion
   noir/blanc), nettoyage d'écran E-Ink et réinitialisation complète.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var confirmResetArmed = false;
  var els = {};

  function updateSettingsUI() {
    if (!els.fontBtns) {
      return;
    }
    var st = window.InkOS.getOsState();
    if (window.InkDesktop && els.desktopName) {
      var options = window.InkDesktop.getState().options;
      els.desktopName.value = options.name;
      els.layout.value = options.layout;
      els.density.value = options.density;
      els.typeface.value = options.fontFamily;
      els.descriptions.checked = options.showDescriptions;
    }
    var i;
    var sz;
    for (i = 0; i < els.fontBtns.length; i++) {
      sz = els.fontBtns[i].getAttribute('data-size');
      els.fontBtns[i].className = (sz === st.fontSize) ? 'btn btn-active' : 'btn';
    }
    els.nightBtn.innerHTML = st.nightMode
      ? 'Mode Nuit E-Ink : ACTIVÉ (Fond Noir)'
      : 'Mode Nuit E-Ink : DÉSACTIVÉ (Fond Blanc)';
    els.nightBtn.className = st.nightMode ? 'btn btn-active btn-block' : 'btn btn-block';
  }

  function initSettings(container) {
    container.innerHTML =
      '<div>' +
        '<div class="panel" id="backup-panel" data-draft-ignore="true">' +
          '<div class="panel-header">Sauvegarde &amp; restauration</div>' +
          '<p>Les données sont enregistrées automatiquement sur cet appareil. Aucun stockage navigateur n’est garanti : conservez une copie externe. L’historique IA complet est conservé localement, mais seuls les derniers échanges sont envoyés comme contexte.</p>' +
          '<button type="button" class="btn" id="backup-save">Tout enregistrer maintenant</button>' +
          '<label class="option-toggle"><input type="checkbox" id="backup-secrets"> Inclure les identifiants sensibles dans l’export (non chiffré)</label>' +
          '<button type="button" class="btn" id="backup-export">Préparer une sauvegarde JSON</button>' +
          '<a class="btn" id="backup-download" style="display:none;" download="ink-os-sauvegarde.json">Télécharger la sauvegarde</a>' +
          '<label for="backup-text">Sauvegarde JSON à copier ou à restaurer</label>' +
          '<textarea id="backup-text" rows="6" spellcheck="false" data-draft-ignore="true"></textarea>' +
          '<label for="backup-file">Ou choisir votre fichier JSON</label><input type="file" id="backup-file" accept=".json,application/json">' +
          '<p>N’importez que vos propres sauvegardes. Un export peut contenir vos conversations et documents privés. Si le téléchargement n’est pas pris en charge, sélectionnez et copiez le JSON dans un fichier sur un autre appareil.</p>' +
          '<label class="option-toggle"><input type="checkbox" id="backup-confirm"> Je confirme la restauration de ce fichier et le rechargement</label>' +
          '<button type="button" class="btn" id="backup-import">Restaurer et recharger</button>' +
          '<p id="backup-status" role="status" aria-live="polite"></p>' +
        '</div>' +
        '<div class="panel" id="personalization-panel">' +
          '<div class="panel-header">Personnalisation du bureau</div>' +
          '<label for="set-desktop-name" class="field-label">Nom de votre bureau</label>' +
          '<input id="set-desktop-name" type="text" maxlength="50">' +
          '<label for="set-layout" class="field-label">Présentation</label>' +
          '<select id="set-layout"><option value="tiles">Grandes tuiles</option><option value="list">Liste</option></select>' +
          '<label for="set-density" class="field-label">Espacement</label>' +
          '<select id="set-density"><option value="comfortable">Confortable</option><option value="compact">Compact (boutons toujours tactiles)</option></select>' +
          '<label for="set-typeface" class="field-label">Police de l’interface et du bureau</label>' +
          '<select id="set-typeface"><option value="sans">Sans empattements</option><option value="serif">Avec empattements</option></select>' +
          '<label class="option-toggle"><input id="set-descriptions" type="checkbox"> Afficher les descriptions sur le bureau</label>' +
          '<button type="button" class="btn btn-primary" id="set-save-desktop">Appliquer et enregistrer</button>' +
          '<button type="button" class="btn" id="set-reset-look">Rétablir l’apparence par défaut</button>' +
          '<button type="button" class="btn" id="set-organize-desktop">Organiser les dossiers sur le bureau</button>' +
          '<p>Réglages locaux à cet appareil. Aucun fond animé ni couleur : le contraste E-Ink reste prioritaire. Rétablir l’apparence ne modifie ni les dossiers ni les données.</p>' +
          '<p id="set-desktop-status" role="status" aria-live="polite"></p>' +
        '</div>' +
        '<div class="panel">' +
          '<div class="panel-header"><span>Taille de police globale du WebOS</span></div>' +
          '<p>Ajuste immédiatement l\'échelle typographique de toutes les applications :</p>' +
          '<div id="set-font-group" class="toolbar">' +
            '<button type="button" class="btn" data-size="s">S (18 px)</button>' +
            '<button type="button" class="btn" data-size="m">M (22 px)</button>' +
            '<button type="button" class="btn" data-size="l">L (26 px)</button>' +
            '<button type="button" class="btn" data-size="xl">XL (30 px)</button>' +
          '</div>' +
        '</div>' +

        '<div class="panel">' +
          '<div class="panel-header"><span>Affichage Encre Électronique (E-Ink)</span></div>' +
          '<button type="button" class="btn btn-block" id="set-btn-night">Mode Nuit E-Ink</button>' +
          '<button type="button" class="btn btn-block" id="set-btn-flash">Forcer un cycle anti-ghosting (150 ms)</button>' +
        '</div>' +

        '<div class="panel">' +
          '<div class="panel-header"><span>Maintenance &amp; Réinitialisation</span></div>' +
          '<p>Efface toutes les notes, livres importés, parties d\'échecs, clés API et préférences enregistrées dans <code>localStorage</code>.</p>' +
          '<button type="button" class="btn btn-block" id="set-btn-reset">Réinitialiser toutes les données Ink OS</button>' +
        '</div>' +

        '<div class="panel">' +
          '<div class="panel-header"><span>À propos de Ink OS</span></div>' +
          '<p><strong>Ink OS v1.5</strong> — Architecture 100 % JavaScript ES5 strict &amp; CSS3 WebKit 538.1 sans animation, optimisée pour écran E-Ink 1080 × 1440 px sur processeur Linux ARMv7l.</p>' +
        '</div>' +
      '</div>';

    var backupStatus = document.getElementById('backup-status');
    var backupText = document.getElementById('backup-text');
    var backupUrl = null;
    window.InkOS.bindTap(document.getElementById('backup-save'), function () {
      var ok = window.InkOS.saveAll();
      backupStatus.textContent = ok ? 'Sauvegarde locale à jour.' : 'Échec : stockage indisponible ou plein. Préparez un export sans fermer cette page.';
    });
    window.InkOS.bindTap(document.getElementById('backup-export'), function () {
      try {
        backupText.value = window.InkPersistence.exportBackup(document.getElementById('backup-secrets').checked);
        var download = document.getElementById('backup-download');
        var urlApi = window.URL || window.webkitURL;
        download.style.display = 'none';
        if (urlApi && urlApi.createObjectURL && window.Blob) {
          if (backupUrl) { urlApi.revokeObjectURL(backupUrl); }
          backupUrl = urlApi.createObjectURL(new window.Blob([backupText.value], { type: 'application/json' }));
          download.href = backupUrl; download.style.display = 'inline-block';
        }
        backupStatus.textContent = JSON.parse(backupText.value).storageReadable ?
          'Export préparé. Téléchargez-le ou copiez le JSON. Les identifiants sont exclus sauf option cochée.' :
          'Export PARTIEL : stockage illisible. Seules les données accessibles en mémoire ont pu être récupérées.';
      } catch (e) { backupStatus.textContent = 'Export impossible. Gardez la page ouverte et copiez les données importantes manuellement.'; }
    });
    document.getElementById('backup-file').addEventListener('change', function () {
      if (!this.files || !this.files[0] || !window.FileReader) { backupStatus.textContent = 'Lecture de fichier indisponible. Collez le JSON dans la zone de texte.'; return; }
      var reader = new window.FileReader();
      reader.onload = function () { backupText.value = String(reader.result || ''); backupStatus.textContent = 'Fichier chargé, pas encore restauré.'; };
      reader.onerror = function () { backupStatus.textContent = 'Impossible de lire ce fichier.'; };
      reader.readAsText(this.files[0]);
    }, false);
    window.InkOS.bindTap(document.getElementById('backup-import'), function () {
      if (!document.getElementById('backup-confirm').checked) { backupStatus.textContent = 'Confirmez d’abord la restauration.'; return; }
      try {
        window.InkPersistence.importBackup(backupText.value);
        window.InkOS.suspendSavingForReload();
        window.location.reload();
      } catch (e) { backupStatus.textContent = 'Import annulé : ' + (e.message || 'fichier invalide'); }
    });
    els.desktopName = document.getElementById('set-desktop-name');
    els.layout = document.getElementById('set-layout');
    els.density = document.getElementById('set-density');
    els.typeface = document.getElementById('set-typeface');
    els.descriptions = document.getElementById('set-descriptions');
    window.InkOS.bindTap(document.getElementById('set-save-desktop'), function () {
      var stored = window.InkDesktop.setOptions({
        name: els.desktopName.value, layout: els.layout.value, density: els.density.value,
        fontFamily: els.typeface.value, showDescriptions: els.descriptions.checked
      });
      document.getElementById('set-desktop-status').textContent = stored ?
        'Personnalisation enregistrée. Retrouvez le résultat en touchant Ink OS en haut.' :
        'Appliqué, mais le stockage est indisponible : ces choix ne survivront pas au rechargement.';
      updateSettingsUI();
    });
    window.InkOS.bindTap(document.getElementById('set-reset-look'), function () {
      var stored = window.InkDesktop.setOptions({ name: 'Mon bureau', layout: 'tiles', density: 'comfortable', fontFamily: 'sans', showDescriptions: true });
      window.InkOS.setFontSize('m');
      window.InkOS.setNightMode(false);
      updateSettingsUI();
      document.getElementById('set-desktop-status').textContent = stored ? 'Apparence par défaut rétablie, dossiers conservés.' : 'Apparence rétablie pour cette session (stockage indisponible).';
    });
    window.InkOS.bindTap(document.getElementById('set-organize-desktop'), function () {
      window.InkOS.openApp('home');
      document.dispatchEvent((function () { var event = document.createEvent('Event'); event.initEvent('ink-organize', false, false); return event; })());
    });
    function saveAppearance() {
      var ok = window.InkDesktop.setOptions({ name: els.desktopName.value, layout: els.layout.value, density: els.density.value,
        fontFamily: els.typeface.value, showDescriptions: els.descriptions.checked });
      document.getElementById('set-desktop-status').textContent = ok ? 'Personnalisation enregistrée automatiquement.' : 'Échec de sauvegarde : exportez avant de quitter.';
    }
    els.desktopName.addEventListener('input', saveAppearance, false);
    [els.layout, els.density, els.typeface, els.descriptions].forEach(function (field) { field.addEventListener('change', saveAppearance, false); });
    var group = document.getElementById('set-font-group');
    els.fontBtns = group.getElementsByTagName('button');
    els.nightBtn = document.getElementById('set-btn-night');
    els.resetBtn = document.getElementById('set-btn-reset');

    var i;
    for (i = 0; i < els.fontBtns.length; i++) {
      (function (btn) {
        window.InkOS.bindTap(btn, function () {
          window.InkOS.setFontSize(btn.getAttribute('data-size'));
          updateSettingsUI();
        });
      })(els.fontBtns[i]);
    }

    window.InkOS.bindTap(els.nightBtn, function () {
      var st = window.InkOS.getOsState();
      window.InkOS.setNightMode(!st.nightMode);
      updateSettingsUI();
    });

    window.InkOS.bindTap(document.getElementById('set-btn-flash'), function () {
      window.InkOS.refreshEinkScreen();
    });

    window.InkOS.bindTap(els.resetBtn, function () {
      if (!confirmResetArmed) {
        confirmResetArmed = true;
        els.resetBtn.innerHTML = 'CONFIRMER LA SUPPRESSION DÉFINITIVE (Appuyer à nouveau)';
        els.resetBtn.className = 'btn btn-primary btn-block';
        return;
      }
      window.InkOS.resetAllData();
    });

    updateSettingsUI();
  }

  window.InkOS.registerApp({
    id: 'settings',
    title: 'Personnalisation & Réglages',
    shortTitle: 'Réglages',
    icon: '⚙',
    init: initSettings,
    onShow: function () {
      confirmResetArmed = false;
      if (els.resetBtn) {
        els.resetBtn.innerHTML = 'Réinitialiser toutes les données Ink OS';
        els.resetBtn.className = 'btn btn-block';
      }
      updateSettingsUI();
    }
  });
})(window, document);
