/* Lecture VDM : textes sûrs, pagination explicite et cache local, ES5. */
(function (window, document) {
  'use strict';
  var els = {};
  var request = null;
  var flags = window.InkOS.loadJson('vdm_flags', {}) || {};
  flags.favorites = flags.favorites instanceof Array ? flags.favorites : []; flags.read = flags.read instanceof Array ? flags.read : [];
  var unreadOnly = false;
  var state = { query: '', draft: '', items: [], savedAt: 0 };
  function save() { return window.InkOS.saveJson('vdm_state', state); }
  function sourceUrl(value) {
    return typeof value === 'string' && /^https:\/\/www\.viedemerde\.fr\/article\/[A-Za-z0-9_./%~-]+$/.test(value) ? value : '';
  }
  function clean(items) {
    var result = [];
    var seen = {};
    var i;
    for (i = 0; items instanceof Array && i < items.length; i++) {
      var item = items[i];
      if (!item || typeof item.text !== 'string' || !item.text || item.text.length > 20000 || seen['t:' + item.text]) { continue; }
      seen['t:' + item.text] = true;
      result.push({ text: item.text, url: sourceUrl(item.url) });
    }
    return result;
  }
  function render() {
    els.list.innerHTML = '';
    var i;
    for (i = 0; i < state.items.length; i++) {
      if (unreadOnly && flags.read.indexOf(state.items[i].text) !== -1) { continue; }
      var article = document.createElement('article'); article.className = 'panel';
      var text = document.createElement('p'); text.textContent = state.items[i].text; article.appendChild(text);
      if (state.items[i].url) {
        var link = document.createElement('a'); link.className = 'btn'; link.textContent = 'Lire la source';
        link.href = state.items[i].url; link.target = '_blank'; link.rel = 'noopener noreferrer'; article.appendChild(link);
      }
      (function (item, target) {
        ['favorites', 'read'].forEach(function (kind) {
          var b = document.createElement('button'); b.type = 'button'; b.className = 'btn';
          b.textContent = kind === 'favorites' ? (flags[kind].indexOf(item.text) < 0 ? 'Ajouter aux favoris' : 'Retirer des favoris') : (flags[kind].indexOf(item.text) < 0 ? 'Marquer déjà lu' : 'Marquer non lu');
          window.InkOS.bindTap(b, function () { var at = flags[kind].indexOf(item.text); if (at < 0) { flags[kind].push(item.text); } else { flags[kind].splice(at, 1); } window.InkOS.saveJson('vdm_flags', flags); render(); }); target.appendChild(b);
        });
      })(state.items[i], article);
      els.list.appendChild(article);
    }
    els.summary.textContent = state.items.length + ' VDM conservée(s)' + (state.query ? ' pour « ' + state.query + ' »' : '') +
      (state.savedAt ? ' · Dernier chargement : ' + new Date(state.savedAt).toLocaleString() : '');
  }
  function stop() { if (request) { request.abort(); request = null; } }
  function load(query, append) {
    stop();
    els.status.textContent = query ? 'Recherche aléatoire en cours ; aucun résultat garanti pour ce mot…' : 'Chargement de VDM…';
    request = window.InkWorkers.request('vdm', 'GET', '/api' + (query ? '?q=' + encodeURIComponent(query) : ''), null, function (error, data) {
      request = null;
      if (error) { els.status.textContent = error; return; }
      if (!(data.vdms instanceof Array)) { els.status.textContent = 'Format VDM inattendu. Textes précédents conservés.'; return; }
      var incoming = clean(data.vdms);
      state.items = clean((append && state.query === query ? state.items : []).concat(incoming));
      state.query = query; state.savedAt = new Date().getTime(); save(); render();
      els.status.textContent = incoming.length ? 'Chargement terminé. Doublons retirés.' : 'Aucune VDM trouvée dans ce lot. Vous pouvez réessayer.';
    });
  }
  function init(container) {
    container.setAttribute('data-draft-ignore', 'true');
    container.innerHTML = '<h1>VDM</h1>' +
      '<label for="vdm-query">Chercher un mot (échantillonnage aléatoire, pas une recherche exhaustive)</label><input id="vdm-query" type="text" maxlength="100">' +
      '<button class="btn" id="vdm-search" type="button">Rechercher</button><button class="btn" id="vdm-random" type="button">Nouveau lot aléatoire</button>' +
      '<button class="btn" id="vdm-unread" type="button" aria-pressed="false">Masquer les déjà lus</button><button class="btn" id="vdm-more" type="button">Charger la suite</button><button class="btn" id="vdm-stop" type="button">Arrêter</button>' +
      '<p id="vdm-status" role="status"></p><p id="vdm-summary"></p><div id="vdm-list"></div>';
    ['query', 'status', 'summary', 'list'].forEach(function (id) { els[id] = document.getElementById('vdm-' + id); });
    var stored = window.InkOS.loadJson('vdm_state', null);
    if (stored && typeof stored === 'object') {
      state.query = typeof stored.query === 'string' ? stored.query.substring(0, 100) : '';
      state.draft = typeof stored.draft === 'string' ? stored.draft.substring(0, 100) : state.query;
      state.items = clean(stored.items); state.savedAt = typeof stored.savedAt === 'number' ? stored.savedAt : 0;
    }
    els.query.value = state.draft;
    els.query.addEventListener('input', function () { state.draft = els.query.value; save(); }, false);
    window.InkOS.bindTap(document.getElementById('vdm-unread'), function () { unreadOnly = !unreadOnly; document.getElementById('vdm-unread').setAttribute('aria-pressed', unreadOnly ? 'true' : 'false'); render(); });
    window.InkOS.bindTap(document.getElementById('vdm-search'), function () { load(els.query.value.replace(/^\s+|\s+$/g, ''), false); });
    window.InkOS.bindTap(document.getElementById('vdm-random'), function () { load('', false); });
    window.InkOS.bindTap(document.getElementById('vdm-more'), function () { load(state.query, true); });
    window.InkOS.bindTap(document.getElementById('vdm-stop'), function () { stop(); els.status.textContent = 'Chargement arrêté.'; });
    render();
  }
  window.InkOS.registerApp({ id: 'vdm', title: 'VDM', shortTitle: 'VDM', icon: 'VDM', init: init,
    onShow: function () { if (!state.items.length && !request) { load(state.query, false); } },
    onHide: stop, onClose: stop, onSave: save });
})(window, document);
