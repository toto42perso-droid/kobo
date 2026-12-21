/* Dashboard personnel : Worker distant, cache et rythmes E-Ink. ES5. */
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
  function refresh(force) {
    if (loading) { return; }
    var version = generation;
    var now = new Date().getTime();
    var errors = [];
    var kinds = ['time', 'weather', 'btc'];
    requests = []; loading = 0;
    kinds.forEach(function (kind) {
      var age = kind === 'weather' ? 600000 : 60000;
      if (!force && now - state[kind + 'At'] < age) { return; }
      loading++;
      var started = new Date().getTime();
      requests.push(window.InkWorkers.request('dashboard', 'GET', '/' + kind, null, function (error, data) {
        if (generation !== version) { return; }
        var value = !error && valid(kind, data);
        if (value) {
          state[kind] = value; state[kind + 'At'] = new Date().getTime();
          if (kind === 'time') { set('latency', (new Date().getTime() - started) + ' ms (requête complète, pas un ping réseau)'); }
          save(); render();
        } else { errors.push(kind + ' : ' + (error || 'Format inattendu. Installez le Worker Dashboard adapté.')); }
        loading--;
        els.status.textContent = errors.length ? errors.join(' ') : (loading ? 'Actualisation partielle en cours…' : 'Relevés reçus. Les valeurs peuvent évoluer.');
      }));
    });
    if (loading) { els.status.textContent = 'Actualisation des relevés…'; }
  }
  function stop() {
    generation++; loading = 0;
    if (timer) { window.clearInterval(timer); timer = null; }
    requests.forEach(function (request) { request.abort(); }); requests = [];
  }
  function init(container) {
    container.setAttribute('data-draft-ignore', 'true');
    var html = '<h1>Dashboard</h1><p>Première installation : déployer le fichier workers/dashboard-api.mjs sur votre Worker hey (instructions dans docs/cloudflare-apps.md).</p><p>Coordonnées météo : 45,642 N / 4,686 E (celles de votre Worker). Heure de Paris, été/hiver gérés côté serveur.</p>' +
      '<button class="btn" id="dashboard-refresh" type="button">Actualiser les relevés</button>' +
      '<button class="btn" id="dashboard-vdm" type="button">Ouvrir VDM</button><button class="btn" id="dashboard-ai" type="button">Ouvrir Assistant IA</button>' +
      '<p id="dashboard-status" role="status"></p>';
    var labels = { time: 'Heure de Paris', date: 'Date', temp: 'Température', rain: 'Pluie actuelle', daynight: 'Jour / nuit', sun: 'Lever / coucher', btc: 'Bitcoin en euros', battery: 'Batterie', latency: 'Latence du service', progress: 'Avancement journalier' };
    var id;
    for (id in labels) { if (Object.prototype.hasOwnProperty.call(labels, id)) { html += '<div class="panel"><h2>' + labels[id] + '</h2><p id="dashboard-' + id + '">Indisponible</p></div>'; } }
    container.innerHTML = html + '<p id="dashboard-updated"></p><p>Heure et BTC : au plus une fois par minute ; météo : toutes les 10 minutes. Aucun compteur FPS ni animation. Les derniers relevés restent consultables hors ligne.</p>';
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
