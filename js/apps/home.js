/* ==========================================================================
   Application 0 : Bureau & Lanceur d'Applications Ink — ES5 STRICT
   Affiche toutes les applications du WebOS sous forme de grandes tuiles E-Ink.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var gridEl = null;

  var DESCRIPTIONS = {
    browser: 'Web texte léger, liens cliquables & favoris',
    reader: 'E-books TXT, MD, HTML paginés sans scroll',
    wiki: 'Encyclopédie Wikipédia FR hors-pub',
    weather: 'Météo temps réel & prévisions 5 jours',
    rss: 'Les dernières actualités Frandroid',
    ai: 'Mode IA Google & API Gemini',
    notes: 'Bloc-notes instantané multi-pages',
    todo: 'Liste de tâches & projets persistants',
    calc: 'Calculatrice & convertisseur d\'unités',
    pomodoro: 'Minuteur Focus, Chronomètre & Horloge',
    sketch: 'Carnet de croquis & dessin E-Ink',
    chess: 'Échecs + IA Minimax & 2 joueurs',
    sudoku: 'Grilles Sudoku 9x9 avec générateur',
    mines: 'Démineur E-Ink tactile sans latence',
    terminal: 'Client WebSocket & Shell système local',
    sensors: 'Capteurs matériels, GPS & stockage',
    settings: 'Taille de police, Mode Nuit & Reset'
  };

  function renderLauncher() {
    if (!gridEl) {
      return;
    }
    gridEl.innerHTML = '';
    var apps = window.InkOS.getRegisteredApps();
    var i;
    for (i = 0; i < apps.length; i++) {
      if (apps[i].id === 'home') {
        continue;
      }
      (function (app) {
        var tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'launcher-tile';
        var desc = app.desc || DESCRIPTIONS[app.id] || 'Application E-Ink ES5';
        tile.innerHTML =
          '<span class="launcher-tile-icon">' + app.icon + '</span>' +
          '<span class="launcher-tile-title">' + window.InkOS.escapeHtml(app.title) + '</span>' +
          '<span class="launcher-tile-desc">' + window.InkOS.escapeHtml(desc) + '</span>';
        window.InkOS.bindTap(tile, function () {
          window.InkOS.openApp(app.id);
        });
        gridEl.appendChild(tile);
      })(apps[i]);
    }
  }

  function initHome(container) {
    container.innerHTML =
      '<div>' +
        '<div class="status-strip">Bienvenue sur Ink WebOS — Touchez une application ci-dessous (17 applications intégrées)</div>' +
        '<div class="launcher-grid" id="home-launcher-grid"></div>' +
      '</div>';
    gridEl = document.getElementById('home-launcher-grid');
    renderLauncher();
  }

  window.InkOS.registerApp({
    id: 'home',
    title: 'Accueil — Toutes les Applications',
    shortTitle: 'Apps',
    icon: '⊞',
    inDock: true,
    init: initHome,
    onShow: renderLauncher
  });
})(window, document);
