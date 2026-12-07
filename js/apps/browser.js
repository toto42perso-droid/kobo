/* ==========================================================================
   Application : Navigateur Web Texte E-Ink (sans Iframe, via XHR) — ES5 STRICT
   Nettoie le HTML lourd (scripts, styles, images, pubs), résout les liens
   relatifs, gère l'historique Précédent/Suivant, les Favoris et la Recherche.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var DEFAULT_BOOKMARKS = [
    { title: 'NPR Text-Only', url: 'https://text.npr.org/' },
    { title: 'CNN Lite', url: 'https://lite.cnn.com/' },
    { title: 'Hacker News', url: 'https://news.ycombinator.com/' },
    { title: 'Wikipédia FR', url: 'https://fr.m.wikipedia.org/wiki/Wikip%C3%A9dia:Accueil_principal' }
  ];

  var state = {
    currentUrl: 'https://text.npr.org/',
    corsProxy: 'https://api.allorigins.win/raw?url=',
    useProxy: true,
    bookmarks: DEFAULT_BOOKMARKS.slice(0),
    history: [],
    historyIndex: -1
  };

  var activeXhr = null;
  var bookmarksOpen = false;
  var els = {};

  function loadBrowserState() {
    var saved = window.KoboOS.loadJson('browser_state', null);
    if (saved && typeof saved === 'object') {
      state.currentUrl = saved.currentUrl || state.currentUrl;
      state.corsProxy = (typeof saved.corsProxy === 'string') ? saved.corsProxy : state.corsProxy;
      state.useProxy = (typeof saved.useProxy === 'boolean') ? saved.useProxy : true;
      state.bookmarks = (saved.bookmarks && saved.bookmarks.length) ? saved.bookmarks : DEFAULT_BOOKMARKS.slice(0);
    }
  }

  function saveBrowserState() {
    window.KoboOS.saveJson('browser_state', {
      currentUrl: state.currentUrl,
      corsProxy: state.corsProxy,
      useProxy: state.useProxy,
      bookmarks: state.bookmarks
    });
  }

  function normalizeInputToUrl(input) {
    var raw = String(input || '').replace(/^\s+|\s+$/g, '');
    if (!raw) {
      return '';
    }
    /* Si contient des espaces ou pas de point, recherche DuckDuckGo HTML Lite */
    if (raw.indexOf(' ') !== -1 || raw.indexOf('.') === -1) {
      return 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(raw);
    }
    if (raw.indexOf('http://') !== 0 && raw.indexOf('https://') !== 0) {
      return 'https://' + raw;
    }
    return raw;
  }

  function resolveRelativeUrl(baseUrl, href) {
    if (!href) {
      return '';
    }
    var h = String(href).replace(/^\s+|\s+$/g, '');
    if (!h || h.indexOf('javascript:') === 0 || h.indexOf('mailto:') === 0 || h.charAt(0) === '#') {
      return '';
    }
    if (h.indexOf('http://') === 0 || h.indexOf('https://') === 0) {
      return h;
    }
    var m = String(baseUrl).match(/^(https?:\/\/[^\/]+)(\/[^?#]*)?/i);
    if (!m) {
      return h;
    }
    var origin = m[1];
    var path = m[2] || '/';
    if (h.indexOf('//') === 0) {
      return 'https:' + h;
    }
    if (h.charAt(0) === '/') {
      return origin + h;
    }
    var lastSlash = path.lastIndexOf('/');
    var dir = lastSlash >= 0 ? path.substring(0, lastSlash + 1) : '/';
    return origin + dir + h;
  }

  function decodeEntities(txt) {
    return String(txt || '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, '\'')
      .replace(/&#x27;/gi, '\'')
      .replace(/&rsquo;/gi, '\'')
      .replace(/&ldquo;|&rdquo;/gi, '"')
      .replace(/&mdash;|&ndash;/gi, ' — ');
  }

  function renderHtmlInReaderMode(rawHtml, baseUrl) {
    if (!els.viewport) {
      return;
    }
    els.viewport.innerHTML = '';

    var parser = new window.DOMParser();
    var doc = parser.parseFromString(rawHtml, 'text/html');

    /* Retirer les éléments bruyants ou dangereux */
    var noisyTags = ['script', 'style', 'noscript', 'svg', 'img', 'picture', 'video', 'audio', 'iframe', 'canvas', 'form', 'nav', 'footer'];
    var t;
    var nodes;
    var k;
    for (t = 0; t < noisyTags.length; t++) {
      nodes = doc.getElementsByTagName(noisyTags[t]);
      for (k = nodes.length - 1; k >= 0; k--) {
        if (nodes[k] && nodes[k].parentNode) {
          nodes[k].parentNode.removeChild(nodes[k]);
        }
      }
    }

    var pageTitle = '';
    var titleNodes = doc.getElementsByTagName('title');
    if (titleNodes && titleNodes.length > 0) {
      pageTitle = (titleNodes[0].textContent || titleNodes[0].innerText || '').replace(/^\s+|\s+$/g, '');
    }

    var root = doc.getElementsByTagName('main')[0] ||
               doc.getElementsByTagName('article')[0] ||
               doc.body ||
               doc.documentElement;

    var container = document.createElement('div');

    if (pageTitle) {
      var titleHeader = document.createElement('h2');
      titleHeader.style.borderBottom = '3px solid #000000';
      titleHeader.style.paddingBottom = '8px';
      titleHeader.style.marginTop = '0';
      titleHeader.appendChild(document.createTextNode(pageTitle));
      container.appendChild(titleHeader);
    }

    var blockCount = 0;
    var maxBlocks = 220;

    function walk(node, targetParent) {
      if (!node || blockCount > maxBlocks) {
        return;
      }
      if (node.nodeType === 3) {
        var text = node.nodeValue.replace(/\s+/g, ' ');
        if (text && text !== ' ') {
          targetParent.appendChild(document.createTextNode(text));
        }
        return;
      }
      if (node.nodeType !== 1) {
        return;
      }

      var tag = node.tagName.toLowerCase();
      var el = null;

      if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
        blockCount++;
        el = document.createElement(tag === 'h1' ? 'h2' : 'h3');
        el.style.margin = '16px 0 8px 0';
        targetParent.appendChild(el);
        walkChildren(node, el);
        return;
      }

      if (tag === 'p' || tag === 'li' || tag === 'blockquote' || tag === 'pre') {
        var innerTxt = (node.textContent || '').replace(/\s+/g, '');
        if (!innerTxt) {
          return;
        }
        blockCount++;
        el = document.createElement(tag === 'li' ? 'p' : tag);
        el.style.margin = '0 0 12px 0';
        if (tag === 'li') {
          el.appendChild(document.createTextNode('• '));
        }
        if (tag === 'blockquote') {
          el.style.borderLeft = '4px solid #000000';
          el.style.paddingLeft = '12px';
        }
        targetParent.appendChild(el);
        walkChildren(node, el);
        return;
      }

      if (tag === 'a') {
        var linkText = (node.textContent || '').replace(/^\s+|\s+$/g, '');
        var resolved = resolveRelativeUrl(baseUrl, node.getAttribute('href'));
        /* Décoder les redirections DuckDuckGo uddg= */
        if (resolved.indexOf('uddg=') !== -1) {
          var uddgMatch = resolved.match(/[?&]uddg=([^&]+)/);
          if (uddgMatch && uddgMatch[1]) {
            try { resolved = decodeURIComponent(uddgMatch[1]); } catch (e1) {}
          }
        }
        if (linkText && resolved) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'browser-link-btn';
          btn.appendChild(document.createTextNode(linkText.length > 90 ? (linkText.substring(0, 90) + '...') : linkText));
          (function (targetHref) {
            window.KoboOS.bindTap(btn, function () {
              navigateTo(targetHref, true);
            });
          })(resolved);
          targetParent.appendChild(btn);
        } else if (linkText) {
          targetParent.appendChild(document.createTextNode(linkText));
        }
        return;
      }

      if (tag === 'br') {
        targetParent.appendChild(document.createElement('br'));
        return;
      }

      walkChildren(node, targetParent);
    }

    function walkChildren(parentNode, targetParent) {
      var children = parentNode.childNodes;
      var c;
      for (c = 0; c < children.length; c++) {
        if (blockCount > maxBlocks) {
          break;
        }
        walk(children[c], targetParent);
      }
    }

    walkChildren(root, container);

    if (blockCount === 0) {
      var fallback = decodeEntities(rawHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).substring(0, 8000);
      var p = document.createElement('p');
      p.appendChild(document.createTextNode(fallback || '(Page vide ou entièrement générée par JavaScript moderne.)'));
      container.appendChild(p);
    }

    els.viewport.appendChild(container);
    els.viewport.scrollTop = 0;
  }

  function navigateTo(rawTarget, pushHistory) {
    var url = normalizeInputToUrl(rawTarget);
    if (!url) {
      return;
    }

    if (activeXhr) {
      try { activeXhr.abort(); } catch (e) {}
      activeXhr = null;
    }

    state.currentUrl = url;
    els.urlInput.value = url;
    saveBrowserState();

    if (pushHistory) {
      if (state.historyIndex < state.history.length - 1) {
        state.history = state.history.slice(0, state.historyIndex + 1);
      }
      state.history.push(url);
      state.historyIndex = state.history.length - 1;
    }

    var requestUrl = (state.useProxy && state.corsProxy)
      ? (state.corsProxy + encodeURIComponent(url))
      : url;

    els.status.innerHTML = 'Chargement E-Ink : ' + window.KoboOS.escapeHtml(url) + ' ...';

    var xhr = new window.XMLHttpRequest();
    activeXhr = xhr;
    try {
      xhr.open('GET', requestUrl, true);
      xhr.timeout = 25000;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) {
          return;
        }
        activeXhr = null;
        if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
          els.status.innerHTML = 'Page chargée (Mode Lecture Texte E-Ink) — ' + window.KoboOS.escapeHtml(url);
          renderHtmlInReaderMode(xhr.responseText, url);
        } else {
          els.status.innerHTML = 'Erreur HTTP ' + xhr.status + ' sur ' + window.KoboOS.escapeHtml(url);
          els.viewport.innerHTML =
            '<p><strong>Impossible de charger cette page (HTTP ' + xhr.status + ').</strong></p>' +
            '<p>Vérifiez votre connexion Wi-Fi Kobo ou activez/changez le proxy CORS dans Favoris &amp; Proxy.</p>' +
            '<p><a href="' + window.KoboOS.escapeHtml(url) + '" target="_blank" rel="noopener">Ouvrir directement dans l\'onglet natif Kobo &raquo;</a></p>';
        }
      };
      xhr.onerror = function () {
        activeXhr = null;
        els.status.innerHTML = 'Erreur réseau / CORS.';
        els.viewport.innerHTML =
          '<p><strong>Blocage CORS ou erreur réseau.</strong></p>' +
          '<p><a href="' + window.KoboOS.escapeHtml(url) + '" target="_blank" rel="noopener">Ouvrir l\'URL directement hors du mode lecteur &raquo;</a></p>';
      };
      xhr.ontimeout = function () {
        activeXhr = null;
        els.status.innerHTML = 'Délai dépassé (25s).';
      };
      xhr.send(null);
    } catch (err) {
      activeXhr = null;
      els.status.innerHTML = 'Exception XHR : ' + String(err);
    }
  }

  function renderBookmarks() {
    if (!els.bmList) {
      return;
    }
    els.bmList.innerHTML = '';
    var i;
    for (i = 0; i < state.bookmarks.length; i++) {
      (function (idx) {
        var bm = state.bookmarks[idx];
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-subtle';
        btn.innerHTML = '★ ' + window.KoboOS.escapeHtml(bm.title);
        window.KoboOS.bindTap(btn, function () {
          bookmarksOpen = false;
          els.bmPanel.style.display = 'none';
          navigateTo(bm.url, true);
        });
        els.bmList.appendChild(btn);
      })(i);
    }
  }

  function initBrowser(container) {
    loadBrowserState();

    container.innerHTML =
      '<div>' +
        '<div class="browser-bar">' +
          '<button type="button" class="btn" id="brw-btn-back" title="Précédent">&laquo;</button>' +
          '<button type="button" class="btn" id="brw-btn-fwd" title="Suivant">&raquo;</button>' +
          '<input type="text" id="brw-url-input" class="browser-url-input" value="' + window.KoboOS.escapeHtml(state.currentUrl) + '" placeholder="URL (https://...) ou recherche Web...">' +
          '<button type="button" class="btn btn-primary" id="brw-btn-go">Aller</button>' +
          '<button type="button" class="btn" id="brw-btn-bm">★ Favoris</button>' +
        '</div>' +

        '<div id="brw-bm-panel" class="panel" style="display:none;">' +
          '<div class="panel-header">' +
            '<span>Favoris E-Ink &amp; Proxy Lecture</span>' +
            '<button type="button" class="btn" id="brw-btn-add-bm">+ Ajouter la page actuelle</button>' +
          '</div>' +
          '<div id="brw-bm-list" class="toolbar"></div>' +
          '<label class="field-label">Proxy CORS pour extraction HTML :</label>' +
          '<input type="text" id="brw-proxy-input" value="' + window.KoboOS.escapeHtml(state.corsProxy) + '">' +
          '<div class="toolbar" style="margin-top:8px;margin-bottom:0;">' +
            '<button type="button" class="btn" id="brw-btn-toggle-proxy">Proxy : ' + (state.useProxy ? 'ACTIVÉ' : 'DÉSACTIVÉ') + '</button>' +
            '<button type="button" class="btn btn-primary" id="brw-btn-save-proxy">Enregistrer Proxy</button>' +
          '</div>' +
        '</div>' +

        '<div class="status-strip" id="brw-status">Saisissez une adresse Web ou un mot-clé puis appuyez sur Aller (ou choisissez un ★ Favori).</div>' +
        '<div class="browser-viewport" id="brw-viewport">' +
          '<h3>Navigateur Web Texte E-Ink</h3>' +
          '<p>Conçu sans <code>&lt;iframe&gt;</code> pour contourner les blocages X-Frame-Options et alléger le processeur ARMv7 de votre Kobo :</p>' +
          '<p>• Convertit toute page Web en texte net Noir &amp; Blanc à fort contraste.<br>' +
          '• Supprime automatiquement images lourdes, vidéos, traqueurs et publicités.<br>' +
          '• Permet aussi de lancer une recherche Web en tapant simplement des mots-clés dans la barre d\'adresse.</p>' +
        '</div>' +
      '</div>';

    els.urlInput = document.getElementById('brw-url-input');
    els.bmPanel = document.getElementById('brw-bm-panel');
    els.bmList = document.getElementById('brw-bm-list');
    els.proxyInput = document.getElementById('brw-proxy-input');
    els.toggleProxyBtn = document.getElementById('brw-btn-toggle-proxy');
    els.status = document.getElementById('brw-status');
    els.viewport = document.getElementById('brw-viewport');

    window.KoboOS.bindTap(document.getElementById('brw-btn-go'), function () {
      navigateTo(els.urlInput.value, true);
    });

    els.urlInput.addEventListener('keydown', function (evt) {
      var code = evt.keyCode || evt.which;
      if (code === 13) {
        evt.preventDefault();
        navigateTo(els.urlInput.value, true);
      }
    }, false);

    window.KoboOS.bindTap(document.getElementById('brw-btn-back'), function () {
      if (state.historyIndex > 0) {
        state.historyIndex -= 1;
        navigateTo(state.history[state.historyIndex], false);
      }
    });

    window.KoboOS.bindTap(document.getElementById('brw-btn-fwd'), function () {
      if (state.historyIndex < state.history.length - 1) {
        state.historyIndex += 1;
        navigateTo(state.history[state.historyIndex], false);
      }
    });

    window.KoboOS.bindTap(document.getElementById('brw-btn-bm'), function () {
      bookmarksOpen = !bookmarksOpen;
      els.bmPanel.style.display = bookmarksOpen ? 'block' : 'none';
    });

    window.KoboOS.bindTap(document.getElementById('brw-btn-add-bm'), function () {
      var u = els.urlInput.value.replace(/^\s+|\s+$/g, '');
      if (!u) {
        return;
      }
      var shortHost = u.replace(/^https?:\/\//i, '').substring(0, 28);
      state.bookmarks.push({ title: shortHost, url: u });
      saveBrowserState();
      renderBookmarks();
    });

    window.KoboOS.bindTap(els.toggleProxyBtn, function () {
      state.useProxy = !state.useProxy;
      els.toggleProxyBtn.innerHTML = 'Proxy : ' + (state.useProxy ? 'ACTIVÉ' : 'DÉSACTIVÉ');
      saveBrowserState();
    });

    window.KoboOS.bindTap(document.getElementById('brw-btn-save-proxy'), function () {
      state.corsProxy = els.proxyInput.value.replace(/^\s+|\s+$/g, '');
      saveBrowserState();
      bookmarksOpen = false;
      els.bmPanel.style.display = 'none';
    });

    renderBookmarks();
  }

  window.KoboOS.registerApp({
    id: 'browser',
    title: 'Navigateur Web E-Ink',
    shortTitle: 'Web',
    icon: '🌐',
    inDock: true,
    init: initBrowser
  });
})(window, document);
