/* ==========================================================================
   Application : Station Météo E-Ink (Open-Meteo REST via XHR) — ES5 STRICT
   Sans clé API requise, géolocalisation de n'importe quelle ville mondiale,
   météo actuelle et prévisions sur 5 jours en tableau haute lisibilité.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var state = {
    city: 'Paris',
    lat: 48.8566,
    lon: 2.3522,
    lastReportHtml: ''
  };

  var els = {};
  var forecastXhr = null;
  var geocodeXhr = null;

  var WMO_CODES = {
    0: '☀ Ciel dégagé',
    1: '☀ Peu nuageux',
    2: '☁ Partiellement couvert',
    3: '☁ Couvert',
    45: '≡ Brouillard',
    48: '≡ Brouillard givrant',
    51: '☂ Bruine légère',
    53: '☂ Bruine modérée',
    55: '☂ Bruine dense',
    61: '☂ Pluie faible',
    63: '☂ Pluie modérée',
    65: '☂ Forte pluie',
    71: '❄ Neige faible',
    73: '❄ Neige modérée',
    75: '❄ Forte neige',
    80: '☂ Averses faibles',
    81: '☂ Averses modérées',
    82: '⚡ Averses violentes',
    95: '⚡ Orage'
  };

  function loadWeatherState() {
    var saved = window.InkOS.loadJson('weather_state', null);
    if (saved && typeof saved === 'object') {
      state.city = saved.city || state.city;
      state.lat = (typeof saved.lat === 'number') ? saved.lat : state.lat;
      state.lon = (typeof saved.lon === 'number') ? saved.lon : state.lon;
      state.lastReportHtml = saved.lastReportHtml || '';
    }
  }

  function saveWeatherState() {
    window.InkOS.saveJson('weather_state', state);
  }

  function describeCode(code) {
    return WMO_CODES[code] || ('Code météo ' + code);
  }

  function fetchForecast(cityLabel, lat, lon) {
    if (forecastXhr) { forecastXhr.abort(); }
    els.status.innerHTML = 'Récupération météo Open-Meteo pour ' + window.InkOS.escapeHtml(cityLabel) + ' ...';
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(lat) +
      '&longitude=' + encodeURIComponent(lon) +
      '&current_weather=true&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto&forecast_days=5';

    var xhr = new window.XMLHttpRequest();
    forecastXhr = xhr;
    xhr.open('GET', url + '&_=' + new Date().getTime(), true);
    xhr.timeout = 18000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4 || forecastXhr !== xhr) { return; }
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var data = JSON.parse(xhr.responseText);
          if (!data.current_weather || !data.daily || !data.daily.time) { throw new Error('Bulletin incomplet'); }
          var cw = data.current_weather;
          var daily = data.daily || {};
          var rows = '';
          var i;
          if (daily.time && daily.time.length) {
            for (i = 0; i < daily.time.length; i++) {
              rows +=
                '<tr>' +
                  '<td><strong>' + window.InkOS.escapeHtml(daily.time[i]) + '</strong></td>' +
                  '<td>' + window.InkOS.escapeHtml(describeCode(daily.weathercode[i])) + '</td>' +
                  '<td>' + daily.temperature_2m_min[i] + ' °C / <strong>' + daily.temperature_2m_max[i] + ' °C</strong></td>' +
                  '<td>' + daily.precipitation_sum[i] + ' mm</td>' +
                '</tr>';
            }
          }

          var reportHtml =
            '<div class="panel">' +
              '<div class="panel-header"><span>Actuellement à ' + window.InkOS.escapeHtml(cityLabel) + '</span></div>' +
              '<div style="font-size:42px;font-weight:bold;margin:8px 0;">' +
                cw.temperature + ' °C — ' + window.InkOS.escapeHtml(describeCode(cw.weathercode)) +
              '</div>' +
              '<div>Vent : ' + cw.windspeed + ' km/h · Coordonnées : ' + (Math.round(lat * 100) / 100) + ', ' + (Math.round(lon * 100) / 100) + '</div>' +
            '</div>' +
            '<div class="panel">' +
              '<div class="panel-header"><span>Prévisions sur 5 jours</span></div>' +
              '<table class="sensor-table">' +
                '<tr><th>Date</th><th>Ciel</th><th>Min / Max</th><th>Pluie</th></tr>' +
                rows +
              '</table>' +
            '</div>';

          state.city = cityLabel;
          state.lat = lat;
          state.lon = lon;
          state.lastReportHtml = reportHtml;
          saveWeatherState();

          els.reportBox.innerHTML = reportHtml;
          els.status.innerHTML = 'Bulletin mis à jour pour ' + window.InkOS.escapeHtml(cityLabel) + ' à ' + new Date().toLocaleTimeString() + '.';
        } catch (e) {
          els.status.innerHTML = 'Erreur d\'analyse des données météo.';
        }
      } else {
        els.status.innerHTML = 'Erreur HTTP ' + xhr.status;
      }
    };
    xhr.ontimeout = function () {
      if (forecastXhr !== xhr) { return; }
      els.status.innerHTML = 'Délai dépassé. Ancien bulletin conservé (non actualisé).';
    };
    xhr.onerror = function () {
      if (forecastXhr !== xhr) { return; }
      els.status.innerHTML = 'Erreur réseau Open-Meteo.';
    };
    xhr.send(null);
  }

  function geocodeAndFetch() {
    var q = els.cityInput.value ? els.cityInput.value.replace(/^\s+|\s+$/g, '') : '';
    if (!q) { return; }
    els.status.innerHTML = 'Recherche des coordonnées de « ' + window.InkOS.escapeHtml(q) + ' » ...';
    if (geocodeXhr) { geocodeXhr.abort(); }
    if (forecastXhr) { forecastXhr.abort(); }
    var geoUrl = 'https://geocoding-api.open-meteo.com/v1/search?count=1&language=fr&format=json&name=' + encodeURIComponent(q);
    var xhr = new window.XMLHttpRequest();
    geocodeXhr = xhr;
    xhr.open('GET', geoUrl, true);
    xhr.timeout = 18000;
    xhr.onerror = xhr.ontimeout = function () {
      if (geocodeXhr !== xhr) { return; }
      els.status.innerHTML = 'Recherche de ville impossible. Vérifiez votre connexion ; ancien bulletin conservé.';
    };
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4 || geocodeXhr !== xhr) { return; }
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var d = JSON.parse(xhr.responseText);
          if (d && d.results && d.results.length > 0) {
            var r = d.results[0];
            var fullName = r.name + (r.country ? (' (' + r.country + ')') : '');
            fetchForecast(fullName, r.latitude, r.longitude);
          } else {
            els.status.innerHTML = 'Ville introuvable : ' + window.InkOS.escapeHtml(q);
          }
        } catch (e) {
          els.status.innerHTML = 'Erreur géocodage.';
        }
      } else {
        els.status.innerHTML = 'Erreur géocodage HTTP ' + xhr.status + '. Ancien bulletin conservé.';
      }
    };
    xhr.send(null);
  }

  function initWeather(container) {
    loadWeatherState();

    container.innerHTML =
      '<div>' +
        '<div class="browser-bar">' +
          '<input type="text" id="wth-city-input" class="browser-url-input" value="' + window.InkOS.escapeHtml(state.city) + '" placeholder="Nom de votre ville (ex. Grenoble, Lyon, Paris, Montréal...)">' +
          '<button type="button" class="btn btn-primary" id="wth-btn-search">Météo</button>' +
        '</div>' +
        '<div class="toolbar">' +
          '<button type="button" class="btn btn-subtle wth-quick" data-city="Paris">Paris</button>' +
          '<button type="button" class="btn btn-subtle wth-quick" data-city="Grenoble">Grenoble</button>' +
          '<button type="button" class="btn btn-subtle wth-quick" data-city="Lyon">Lyon</button>' +
          '<button type="button" class="btn btn-subtle wth-quick" data-city="Bruxelles">Bruxelles</button>' +
        '</div>' +
        '<div class="status-strip" id="wth-status">Station Météo E-Ink — Appuyez sur Météo pour actualiser</div>' +
        '<div id="wth-report-box">' +
          (state.lastReportHtml || '<div class="panel">Aucune prévision en cache. Choisissez une ville puis appuyez sur <strong>Météo</strong>.</div>') +
        '</div>' +
      '</div>';

    els.cityInput = document.getElementById('wth-city-input');
    els.status = document.getElementById('wth-status');
    els.reportBox = document.getElementById('wth-report-box');

    window.InkOS.bindTap(document.getElementById('wth-btn-search'), geocodeAndFetch);
    els.cityInput.addEventListener('keydown', function (evt) {
      if ((evt.keyCode || evt.which) === 13) {
        evt.preventDefault();
        geocodeAndFetch();
      }
    }, false);

    var quicks = container.getElementsByClassName('wth-quick');
    var i;
    for (i = 0; i < quicks.length; i++) {
      (function (btn) {
        window.InkOS.bindTap(btn, function () {
          els.cityInput.value = btn.getAttribute('data-city');
          geocodeAndFetch();
        });
      })(quicks[i]);
    }
  }

  window.InkOS.registerApp({
    id: 'weather',
    title: 'Station Météo E-Ink',
    shortTitle: 'Météo',
    icon: '☀',
    inDock: false,
    init: initWeather,
    onClose: function () {
      var forecast = forecastXhr; var geocode = geocodeXhr;
      forecastXhr = null; geocodeXhr = null;
      if (forecast) { forecast.abort(); }
      if (geocode) { geocode.abort(); }
    },
    onShow: function () {
      if (geocodeXhr) { geocodeXhr.abort(); }
      fetchForecast(state.city, state.lat, state.lon);
    }
  });
})(window, document);
