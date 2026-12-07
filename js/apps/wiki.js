/* ==========================================================================
   Application : Wikipédia E-Ink (API REST MediaWiki CORS native) — ES5 STRICT
   Recherche instantanée, lecture d'articles complets en texte pur sans pub,
   article aléatoire et sauvegarde hors-ligne dans localStorage.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var state = {
    lastTitle: '',
    lastExtract: '',
    savedArticles: []
  };

  var els = {};

  function loadWikiState() {
    var saved = window.KoboOS.loadJson('wiki_state', null);
    if (saved && typeof saved === 'object') {
      state.lastTitle = saved.lastTitle || '';
      state.lastExtract = saved.lastExtract || '';
      state.savedArticles = saved.savedArticles || [];
    }
  }

  function saveWikiState() {
    window.KoboOS.saveJson('wiki_state', state);
  }

  function displayArticle(title, text) {
    state.lastTitle = title;
    state.lastExtract = text;
    saveWikiState();

    var paragraphs = String(text || '').split(/\n+/);
    var html = '<h2 style="margin-top:0;border-bottom:3px solid #000000;padding-bottom:8px;">' +
      window.KoboOS.escapeHtml(title) + '</h2>';
    var i;
    var p;
    for (i = 0; i < paragraphs.length; i++) {
      p = paragraphs[i].replace(/^\s+|\s+$/g, '');
      if (!p) { continue; }
      if (p.indexOf('===') === 0) {
        html += '<h3>' + window.KoboOS.escapeHtml(p.replace(/=/g, '')) + '</h3>';
      } else if (p.indexOf('==') === 0) {
        html += '<h2 style="border-bottom:2px solid #000000;padding-bottom:4px;">' + window.KoboOS.escapeHtml(p.replace(/=/g, '')) + '</h2>';
      } else {
        html += '<p style="text-align:justify;margin:0 0 14px 0;">' + window.KoboOS.escapeHtml(p) + '</p>';
      }
    }
    els.articleBox.innerHTML = html;
    els.resultsBox.innerHTML = '';
    els.articleBox.scrollTop = 0;
  }

  function fetchFullArticle(title) {
    els.status.innerHTML = 'Téléchargement de l\'article « ' + window.KoboOS.escapeHtml(title) + ' » ...';
    var api = 'https://fr.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&origin=*&titles=' +
      encodeURIComponent(title);

    var xhr = new window.XMLHttpRequest();
    xhr.open('GET', api, true);
    xhr.timeout = 20000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) { return; }
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var res = JSON.parse(xhr.responseText);
          var pages = res && res.query && res.query.pages ? res.query.pages : {};
          var k;
          for (k in pages) {
            if (pages.hasOwnProperty(k)) {
              var pg = pages[k];
              els.status.innerHTML = 'Article affiché : ' + window.KoboOS.escapeHtml(pg.title || title);
              displayArticle(pg.title || title, pg.extract || '(Aucun texte disponible.)');
              return;
            }
          }
        } catch (e) {}
      }
      els.status.innerHTML = 'Impossible de récupérer l\'article.';
    };
    xhr.onerror = function () {
      els.status.innerHTML = 'Erreur réseau lors de l\'accès à Wikipédia.';
    };
    xhr.send(null);
  }

  function searchWikipedia() {
    var q = els.queryInput.value ? els.queryInput.value.replace(/^\s+|\s+$/g, '') : '';
    if (!q) {
      return;
    }
    els.status.innerHTML = 'Recherche sur Wikipédia FR : « ' + window.KoboOS.escapeHtml(q) + ' » ...';
    var url = 'https://fr.wikipedia.org/w/api.php?action=query&list=search&srlimit=10&format=json&origin=*&srsearch=' +
      encodeURIComponent(q);

    var xhr = new window.XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.timeout = 20000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) { return; }
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var data = JSON.parse(xhr.responseText);
          var hits = (data && data.query && data.query.search) ? data.query.search : [];
          els.resultsBox.innerHTML = '';
          if (hits.length === 0) {
            els.status.innerHTML = 'Aucun résultat trouvé.';
            return;
          }
          els.status.innerHTML = hits.length + ' articles trouvés — Touchez un titre pour le lire :';
          var i;
          for (i = 0; i < hits.length; i++) {
            (function (hit) {
              var card = document.createElement('div');
              card.className = 'rss-item';
              var cleanSnippet = String(hit.snippet || '').replace(/<[^>]+>/g, '');
              card.innerHTML =
                '<div class="rss-item-title">' + window.KoboOS.escapeHtml(hit.title) + '</div>' +
                '<div>' + window.KoboOS.escapeHtml(cleanSnippet) + '...</div>';
              window.KoboOS.bindTap(card, function () {
                fetchFullArticle(hit.title);
              });
              els.resultsBox.appendChild(card);
            })(hits[i]);
          }
        } catch (e) {
          els.status.innerHTML = 'Erreur de lecture JSON Wikipédia.';
        }
      } else {
        els.status.innerHTML = 'Erreur HTTP ' + xhr.status;
      }
    };
    xhr.onerror = function () {
      els.status.innerHTML = 'Erreur réseau Wikipédia.';
    };
    xhr.send(null);
  }

  function fetchRandomArticle() {
    els.status.innerHTML = 'Sélection d\'un article encyclopédique au hasard...';
    var url = 'https://fr.wikipedia.org/w/api.php?action=query&list=random&rnnamespace=0&rnlimit=1&format=json&origin=*';
    var xhr = new window.XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) { return; }
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var d = JSON.parse(xhr.responseText);
          var r = d && d.query && d.query.random && d.query.random[0];
          if (r && r.title) {
            fetchFullArticle(r.title);
          }
        } catch (e) {}
      }
    };
    xhr.send(null);
  }

  function saveCurrentOffline() {
    if (!state.lastTitle || !state.lastExtract) {
      return;
    }
    var i;
    for (i = 0; i < state.savedArticles.length; i++) {
      if (state.savedArticles[i].title === state.lastTitle) {
        els.status.innerHTML = 'Déjà enregistré hors-ligne.';
        return;
      }
    }
    state.savedArticles.unshift({
      title: state.lastTitle,
      extract: state.lastExtract.substring(0, 18000)
    });
    if (state.savedArticles.length > 10) {
      state.savedArticles = state.savedArticles.slice(0, 10);
    }
    saveWikiState();
    renderSavedBar();
    els.status.innerHTML = 'Article enregistré pour lecture hors-ligne !';
  }

  function renderSavedBar() {
    if (!els.savedBar) { return; }
    els.savedBar.innerHTML = '';
    var i;
    for (i = 0; i < state.savedArticles.length; i++) {
      (function (item) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-subtle';
        b.innerHTML = '📌 ' + window.KoboOS.escapeHtml(item.title);
        window.KoboOS.bindTap(b, function () {
          displayArticle(item.title, item.extract);
        });
        els.savedBar.appendChild(b);
      })(state.savedArticles[i]);
    }
  }

  function initWiki(container) {
    loadWikiState();

    container.innerHTML =
      '<div>' +
        '<div class="browser-bar">' +
          '<input type="text" id="wiki-query" class="browser-url-input" placeholder="Rechercher sur Wikipédia (ex. Encre électronique, Histoire, Linux...)">' +
          '<button type="button" class="btn btn-primary" id="wiki-btn-search">Chercher</button>' +
        '</div>' +
        '<div class="toolbar">' +
          '<button type="button" class="btn" id="wiki-btn-random">🎲 Article au hasard</button>' +
          '<button type="button" class="btn" id="wiki-btn-save">📌 Sauver hors-ligne</button>' +
        '</div>' +
        '<div id="wiki-saved-bar" class="toolbar"></div>' +
        '<div class="status-strip" id="wiki-status">Encyclopédie Wikipédia Francophone — Sans image ni publicité</div>' +
        '<div id="wiki-results"></div>' +
        '<div class="browser-viewport" id="wiki-article">' +
          '<p>Lancez une recherche ou touchez <strong>Article au hasard</strong> pour découvrir un sujet sur votre liseuse Kobo.</p>' +
        '</div>' +
      '</div>';

    els.queryInput = document.getElementById('wiki-query');
    els.status = document.getElementById('wiki-status');
    els.resultsBox = document.getElementById('wiki-results');
    els.articleBox = document.getElementById('wiki-article');
    els.savedBar = document.getElementById('wiki-saved-bar');

    window.KoboOS.bindTap(document.getElementById('wiki-btn-search'), searchWikipedia);
    window.KoboOS.bindTap(document.getElementById('wiki-btn-random'), fetchRandomArticle);
    window.KoboOS.bindTap(document.getElementById('wiki-btn-save'), saveCurrentOffline);

    els.queryInput.addEventListener('keydown', function (evt) {
      if ((evt.keyCode || evt.which) === 13) {
        evt.preventDefault();
        searchWikipedia();
      }
    }, false);

    renderSavedBar();
    if (state.lastTitle && state.lastExtract) {
      displayArticle(state.lastTitle, state.lastExtract);
    }
  }

  window.KoboOS.registerApp({
    id: 'wiki',
    title: 'Wikipédia E-Ink',
    shortTitle: 'Wiki',
    icon: 'W',
    inDock: false,
    init: initWiki
  });
})(window, document);
