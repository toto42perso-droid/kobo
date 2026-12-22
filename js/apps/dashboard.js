/* Dashboard autonome : horloge de Paris, API publiques directes et cache. ES5. */
(function (window, document) {
  'use strict';
  var els = {};
  var state = { weather: null, btc: null, time: null, weatherAt: 0, btcAt: 0, timeAt: 0 };
  var requests = [];
  var timer = null;
  var generation = 0;
  var loading = 0;
  var cityRequest = null;
  var preferences = window.InkOS.loadJson('dashboard_preferences', {}) || {};
  if (typeof preferences.lat !== 'number' || !isFinite(preferences.lat) || Math.abs(preferences.lat) > 90 || typeof preferences.lon !== 'number' || !isFinite(preferences.lon) || Math.abs(preferences.lon) > 180) { preferences.lat = 45.642; preferences.lon = 4.686; }
  var cells = {};
  function prefSave() { window.InkOS.saveJson('dashboard_preferences', preferences); }
  function layout() {
    var grid = document.getElementById('dashboard-grid'); var pool = document.getElementById('dashboard-pool');
    var row = null; var count = 0; grid.innerHTML = '';
    Object.keys(cells).forEach(function (id) {
      if (preferences.hidden && preferences.hidden.indexOf(id) !== -1) { pool.appendChild(cells[id]); return; }
      if (count % 2 === 0) { row = document.createElement('div'); row.className = 'dashboard-row'; grid.appendChild(row); }
      row.appendChild(cells[id]); count++;
    });
    if (count % 2) { var blank = document.createElement('div'); blank.className = 'dashboard-cell'; blank.setAttribute('aria-hidden', 'true'); row.appendChild(blank); }
  }
  function begin() { stop(); refresh(true); timer = window.setInterval(function () { refresh(false); }, 60000); }
  function number(value) { return typeof value === 'number' && isFinite(value); }
  function save() { return window.InkOS.saveJson('dashboard_state', state); }
  function set(id, value) { if (els[id].textContent !== value) { els[id].textContent = value; } }
  function render() {
    var w = state.weather;
    set('temp', w ? w.temp_c + ' °C' : 'Indisponible');
    set('rain', w ? (w.raining ? 'Oui' : 'Non') : 'Indisponible');
    set('daynight', w && typeof w.is_day === 'boolean' ? (w.is_day ? 'Jour' : 'Nuit') : 'Indisponible');
    set('sun', w && w.sunrise && w.sunset ? w.sunrise.substring(11, 16) + ' / ' + w.sunset.substring(11, 16) : 'Indisponible');
    set('btc', state.btc ? state.btc.price.toFixed(2).replace('.', ',') + ' €' : 'Indisponible');
    set('time', state.time ? state.time.time : 'Indisponible');
    set('date', state.time ? state.time.date : 'Indisponible');
    set('progress', state.time && number(state.time.minutesOfDay) ? Math.floor(state.time.minutesOfDay / 1440 * 100) + ' % · jour ' + state.time.dayOfYear : 'Indisponible');
    set('updated', 'Derniers relevés — heure : ' + (state.timeAt ? new Date(state.timeAt).toLocaleString() : 'aucun') + ' ; météo : ' + (state.weatherAt ? new Date(state.weatherAt).toLocaleString() : 'aucun') +
      ' ; BTC : ' + (state.btcAt ? new Date(state.btcAt).toLocaleString() : 'aucun'));
    var battery = window.navigator.battery || window.navigator.webkitBattery;
    set('battery', battery && number(battery.level) ? Math.round(battery.level * 100) + ' %' + (battery.charging ? ' · En charge' : '') : 'Non exposée par ce navigateur');
  }
  function valid(kind, data) {
    if (!data || typeof data !== 'object') { return null; }
    if (kind === 'weather' && number(data.temp_c) && data.temp_c >= -100 && data.temp_c <= 100 && typeof data.raining === 'boolean') {
      return { temp_c: data.temp_c, raining: data.raining, is_day: typeof data.is_day === 'boolean' ? data.is_day : null,
        sunrise: typeof data.sunrise === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(data.sunrise) ? data.sunrise : '',
        sunset: typeof data.sunset === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(data.sunset) ? data.sunset : '' };
    }
    if (kind === 'btc' && number(data.price) && data.price > 0) { return { price: data.price }; }
    if (kind === 'time' && typeof data.time === 'string' && /^\d\d:\d\d(:\d\d)?$/.test(data.time) &&
        typeof data.date === 'string' && /^\d\d\/\d\d\/\d{4}$/.test(data.date) && data.timeZone === 'Europe/Paris') {
      return { time: data.time.substring(0, 5), date: data.date, timeZone: 'Europe/Paris', minutesOfDay: number(data.minutesOfDay) ? data.minutesOfDay : null,
        dayOfYear: number(data.dayOfYear) ? data.dayOfYear : null };
    }
    return null;
  }
  function pad(value) { return value < 10 ? '0' + value : String(value); }
  function parisTime(date) {
    var year = date.getUTCFullYear();
    var marchSunday = 31 - new Date(Date.UTC(year, 2, 31)).getUTCDay();
    var octoberSunday = 31 - new Date(Date.UTC(year, 9, 31)).getUTCDay();
    var now = date.getTime();
    var summer = now >= Date.UTC(year, 2, marchSunday, 1) && now < Date.UTC(year, 9, octoberSunday, 1);
    var local = new Date(now + (summer ? 7200000 : 3600000));
    var y = local.getUTCFullYear();
    var m = local.getUTCMonth();
    var d = local.getUTCDate();
    return { time: pad(local.getUTCHours()) + ':' + pad(local.getUTCMinutes()),
      date: pad(d) + '/' + pad(m + 1) + '/' + y, timeZone: 'Europe/Paris',
      minutesOfDay: local.getUTCHours() * 60 + local.getUTCMinutes(),
      dayOfYear: Math.floor((Date.UTC(y, m, d) - Date.UTC(y, 0, 1)) / 86400000) + 1 };
  }
  function requestJson(url, callback) {
    var xhr = new window.XMLHttpRequest();
    var ended = false;
    function done(error, data) { if (!ended) { ended = true; callback(error, data); } }
    try {
      xhr.open('GET', url, true); xhr.timeout = 20000;
      xhr.onreadystatechange = function () {
        if (ended || xhr.readyState !== 4 || xhr.status === 0) { return; }
        if (xhr.status < 200 || xhr.status >= 300) { done('HTTP ' + xhr.status); return; }
        var data;
        try { data = JSON.parse(xhr.responseText); } catch (ignore) { done('Réponse illisible'); return; }
        done(null, data);
      };
      xhr.onerror = function () { done('Connexion impossible (réseau, TLS ou CORS)'); };
      xhr.ontimeout = function () { done('Délai dépassé'); };
      xhr.send(null);
    } catch (ignoreSend) { window.setTimeout(function () { done('Connexion indisponible'); }, 0); }
    return { abort: function () { ended = true; xhr.abort(); } };
  }
  function sourceValue(kind, data) {
    if (!data || typeof data !== 'object') { return null; }
    if (kind === 'weather') {
      var current = data.current;
      if (!current || !number(current.precipitation) || current.precipitation < 0 ||
          (current.is_day !== 0 && current.is_day !== 1)) { return null; }
      return valid('weather', { temp_c: current.temperature_2m, raining: current.precipitation > 0,
        is_day: current.is_day === 1, sunrise: data.daily && data.daily.sunrise && data.daily.sunrise[0],
        sunset: data.daily && data.daily.sunset && data.daily.sunset[0] });
    }
    var ticker = data.data;
    if (!ticker || ticker.base !== 'BTC' || ticker.currency !== 'EUR' ||
        typeof ticker.amount !== 'string' || !/^\d+(\.\d+)?$/.test(ticker.amount)) { return null; }
    return valid('btc', { price: Number(ticker.amount) });
  }
  function refresh(force) {
    var date = new Date();
    state.time = parisTime(date); state.timeAt = date.getTime(); save(); render();
    if (loading) { return; }
    var version = generation;
    var now = date.getTime();
    var errors = [];
    var urls = {
      weather: 'https://api.open-meteo.com/v1/forecast?latitude=' + preferences.lat + '&longitude=' + preferences.lon + '&current=temperature_2m,precipitation,is_day&daily=sunrise,sunset&timezone=Europe%2FParis&forecast_days=1',
      btc: 'https://api.coinbase.com/v2/prices/BTC-EUR/spot'
    };
    var kinds = ['weather', 'btc'].filter(function (kind) {
      return force || !state[kind] || now - state[kind + 'At'] >= (kind === 'weather' ? 600000 : 60000) || now < state[kind + 'At'];
    });
    requests = []; loading = kinds.length;
    if (loading) { els.status.textContent = 'Actualisation des relevés…'; }
    kinds.forEach(function (kind) {
      var started = new Date().getTime();
      requests.push(requestJson(urls[kind], function (error, data) {
        if (generation !== version) { return; }
        var value = !error && sourceValue(kind, data);
        if (value) {
          state[kind] = value; state[kind + 'At'] = new Date().getTime();
          set('latency', (new Date().getTime() - started) + ' ms');
          save(); render();
        } else { errors.push((kind === 'weather' ? 'Météo' : 'Bitcoin') + ' : ' + (error || 'Format inattendu')); }
        loading--;
        els.status.textContent = errors.length ? errors.join(' · ') + '. Derniers relevés conservés.' :
          (loading ? 'Actualisation partielle en cours…' : 'Relevés reçus.');
      }));
    });
  }
  function stop() {
    generation++; loading = 0;
    if (cityRequest) { cityRequest.abort(); cityRequest = null; }
    if (timer) { window.clearInterval(timer); timer = null; }
    requests.forEach(function (request) { request.abort(); }); requests = [];
  }
  function init(container) {
    container.setAttribute('data-draft-ignore', 'true');
    var html = '<h1>Dashboard</h1>' +
      '<button class="btn" id="dashboard-refresh" type="button">Actualiser les relevés</button>' +
      '<button class="btn" id="dashboard-vdm" type="button">Ouvrir VDM</button><button class="btn" id="dashboard-ai" type="button">Ouvrir Assistant IA</button>' +
      '<button class="btn" id="dashboard-customize" type="button">Configurer</button>' +
      '<div id="dashboard-options" style="display:none;"><label for="dashboard-city">Ville météo</label><input id="dashboard-city" type="text"><button class="btn" type="button" id="dashboard-city-search">Chercher la ville</button><div id="dashboard-cities"></div><div id="dashboard-blocks"></div><label for="dashboard-shortcut">Raccourci</label><select id="dashboard-shortcut"></select><button class="btn" type="button" id="dashboard-add-shortcut">Ajouter ce raccourci</button><button class="btn" type="button" id="dashboard-reset-shortcuts">Vider les raccourcis</button></div><div id="dashboard-shortcuts"></div>' +
      '<p id="dashboard-status" role="status"></p><div id="dashboard-grid" class="dashboard-grid"></div><div id="dashboard-pool" style="display:none;"></div>';
    var labels = { time: 'Heure de Paris', date: 'Date', temp: 'Température', rain: 'Pluie actuelle', daynight: 'Jour / nuit', sun: 'Lever / coucher', btc: 'Bitcoin en euros', battery: 'Batterie', latency: 'Latence des API', progress: 'Avancement journalier' };
    var id;
    for (id in labels) { if (Object.prototype.hasOwnProperty.call(labels, id)) { html += '<div class="dashboard-cell" id="dashboard-cell-' + id + '"><h2>' + labels[id] + '</h2><p id="dashboard-' + id + '">Indisponible</p></div>'; } }
    container.innerHTML = html + '<p id="dashboard-updated"></p>';
    for (id in labels) { if (Object.prototype.hasOwnProperty.call(labels, id)) { els[id] = document.getElementById('dashboard-' + id); cells[id] = document.getElementById('dashboard-cell-' + id); } }
    els.status = document.getElementById('dashboard-status'); els.updated = document.getElementById('dashboard-updated');
    var stored = window.InkOS.loadJson('dashboard_state', null);
    if (stored && typeof stored === 'object') {
      ['weather', 'btc', 'time'].forEach(function (kind) {
        state[kind] = valid(kind, stored[kind]);
        state[kind + 'At'] = number(stored[kind + 'At']) ? stored[kind + 'At'] : 0;
      });
    }
    window.InkOS.bindTap(document.getElementById('dashboard-refresh'), function () { refresh(true); });
    window.InkOS.bindTap(document.getElementById('dashboard-vdm'), function () { window.InkOS.openApp('vdm'); });
    window.InkOS.bindTap(document.getElementById('dashboard-ai'), function () { window.InkOS.openApp('ai'); });
    var options = document.getElementById('dashboard-options');
    window.InkOS.bindTap(document.getElementById('dashboard-customize'), function () { options.style.display = options.style.display === 'none' ? 'block' : 'none'; });
    preferences.hidden = preferences.hidden instanceof Array ? preferences.hidden : [];
    Object.keys(labels).forEach(function (key) {
      var label = document.createElement('label'); label.className = 'option-toggle';
      var checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.checked = preferences.hidden.indexOf(key) === -1;
      checkbox.onchange = function () { preferences.hidden = preferences.hidden.filter(function (id) { return id !== key; }); if (!checkbox.checked) { preferences.hidden.push(key); } prefSave(); layout(); };
      label.appendChild(checkbox); label.appendChild(document.createTextNode(labels[key])); document.getElementById('dashboard-blocks').appendChild(label);
    });
    var select = document.getElementById('dashboard-shortcut');
    window.InkOS.getRegisteredApps().forEach(function (app) { if (app.id !== 'home' && app.id !== 'dashboard') { var option = document.createElement('option'); option.value = app.id; option.textContent = app.shortTitle; select.appendChild(option); } });
    function shortcuts() {
      var area = document.getElementById('dashboard-shortcuts'); area.innerHTML = '';
      (preferences.shortcuts instanceof Array ? preferences.shortcuts : []).forEach(function (id) {
        var app = window.InkOS.getRegisteredApps().filter(function (a) { return a.id === id; })[0]; if (!app) { return; }
        var b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.textContent = app.shortTitle; window.InkOS.bindTap(b, function () { window.InkOS.openApp(id); }); area.appendChild(b);
      });
    }
    window.InkOS.bindTap(document.getElementById('dashboard-add-shortcut'), function () { preferences.shortcuts = preferences.shortcuts instanceof Array ? preferences.shortcuts : []; if (select.value && preferences.shortcuts.indexOf(select.value) < 0) { preferences.shortcuts.push(select.value); prefSave(); shortcuts(); } });
    window.InkOS.bindTap(document.getElementById('dashboard-reset-shortcuts'), function () { preferences.shortcuts = []; prefSave(); shortcuts(); });
    window.InkOS.bindTap(document.getElementById('dashboard-city-search'), function () {
      if (cityRequest) { cityRequest.abort(); }
      var city = document.getElementById('dashboard-city').value.replace(/^\s+|\s+$/g, ''); if (!city) { return; }
      var version = generation;
      cityRequest = requestJson('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=5&language=fr&format=json', function (error, data) {
        if (version !== generation) { return; } cityRequest = null;
        var area = document.getElementById('dashboard-cities'); area.innerHTML = '';
        if (error) { els.status.textContent = error; return; }
        (data && data.results instanceof Array ? data.results : []).forEach(function (place) {
          if (!place || !number(place.latitude) || !number(place.longitude) || Math.abs(place.latitude) > 90 || Math.abs(place.longitude) > 180) { return; }
          var b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = String(place.name || '') + ' · ' + String(place.country || '');
          window.InkOS.bindTap(b, function () { preferences.lat = place.latitude; preferences.lon = place.longitude; preferences.city = place.name; prefSave(); state.weather = null; state.weatherAt = 0; area.innerHTML = ''; begin(); }); area.appendChild(b);
        });
        if (!area.childNodes.length) { els.status.textContent = 'Aucune ville trouvée.'; }
      });
    });
    document.getElementById('dashboard-city').value = typeof preferences.city === 'string' ? preferences.city : '';
    layout(); shortcuts(); render();
  }
  window.InkOS.registerApp({ id: 'dashboard', title: 'Dashboard', shortTitle: 'Dashboard', icon: 'DB', init: init,
    onShow: begin,
    onHide: stop, onClose: stop, onSave: save });
})(window, document);
