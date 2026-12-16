/* Actualités Frandroid : copie locale du flux officiel + repli XML via XHR ES5. */
(function (window, document) {
  'use strict';
  var FEED = 'https://www.frandroid.com/feed';
  var state = { items: [], updatedAt: '' };
  var els = {};
  var generation = 0;
  var activeXhr = null;

  function escape(value) { return window.InkOS.escapeHtml(value); }
  function status(text) { els.status.innerHTML = escape(text); }
  function render() {
    els.list.innerHTML = '';
    if (!state.items.length) {
      els.list.innerHTML = '<p>Aucun article en cache. Connectez-vous puis actualisez les actualités.</p>';
    }
    var i;
    for (i = 0; i < state.items.length; i++) {
      (function (article) {
        var card = document.createElement('div');
        card.className = 'rss-item';
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-block';
        btn.appendChild(document.createTextNode(article.title));
        card.appendChild(btn);
        var detail = document.createElement('div');
        detail.style.display = 'none';
        detail.innerHTML = '<p>' + escape(article.date || '') + '</p><p class="rss-article-body">' +
          escape(article.summary || '') + '</p>' +
          (/^https:\/\/(www\.)?frandroid\.com\//i.test(article.link) ?
            '<a class="btn" href="' + escape(article.link) + '">Lire l’article sur Frandroid</a>' : '');
        card.appendChild(detail);
        window.InkOS.bindTap(btn, function () { detail.style.display = detail.style.display === 'none' ? 'block' : 'none'; });
        els.list.appendChild(card);
      })(state.items[i]);
    }
  }

  function text(parent, tag) {
    var node = parent.getElementsByTagName(tag)[0];
    return node ? (node.textContent || node.text || '') : '';
  }

  function parseXml(raw) {
    var doc = new window.DOMParser().parseFromString(raw, 'text/xml');
    var nodes = doc.getElementsByTagName('item');
    var items = [];
    var i;
    for (i = 0; i < nodes.length && i < 40; i++) {
      var link = text(nodes[i], 'link');
      if (!/^https:\/\/(www\.)?frandroid\.com\//i.test(link)) { continue; }
      var box = document.implementation.createHTMLDocument('');
      box.body.innerHTML = text(nodes[i], 'description').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
      items.push({ title: text(nodes[i], 'title'), date: text(nodes[i], 'pubDate'),
        summary: box.body.textContent || box.body.innerText || '', link: link });
    }
    return items;
  }

  function refresh() {
    var ticket = ++generation;
    if (activeXhr) { activeXhr.abort(); }
    status('Actualisation de Frandroid... Copie précédente : ' + (state.updatedAt || 'aucune'));
    var base = window.location.pathname.indexOf('/site/') !== -1 ? '../' : '';
    var urls = [base + 'data/frandroid.json?t=' + new Date().getTime(),
      'https://api.allorigins.win/raw?url=' + encodeURIComponent(FEED),
      'https://corsproxy.io/?url=' + encodeURIComponent(FEED)];
    var attempt = 0;
    function next() {
      if (ticket !== generation) { return; }
      if (attempt >= urls.length) {
        activeXhr = null;
        status('Actualisation impossible. Copie conservée : ' + (state.updatedAt || 'aucune') + '. Vérifiez la connexion.');
        return;
      }
      var isJson = attempt === 0;
      var xhr = new window.XMLHttpRequest();
      activeXhr = xhr;
      var done = false;
      function fail() {
        if (done || ticket !== generation) { return; }
        done = true; next();
      }
      xhr.open('GET', urls[attempt++], true);
      xhr.timeout = 12000;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4 || done || ticket !== generation) { return; }
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            var data = isJson ? JSON.parse(xhr.responseText) :
              { items: parseXml(xhr.responseText), updatedAt: new Date().toISOString() };
            if (!data.items || !data.items.length || !data.updatedAt) { fail(); return; }
            state = { items: data.items, updatedAt: data.updatedAt };
            done = true; activeXhr = null;
            window.InkOS.saveJson('frandroid_news', state);
            render();
            status('Frandroid — ' + state.items.length + ' articles. Copie du flux : ' + state.updatedAt +
              (isJson ? ' (mise à jour périodique, pas en temps réel).' : '.'));
          } catch (e) { fail(); }
        } else { fail(); }
      };
      xhr.onerror = xhr.ontimeout = fail;
      try { xhr.send(null); } catch (e) { fail(); }
    }
    next();
  }

  function init(container) {
    var saved = window.InkOS.loadJson('frandroid_news', null);
    if (saved && saved.items && saved.items.length) { state = saved; }
    container.innerHTML = '<div class="toolbar"><button class="btn" type="button" id="news-refresh">Actualiser Frandroid</button>' +
      '<a class="btn" href="https://www.frandroid.com/">Ouvrir Frandroid</a></div>' +
      '<div class="status-strip" id="news-status"></div>' +
      '<p>Source : flux officiel Frandroid. Copie reconstruite environ chaque heure. En cas d’indisponibilité, essai via des relais publics CORS ; seuls les accès au flux public leur sont transmis.</p>' +
      '<div id="news-list"></div>';
    els.status = document.getElementById('news-status');
    els.list = document.getElementById('news-list');
    window.InkOS.bindTap(document.getElementById('news-refresh'), refresh);
    render();
  }
  window.InkOS.registerApp({ id: 'rss', title: 'Actualités Frandroid', shortTitle: 'Actus', icon: 'F', init: init, onShow: refresh, onClose: function () {
    generation++;
    if (activeXhr) { var xhr = activeXhr; activeXhr = null; xhr.abort(); }
  } });
})(window, document);
