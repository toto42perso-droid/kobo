/* Dashboard autonome : horloge de Paris, API publiques directes et cache. ES5. */
(function (window, document) {
  'use strict';
  var els = {};
  var state = { weather: null, btc: null, time: null, weatherAt: 0, btcAt: 0, timeAt: 0 };
  var requests = [];
  var timer = null;
  var generation = 0;
  var loading = 0;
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
      weather: 'https://api.open-meteo.com/v1/forecast?latitude=45.642&longitude=4.686&current=temperature_2m,precipitation,is_day&daily=sunrise,sunset&timezone=Europe%2FParis&forecast_days=1',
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
    if (timer) { window.clearInterval(timer); timer = null; }
    requests.forEach(function (request) { request.abort(); }); requests = [];
  }
  function init(container) {
    container.setAttribute('data-draft-ignore', 'true');
    var html = '<h1>Dashboard</h1>' +
      '<button class="btn" id="dashboard-refresh" type="button">Actualiser les relevés</button>' +
      '<button class="btn" id="dashboard-vdm" type="button">Ouvrir VDM</button><button class="btn" id="dashboard-ai" type="button">Ouvrir Assistant IA</button>' +
      '<p id="dashboard-status" role="status"></p>';
    var labels = { time: 'Heure de Paris', date: 'Date', temp: 'Température', rain: 'Pluie actuelle', daynight: 'Jour / nuit', sun: 'Lever / coucher', btc: 'Bitcoin en euros', battery: 'Batterie', latency: 'Latence des API', progress: 'Avancement journalier' };
    var id;
    for (id in labels) { if (Object.prototype.hasOwnProperty.call(labels, id)) { html += '<div class="panel"><h2>' + labels[id] + '</h2><p id="dashboard-' + id + '">Indisponible</p></div>'; } }
    container.innerHTML = html + '<p id="dashboard-updated"></p>';
    for (id in labels) { if (Object.prototype.hasOwnProperty.call(labels, id)) { els[id] = document.getElementById('dashboard-' + id); } }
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
    render();
  }
  window.InkOS.registerApp({ id: 'dashboard', title: 'Dashboard', shortTitle: 'Dashboard', icon: 'DB', init: init,
    onShow: function () { stop(); refresh(true); timer = window.setInterval(function () { refresh(false); }, 60000); },
    onHide: stop, onClose: stop, onSave: save });
})(window, document);
