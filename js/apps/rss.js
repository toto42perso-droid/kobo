/* ==========================================================================
   Application 6 : Lecteur RSS / Flux Web léger (XMLHttpRequest) — ES5 STRICT
   Supporte les flux RSS 2.0 et Atom avec proxy CORS configurable, sans images
   lourdes, mise en cache dans localStorage pour lecture hors-ligne sur Kobo.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var DEFAULT_FEEDS = [
    { name: 'Le Monde (À la une)', url: 'https://www.lemonde.fr/rss/une.xml' },
    { name: 'Franceinfo — Titres', url: 'https://www.francetvinfo.fr/titres.rss' },
    { name: 'Hacker News (Frontpage)', url: 'https://hnrss.org/frontpage' }
  ];

  var state = {
    feedUrl: DEFAULT_FEEDS[0].url,
    corsProxy: 'https://api.allorigins.win/raw?url=',
    useProxy: true,
    items: []
  };

  var selectedArticleIndex = -1;
  var cfgOpen = false;
  var els = {};

  function loadRssState() {
    var saved = window.KoboOS.loadJson('rss_state', null);
    if (saved && typeof saved === 'object') {
      state.feedUrl = saved.feedUrl || state.feedUrl;
      state.corsProxy = (typeof saved.corsProxy === 'string') ? saved.corsProxy : state.corsProxy;
      state.useProxy = (typeof saved.useProxy === 'boolean') ? saved.useProxy : true;
      state.items = saved.items || [];
    }
  }

  function saveRssState() {
    window.KoboOS.saveJson('rss_state', state);
  }

  function cleanHtmlText(raw) {
    if (!raw) {
      return '';
    }
    var txt = String(raw);
    txt = txt.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
    txt = txt.replace(/<img[^>]*>/gi, '');
    txt = txt.replace(/<script[\s\S]*?<\/script>/gi, '');
    txt = txt.replace(/<style[\s\S]*?<\/style>/gi, '');
    txt = txt.replace(/<\/(p|div|li|br|h1|h2|h3|h4)>/gi, '\n');
    txt = txt.replace(/<[^>]+>/g, '');
    txt = txt.replace(/&nbsp;/gi, ' ');
    txt = txt.replace(/&amp;/gi, '&');
    txt = txt.replace(/&lt;/gi, '<');
    txt = txt.replace(/&gt;/gi, '>');
    txt = txt.replace(/&quot;/gi, '"');
    txt = txt.replace(/&#39;/gi, '\'');
    txt = txt.replace(/&#8217;/g, '\'');
    txt = txt.replace(/\n{3,}/g, '\n\n');
    return txt.replace(/^\s+|\s+$/g, '');
  }

  function getFirstTagText(parent, tagName) {
    var nodes = parent.getElementsByTagName(tagName);
    if (nodes && nodes.length > 0 && nodes[0].firstChild) {
      return nodes[0].textContent || nodes[0].innerText || '';
    }
    return '';
  }

  function parseXmlFeed(xmlText) {
    var parsedItems = [];
    try {
      var parser = new window.DOMParser();
      var doc = parser.parseFromString(xmlText, 'text/xml');
      var rssItems = doc.getElementsByTagName('item');
      var i;
      var node;
      var title;
      var desc;
      var pubDate;
      var link;

      if (rssItems && rssItems.length > 0) {
        for (i = 0; i < rssItems.length && i < 25; i++) {
          node = rssItems[i];
          title = cleanHtmlText(getFirstTagText(node, 'title')) || 'Article sans titre';
          desc = cleanHtmlText(getFirstTagText(node, 'description') || getFirstTagText(node, 'content:encoded'));
          pubDate = cleanHtmlText(getFirstTagText(node, 'pubDate'));
          link = cleanHtmlText(getFirstTagText(node, 'link'));
          parsedItems.push({
            title: title,
            summary: desc || '(Pas de résumé disponible dans ce flux.)',
            date: pubDate,
            link: link
          });
        }
      } else {
        /* Support Atom <entry> */
        var entries = doc.getElementsByTagName('entry');
        for (i = 0; i < entries.length && i < 25; i++) {
          node = entries[i];
          title = cleanHtmlText(getFirstTagText(node, 'title')) || 'Entrée sans titre';
          desc = cleanHtmlText(getFirstTagText(node, 'summary') || getFirstTagText(node, 'content'));
          pubDate = cleanHtmlText(getFirstTagText(node, 'updated') || getFirstTagText(node, 'published'));
          link = '';
          var linkNodes = node.getElementsByTagName('link');
          if (linkNodes && linkNodes.length > 0) {
            link = linkNodes[0].getAttribute('href') || '';
          }
          parsedItems.push({
            title: title,
            summary: desc || '(Pas de contenu texte.)',
            date: pubDate,
            link: link
          });
        }
      }
    } catch (e) {}
    return parsedItems;
  }

  function fetchFeed() {
    var targetUrl = state.feedUrl.replace(/^\s+|\s+$/g, '');
    if (!targetUrl) {
      return;
    }
    var finalUrl = state.useProxy && state.corsProxy
      ? (state.corsProxy + encodeURIComponent(targetUrl))
      : targetUrl;

    els.status.innerHTML = 'Chargement XHR du flux : ' + window.KoboOS.escapeHtml(targetUrl) + ' ...';

    var xhr = new window.XMLHttpRequest();
    try {
      xhr.open('GET', finalUrl, true);
      xhr.timeout = 25000;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) {
          return;
        }
        if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
          var items = parseXmlFeed(xhr.responseText);
          if (items.length > 0) {
            state.items = items;
            selectedArticleIndex = -1;
            saveRssState();
            els.status.innerHTML = items.length + ' articles chargés et mis en cache.';
            renderFeedView();
          } else {
            els.status.innerHTML = 'Flux reçu mais aucun article XML détecté.';
          }
        } else {
          els.status.innerHTML = 'Échec HTTP ' + xhr.status + ' (vérifiez le proxy CORS ou la connexion Wi-Fi Kobo).';
        }
      };
      xhr.onerror = function () {
        els.status.innerHTML = 'Erreur réseau / CORS lors de la récupération du flux.';
      };
      xhr.ontimeout = function () {
        els.status.innerHTML = 'Délai dépassé (25s).';
      };
      xhr.send(null);
    } catch (err) {
      els.status.innerHTML = 'Erreur XHR : ' + String(err);
    }
  }

  function renderFeedView() {
    if (selectedArticleIndex >= 0 && state.items[selectedArticleIndex]) {
      var art = state.items[selectedArticleIndex];
      els.listBox.style.display = 'none';
      els.articleBox.style.display = 'block';
      els.articleBox.innerHTML =
        '<div class="panel">' +
          '<button type="button" class="btn" id="rss-btn-back">&laquo; Retour à la liste</button>' +
          '<h2 style="margin-top:12px;">' + window.KoboOS.escapeHtml(art.title) + '</h2>' +
          '<div class="rss-item-meta" style="margin-bottom:14px;">' +
            window.KoboOS.escapeHtml(art.date || '') +
            (art.link ? ' · ' + window.KoboOS.escapeHtml(art.link) : '') +
          '</div>' +
          '<div class="rss-article-body">' + window.KoboOS.escapeHtml(art.summary) + '</div>' +
        '</div>';
      window.KoboOS.bindTap(document.getElementById('rss-btn-back'), function () {
        selectedArticleIndex = -1;
        renderFeedView();
      });
      return;
    }

    els.articleBox.style.display = 'none';
    els.listBox.style.display = 'block';
    els.listBox.innerHTML = '';

    if (!state.items || state.items.length === 0) {
      els.listBox.innerHTML =
        '<div class="panel">' +
          'Aucun article en cache. Appuyez sur <strong>Actualiser le flux</strong> pour télécharger les derniers titres sans images lourdes.' +
        '</div>';
      return;
    }

    var i;
    for (i = 0; i < state.items.length; i++) {
      (function (idx) {
        var it = state.items[idx];
        var card = document.createElement('div');
        card.className = 'rss-item';
        var snippet = it.summary.length > 180 ? (it.summary.substring(0, 180) + '...') : it.summary;
        card.innerHTML =
          '<div class="rss-item-title">' + (idx + 1) + '. ' + window.KoboOS.escapeHtml(it.title) + '</div>' +
          (it.date ? '<div class="rss-item-meta">' + window.KoboOS.escapeHtml(it.date) + '</div>' : '') +
          '<div style="margin-top:6px;">' + window.KoboOS.escapeHtml(snippet) + '</div>';
        window.KoboOS.bindTap(card, function () {
          selectedArticleIndex = idx;
          renderFeedView();
        });
        els.listBox.appendChild(card);
      })(i);
    }
  }

  function initRss(container) {
    loadRssState();

    var presetBtns = '';
    var i;
    for (i = 0; i < DEFAULT_FEEDS.length; i++) {
      presetBtns += '<button type="button" class="btn btn-subtle rss-preset-btn" data-url="' +
        window.KoboOS.escapeHtml(DEFAULT_FEEDS[i].url) + '">' +
        window.KoboOS.escapeHtml(DEFAULT_FEEDS[i].name) + '</button>';
    }

    container.innerHTML =
      '<div>' +
        '<div class="toolbar">' +
          '<button type="button" class="btn btn-primary" id="rss-btn-refresh">Actualiser le flux</button>' +
          '<button type="button" class="btn" id="rss-btn-cfg">Source &amp; Proxy CORS</button>' +
        '</div>' +

        '<div id="rss-cfg-panel" class="panel" style="display:none;">' +
          '<div class="panel-header">' +
            '<span>Configuration Flux RSS / Atom</span>' +
            '<button type="button" class="btn btn-primary" id="rss-btn-save">Appliquer</button>' +
          '</div>' +
          '<div>' + presetBtns + '</div>' +
          '<label class="field-label">URL du flux XML (RSS ou Atom) :</label>' +
          '<input type="text" id="rss-input-url" value="' + window.KoboOS.escapeHtml(state.feedUrl) + '">' +
          '<label class="field-label">Préfixe Proxy CORS :</label>' +
          '<input type="text" id="rss-input-proxy" value="' + window.KoboOS.escapeHtml(state.corsProxy) + '">' +
          '<div style="margin-top:10px;">' +
            '<button type="button" class="btn" id="rss-btn-toggle-proxy">Proxy CORS : ' + (state.useProxy ? 'ACTIVÉ' : 'DÉSACTIVÉ') + '</button>' +
          '</div>' +
        '</div>' +

        '<div class="status-strip" id="rss-status">Flux actif : ' + window.KoboOS.escapeHtml(state.feedUrl) + '</div>' +
        '<div id="rss-list-box"></div>' +
        '<div id="rss-article-box" style="display:none;"></div>' +
      '</div>';

    els.cfgPanel = document.getElementById('rss-cfg-panel');
    els.inputUrl = document.getElementById('rss-input-url');
    els.inputProxy = document.getElementById('rss-input-proxy');
    els.toggleProxyBtn = document.getElementById('rss-btn-toggle-proxy');
    els.status = document.getElementById('rss-status');
    els.listBox = document.getElementById('rss-list-box');
    els.articleBox = document.getElementById('rss-article-box');

    window.KoboOS.bindTap(document.getElementById('rss-btn-refresh'), fetchFeed);
    window.KoboOS.bindTap(document.getElementById('rss-btn-cfg'), function () {
      cfgOpen = !cfgOpen;
      els.cfgPanel.style.display = cfgOpen ? 'block' : 'none';
    });
    window.KoboOS.bindTap(els.toggleProxyBtn, function () {
      state.useProxy = !state.useProxy;
      els.toggleProxyBtn.innerHTML = 'Proxy CORS : ' + (state.useProxy ? 'ACTIVÉ' : 'DÉSACTIVÉ');
      saveRssState();
    });
    window.KoboOS.bindTap(document.getElementById('rss-btn-save'), function () {
      state.feedUrl = els.inputUrl.value.replace(/^\s+|\s+$/g, '') || state.feedUrl;
      state.corsProxy = els.inputProxy.value.replace(/^\s+|\s+$/g, '');
      saveRssState();
      cfgOpen = false;
      els.cfgPanel.style.display = 'none';
      fetchFeed();
    });

    var presets = container.getElementsByClassName('rss-preset-btn');
    for (i = 0; i < presets.length; i++) {
      (function (btn) {
        window.KoboOS.bindTap(btn, function () {
          var u = btn.getAttribute('data-url');
          els.inputUrl.value = u;
          state.feedUrl = u;
          saveRssState();
        });
      })(presets[i]);
    }

    renderFeedView();
  }

  window.KoboOS.registerApp({
    id: 'rss',
    title: 'Lecteur RSS Léger',
    shortTitle: 'RSS',
    icon: '▤',
    init: initRss
  });
})(window, document);
