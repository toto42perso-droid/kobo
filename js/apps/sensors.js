/* ==========================================================================
   Application 8 : Moniteur Capteurs & Système — ES5 STRICT
   Affiche Geolocation, DeviceOrientation, DeviceMotion, Gamepad,
   informations WebKit/ARMv7 et utilisation détaillée de localStorage.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var els = {};
  var listenersBound = false;
  var lastOrientUpdate = 0;
  var lastMotionUpdate = 0;

  function round2(n) {
    if (n === null || n === undefined || isNaN(n)) {
      return 'N/A';
    }
    return String(Math.round(n * 100) / 100);
  }

  function refreshSystemMetrics() {
    if (!els.sysTable) {
      return;
    }
    var stats = window.KoboOS.getStorageStats();
    var screenStr = window.screen.width + ' × ' + window.screen.height +
      ' (Viewport : ' + window.innerWidth + ' × ' + window.innerHeight + ', DPR : ' + (window.devicePixelRatio || 1) + ')';
    var onlineStr = (typeof window.navigator.onLine === 'boolean')
      ? (window.navigator.onLine ? 'En ligne (Wi-Fi actif)' : 'Hors-ligne')
      : 'Inconnu';

    var gamepadInfo = 'Non détecté';
    if (window.navigator.getGamepads) {
      try {
        var pads = window.navigator.getGamepads();
        var count = 0;
        var i;
        for (i = 0; pads && i < pads.length; i++) {
          if (pads[i]) { count++; }
        }
        gamepadInfo = count > 0 ? (count + ' manette(s) connectée(s)') : 'API prête (0 manette active)';
      } catch (e) {}
    }

    els.sysTable.innerHTML =
      '<tr><th>Plateforme</th><td>' + window.KoboOS.escapeHtml(window.navigator.platform || 'Linux armv7l') + '</td></tr>' +
      '<tr><th>Navigateur (UA)</th><td style="font-size:16px;font-family:monospace;">' + window.KoboOS.escapeHtml(window.navigator.userAgent || '') + '</td></tr>' +
      '<tr><th>Écran E-Ink</th><td>' + window.KoboOS.escapeHtml(screenStr) + '</td></tr>' +
      '<tr><th>État Réseau</th><td>' + window.KoboOS.escapeHtml(onlineStr) + '</td></tr>' +
      '<tr><th>Gamepad API</th><td>' + window.KoboOS.escapeHtml(gamepadInfo) + '</td></tr>' +
      '<tr><th>Notifications</th><td>' + (('Notification' in window) ? ('Disponible (' + window.Notification.permission + ')') : 'Non supporté') + '</td></tr>';

    els.storageLabel.innerHTML =
      'Utilisé : ' + stats.kb + ' Ko (' + stats.bytes + ' octets sur ~5 120 Ko, ' + stats.keys + ' clés — ' + stats.percent + ' %)';
    els.storageBar.style.width = Math.max(1, stats.percent) + '%';
  }

  function requestGeolocation() {
    if (!window.navigator.geolocation) {
      els.geoCell.innerHTML = 'API Geolocation absente sur cet appareil.';
      return;
    }
    els.geoCell.innerHTML = 'Acquisition de la position en cours...';
    window.navigator.geolocation.getCurrentPosition(
      function (pos) {
        var c = pos.coords;
        els.geoCell.innerHTML =
          'Lat : ' + round2(c.latitude) + '° · Lon : ' + round2(c.longitude) +
          '° · Précision : ±' + round2(c.accuracy) + ' m' +
          (c.altitude !== null ? ' · Alt : ' + round2(c.altitude) + ' m' : '');
      },
      function (err) {
        els.geoCell.innerHTML = 'Erreur Geolocation (' + err.code + ') : ' + window.KoboOS.escapeHtml(err.message || 'Accès refusé ou indisponible');
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
    );
  }

  function bindMotionAndOrientation() {
    if (listenersBound) {
      return;
    }
    listenersBound = true;

    if ('DeviceOrientationEvent' in window) {
      window.addEventListener('deviceorientation', function (evt) {
        var now = new Date().getTime();
        if (now - lastOrientUpdate < 600 || !els.orientCell) {
          return;
        }
        lastOrientUpdate = now;
        if (evt.alpha === null && evt.beta === null && evt.gamma === null) {
          els.orientCell.innerHTML = 'Événement supporté (aucune valeur capteur émise)';
        } else {
          els.orientCell.innerHTML =
            'Alpha (Z) : ' + round2(evt.alpha) + '° · Beta (X) : ' + round2(evt.beta) + '° · Gamma (Y) : ' + round2(evt.gamma) + '°';
        }
      }, false);
    } else if (els.orientCell) {
      els.orientCell.innerHTML = 'Non pris en charge';
    }

    if ('DeviceMotionEvent' in window) {
      window.addEventListener('devicemotion', function (evt) {
        var now = new Date().getTime();
        if (now - lastMotionUpdate < 600 || !els.motionCell) {
          return;
        }
        lastMotionUpdate = now;
        var acc = evt.accelerationIncludingGravity || evt.acceleration;
        if (!acc || (acc.x === null && acc.y === null && acc.z === null)) {
          els.motionCell.innerHTML = 'Événement supporté (accéléromètre inactif)';
        } else {
          els.motionCell.innerHTML =
            'X : ' + round2(acc.x) + ' m/s² · Y : ' + round2(acc.y) + ' m/s² · Z : ' + round2(acc.z) + ' m/s²';
        }
      }, false);
    } else if (els.motionCell) {
      els.motionCell.innerHTML = 'Non pris en charge';
    }
  }

  function initSensors(container) {
    container.innerHTML =
      '<div>' +
        '<div class="toolbar">' +
          '<button type="button" class="btn btn-primary" id="sens-btn-refresh">Actualiser les mesures</button>' +
          '<button type="button" class="btn" id="sens-btn-geo">Tester Geolocation</button>' +
        '</div>' +

        '<div class="panel">' +
          '<div class="panel-header"><span>Stockage local (localStorage)</span></div>' +
          '<div id="sens-storage-label" style="font-family:monospace;font-weight:bold;"></div>' +
          '<div class="storage-bar-outer"><div class="storage-bar-inner" id="sens-storage-bar"></div></div>' +
        '</div>' +

        '<div class="panel">' +
          '<div class="panel-header"><span>Capteurs matériels (Geolocation, Orientation, Motion)</span></div>' +
          '<table class="sensor-table">' +
            '<tr><th>Geolocation</th><td id="sens-geo-cell">Appuyez sur "Tester Geolocation" pour interroger la position.</td></tr>' +
            '<tr><th>DeviceOrientation</th><td id="sens-orient-cell">En attente d\'événement d\'inclinaison...</td></tr>' +
            '<tr><th>DeviceMotion</th><td id="sens-motion-cell">En attente d\'événement accéléromètre...</td></tr>' +
          '</table>' +
        '</div>' +

        '<div class="panel">' +
          '<div class="panel-header"><span>Informations Système &amp; Moteur WebKit</span></div>' +
          '<table class="sensor-table" id="sens-sys-table"></table>' +
        '</div>' +
      '</div>';

    els.storageLabel = document.getElementById('sens-storage-label');
    els.storageBar = document.getElementById('sens-storage-bar');
    els.geoCell = document.getElementById('sens-geo-cell');
    els.orientCell = document.getElementById('sens-orient-cell');
    els.motionCell = document.getElementById('sens-motion-cell');
    els.sysTable = document.getElementById('sens-sys-table');

    window.KoboOS.bindTap(document.getElementById('sens-btn-refresh'), refreshSystemMetrics);
    window.KoboOS.bindTap(document.getElementById('sens-btn-geo'), requestGeolocation);

    bindMotionAndOrientation();
    refreshSystemMetrics();
  }

  window.KoboOS.registerApp({
    id: 'sensors',
    title: 'Capteurs & Système',
    shortTitle: 'Système',
    icon: '◈',
    inDock: false,
    init: initSensors,
    onShow: refreshSystemMetrics
  });
})(window, document);
