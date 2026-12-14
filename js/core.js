/* ==========================================================================
   Ink OS — Noyau Système & Gestionnaire d'Applications (ES5 STRICT)
   Compatible AppleWebKit/538.1 (Linux armv7l, E-Ink 1080x1440)
   ========================================================================== */

(function (window, document) {
  'use strict';

  var STORAGE_PREFIX = 'koboink_os_v1_';
  var appsRegistry = {};
  var appOrder = [];
  var currentAppId = null;
  var clockTimer = null;

  var defaultState = {
    activeApp: 'home',
    fontSize: 'm',
    nightMode: false
  };

  var osState = {
    activeApp: 'home',
    fontSize: 'm',
    nightMode: false
  };

  function safeGetItem(key) {
    try {
      return window.localStorage.getItem(STORAGE_PREFIX + key);
    } catch (e) {
      return null;
    }
  }

  function safeSetItem(key, value) {
    try {
      window.localStorage.setItem(STORAGE_PREFIX + key, value);
      updateStorageIndicator();
      return true;
    } catch (e) {
      return false;
    }
  }

  function safeRemoveItem(key) {
    try {
      window.localStorage.removeItem(STORAGE_PREFIX + key);
      updateStorageIndicator();
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadJson(key, fallback) {
    var raw = safeGetItem(key);
    if (!raw) {
      return fallback;
    }
    try {
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function saveJson(key, data) {
    try {
      var serialized = JSON.stringify(data);
      return safeSetItem(key, serialized);
    } catch (e) {
      return false;
    }
  }

  function getStorageStats() {
    var totalChars = 0;
    var keyCount = 0;
    var i;
    var k;
    var v;
    try {
      keyCount = window.localStorage.length;
      for (i = 0; i < keyCount; i++) {
        k = window.localStorage.key(i) || '';
        v = window.localStorage.getItem(k) || '';
        totalChars += k.length + v.length;
      }
    } catch (e) {
      totalChars = 0;
      keyCount = 0;
    }
    var bytes = totalChars * 2;
    var kb = Math.round((bytes / 1024) * 10) / 10;
    var quotaBytes = 5 * 1024 * 1024;
    var percent = Math.min(100, Math.round((bytes / quotaBytes) * 1000) / 10);
    return {
      keys: keyCount,
      bytes: bytes,
      kb: kb,
      percent: percent
    };
  }

  function updateStorageIndicator() {
    var el = document.getElementById('os-storage-stat');
    if (!el) {
      return;
    }
    var stats = getStorageStats();
    el.innerHTML = 'MEM ' + stats.kb + ' Ko';
  }

  function padZero(num) {
    return num < 10 ? '0' + num : '' + num;
  }

  function updateClock() {
    var el = document.getElementById('os-clock');
    if (!el) {
      return;
    }
    var now = new Date();
    var h = padZero(now.getHours());
    var m = padZero(now.getMinutes());
    el.innerHTML = h + ':' + m;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) {
      return '';
    }
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* Force le rafraîchissement de rendu E-Ink sur AppleWebKit/538.1 liseuse */
  function forceWebKitRepaint() {
    var shell = document.getElementById('os-shell');
    if (shell) {
      shell.style.zoom = (shell.style.zoom === '1') ? '1.00001' : '1';
      var dummy = shell.offsetHeight;
      if (dummy < 0) { shell.className = shell.className; }
    }
  }

  /* Nettoyage anti-ghosting E-Ink : flash plein écran 150 ms sans casser les couleurs du texte */
  function refreshEinkScreen() {
    var overlay = document.getElementById('eink-flash-overlay');
    if (overlay) {
      overlay.className = '';
      overlay.style.display = 'block';
      window.setTimeout(function () {
        overlay.className = 'flash-white';
        window.setTimeout(function () {
          overlay.style.display = 'none';
          overlay.className = '';
          forceWebKitRepaint();
        }, 70);
      }, 80);
    } else {
      forceWebKitRepaint();
    }
  }

  function applyAppearance() {
    var body = document.body;
    if (!body) {
      return;
    }
    var classes = [];
    var size = osState.fontSize || 'm';
    if (size !== 's' && size !== 'm' && size !== 'l' && size !== 'xl') {
      size = 'm';
    }
    classes.push('font-' + size);
    if (osState.nightMode) {
      classes.push('night-mode');
    }
    body.className = classes.join(' ');
  }

  function saveOsState() {
    saveJson('os_state', osState);
  }

  function loadOsState() {
    var saved = loadJson('os_state', null);
    if (saved && typeof saved === 'object') {
      osState.activeApp = saved.activeApp || defaultState.activeApp;
      osState.fontSize = saved.fontSize || defaultState.fontSize;
      osState.nightMode = !!saved.nightMode;
    }
  }

  /* Gestion tactile fiable sur liseuse E-Ink sans bloquer le focus ni le rendu texte */
  function bindTap(element, handler) {
    if (!element || typeof handler !== 'function') {
      return;
    }
    var lastFire = 0;
    var startX = 0;
    var startY = 0;

    element.addEventListener('touchstart', function (evt) {
      if (evt.touches && evt.touches.length > 0) {
        startX = evt.touches[0].clientX;
        startY = evt.touches[0].clientY;
      }
    }, false);

    element.addEventListener('touchend', function (evt) {
      if (evt.changedTouches && evt.changedTouches.length > 0) {
        var dx = Math.abs(evt.changedTouches[0].clientX - startX);
        var dy = Math.abs(evt.changedTouches[0].clientY - startY);
        if (dx > 28 || dy > 28) {
          return; /* L'utilisateur faisait défiler l'écran */
        }
      }
      var now = new Date().getTime();
      if (now - lastFire < 450) {
        return;
      }
      lastFire = now;
      handler.call(element, evt);
      forceWebKitRepaint();
    }, false);

    element.addEventListener('click', function (evt) {
      var now = new Date().getTime();
      if (now - lastFire < 650) {
        return;
      }
      lastFire = now;
      handler.call(element, evt);
      forceWebKitRepaint();
    }, false);
  }

  function registerApp(appDef) {
    if (!appDef || !appDef.id) {
      return;
    }
    appsRegistry[appDef.id] = {
      id: appDef.id,
      title: appDef.title || appDef.id,
      shortTitle: appDef.shortTitle || appDef.title || appDef.id,
      desc: appDef.desc || '',
      icon: appDef.icon || '■',
      inDock: (typeof appDef.inDock === 'boolean') ? appDef.inDock : true,
      noScroll: !!appDef.noScroll,
      initialized: false,
      init: appDef.init || function () {},
      onShow: appDef.onShow || function () {},
      onHide: appDef.onHide || function () {},
      onResize: appDef.onResize || null
    };
    appOrder.push(appDef.id);
  }

  function getRegisteredApps() {
    var list = [];
    var i;
    var a;
    for (i = 0; i < appOrder.length; i++) {
      a = appsRegistry[appOrder[i]];
      if (a) {
        list.push({
          id: a.id,
          title: a.title,
          shortTitle: a.shortTitle,
          desc: a.desc,
          icon: a.icon,
          inDock: a.inDock
        });
      }
    }
    return list;
  }

  function buildDock() {
    var dock = document.getElementById('os-dock');
    if (!dock) {
      return;
    }
    dock.innerHTML = '';
    var i;
    for (i = 0; i < appOrder.length; i++) {
      if (!appsRegistry[appOrder[i]].inDock) {
        continue;
      }
      (function (appId) {
        var app = appsRegistry[appId];
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'dock-btn-' + app.id;
        btn.className = 'dock-btn';
        btn.innerHTML =
          '<span class="dock-icon">' + app.icon + '</span>' +
          '<span class="dock-label">' + escapeHtml(app.shortTitle) + '</span>';
        bindTap(btn, function () {
          openApp(app.id);
        });
        dock.appendChild(btn);
      })(appOrder[i]);
    }
  }

  function openApp(appId) {
    if (!appsRegistry[appId]) {
      if (appOrder.length > 0) {
        appId = appOrder[0];
      } else {
        return;
      }
    }

    if (currentAppId && appsRegistry[currentAppId] && currentAppId !== appId) {
      try {
        appsRegistry[currentAppId].onHide();
      } catch (e1) {}
    }

    var i;
    for (i = 0; i < appOrder.length; i++) {
      var id = appOrder[i];
      var viewEl = document.getElementById('app-' + id);
      var dockBtn = document.getElementById('dock-btn-' + id);
      if (viewEl) {
        viewEl.className = (id === appId) ? 'app-view active' : 'app-view';
      }
      if (dockBtn) {
        dockBtn.className = (id === appId) ? 'dock-btn active' : 'dock-btn';
      }
    }

    var targetApp = appsRegistry[appId];
    var viewport = document.getElementById('os-viewport');
    if (viewport) {
      viewport.className = targetApp.noScroll ? 'app-viewport no-scroll' : 'app-viewport';
    }
    window.scrollTo(0, 0);

    var titleEl = document.getElementById('os-active-app-title');
    if (titleEl) {
      titleEl.innerHTML = escapeHtml(targetApp.title);
    }

    if (!targetApp.initialized) {
      var container = document.getElementById('app-' + appId);
      targetApp.initialized = true;
      targetApp.init(container);
    }

    currentAppId = appId;
    osState.activeApp = appId;
    saveOsState();

    targetApp.onShow();
    updateStorageIndicator();
    forceWebKitRepaint();
  }

  function setFontSize(size) {
    if (size !== 's' && size !== 'm' && size !== 'l' && size !== 'xl') {
      return;
    }
    osState.fontSize = size;
    applyAppearance();
    saveOsState();
    if (currentAppId && appsRegistry[currentAppId] && appsRegistry[currentAppId].onResize) {
      appsRegistry[currentAppId].onResize();
    }
  }

  function setNightMode(enabled) {
    osState.nightMode = !!enabled;
    applyAppearance();
    saveOsState();
  }

  function getOsState() {
    return {
      activeApp: osState.activeApp,
      fontSize: osState.fontSize,
      nightMode: osState.nightMode
    };
  }

  function resetAllData() {
    try {
      var keysToDelete = [];
      var i;
      for (i = 0; i < window.localStorage.length; i++) {
        var k = window.localStorage.key(i);
        if (k && k.indexOf(STORAGE_PREFIX) === 0) {
          keysToDelete.push(k);
        }
      }
      for (i = 0; i < keysToDelete.length; i++) {
        window.localStorage.removeItem(keysToDelete[i]);
      }
    } catch (e) {}
    window.location.reload();
  }

  function boot() {
    loadOsState();
    applyAppearance();
    buildDock();
    updateClock();
    updateStorageIndicator();

    if (clockTimer) {
      window.clearInterval(clockTimer);
    }
    clockTimer = window.setInterval(updateClock, 15000);

    var refreshBtn = document.getElementById('btn-eink-refresh');
    if (refreshBtn) {
      bindTap(refreshBtn, function () {
        refreshEinkScreen();
      });
    }

    var brandBtn = document.getElementById('os-brand-home');
    if (brandBtn) {
      bindTap(brandBtn, function () {
        openApp('home');
      });
    }

    window.addEventListener('resize', function () {
      if (currentAppId && appsRegistry[currentAppId] && appsRegistry[currentAppId].onResize) {
        appsRegistry[currentAppId].onResize();
      }
    }, false);

    openApp(osState.activeApp || 'home');
  }

  window.InkOS = {
    registerApp: registerApp,
    getRegisteredApps: getRegisteredApps,
    openApp: openApp,
    bindTap: bindTap,
    escapeHtml: escapeHtml,
    refreshEinkScreen: refreshEinkScreen,
    getItem: safeGetItem,
    setItem: safeSetItem,
    removeItem: safeRemoveItem,
    loadJson: loadJson,
    saveJson: saveJson,
    getStorageStats: getStorageStats,
    updateStorageIndicator: updateStorageIndicator,
    setFontSize: setFontSize,
    setNightMode: setNightMode,
    getOsState: getOsState,
    resetAllData: resetAllData,
    boot: boot
  };
})(window, document);
