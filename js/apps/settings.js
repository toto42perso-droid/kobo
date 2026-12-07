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
    var st = window.KoboOS.getOsState();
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
          '<button type="button" class="btn btn-block" id="set-btn-reset">Réinitialiser toutes les données KoboInk OS</button>' +
        '</div>' +

        '<div class="panel">' +
          '<div class="panel-header"><span>À propos de KoboInk OS</span></div>' +
          '<p><strong>KoboInk WebOS v1.0</strong> — Architecture 100 % JavaScript ES5 strict &amp; CSS3 WebKit 538.1 sans animation, optimisée pour écran E-Ink 1080 × 1440 px sur processeur Linux ARMv7l.</p>' +
        '</div>' +
      '</div>';

    var group = document.getElementById('set-font-group');
    els.fontBtns = group.getElementsByTagName('button');
    els.nightBtn = document.getElementById('set-btn-night');
    els.resetBtn = document.getElementById('set-btn-reset');

    var i;
    for (i = 0; i < els.fontBtns.length; i++) {
      (function (btn) {
        window.KoboOS.bindTap(btn, function () {
          window.KoboOS.setFontSize(btn.getAttribute('data-size'));
          updateSettingsUI();
        });
      })(els.fontBtns[i]);
    }

    window.KoboOS.bindTap(els.nightBtn, function () {
      var st = window.KoboOS.getOsState();
      window.KoboOS.setNightMode(!st.nightMode);
      updateSettingsUI();
    });

    window.KoboOS.bindTap(document.getElementById('set-btn-flash'), function () {
      window.KoboOS.refreshEinkScreen();
    });

    window.KoboOS.bindTap(els.resetBtn, function () {
      if (!confirmResetArmed) {
        confirmResetArmed = true;
        els.resetBtn.innerHTML = 'CONFIRMER LA SUPPRESSION DÉFINITIVE (Appuyer à nouveau)';
        els.resetBtn.className = 'btn btn-primary btn-block';
        return;
      }
      window.KoboOS.resetAllData();
    });

    updateSettingsUI();
  }

  window.KoboOS.registerApp({
    id: 'settings',
    title: 'Paramètres Système',
    shortTitle: 'Réglages',
    icon: '⚙',
    init: initSettings,
    onShow: function () {
      confirmResetArmed = false;
      if (els.resetBtn) {
        els.resetBtn.innerHTML = 'Réinitialiser toutes les données KoboInk OS';
        els.resetBtn.className = 'btn btn-block';
      }
      updateSettingsUI();
    }
  });
})(window, document);
