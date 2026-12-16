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
  var openedApps = [];
  var startOpen = false;
  var failedStorageKeys = {};
  var savedAt = null;
  var memoryValues = {};
  var restoringSession = false;
  var writesSuspended = false;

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

  function storageResult(key, success) {
    if (success) { delete failedStorageKeys[key]; savedAt = new Date().getTime(); }
    else { failedStorageKeys[key] = true; }
    var warning = document.getElementById('os-save-warning');
    if (!warning && document.body) {
      warning = document.createElement('div'); warning.id = 'os-save-warning';
      warning.setAttribute('role', 'alert'); document.body.appendChild(warning);
    }
    if (warning) {
      var failed = Object.keys(failedStorageKeys).length > 0;
      warning.style.display = failed ? 'block' : 'none';
      warning.textContent = failed ? 'ÉCHEC DE SAUVEGARDE : stockage plein ou bloqué. Gardez cette page ouverte et exportez vos données dans Réglages.' : '';
    }
  }
  function saveSession() {
    if (!restoringSession) { saveJson('session_state', { opened: openedApps.slice(0), active: currentAppId || 'home' }); }
  }
  function saveAll() {
    if (writesSuspended) { return true; }
    var i;
    for (i = 0; i < appOrder.length; i++) {
      var app = appsRegistry[appOrder[i]];
      if (app.initialized) {
        try { app.onSave(); if (failedStorageKeys['app_' + app.id]) { storageResult('app_' + app.id, true); } } catch (e) { storageResult('app_' + app.id, false); }
        if (window.InkPersistence) { window.InkPersistence.captureForms(app.id); }
      }
    }
    saveSession();
    return Object.keys(failedStorageKeys).length === 0;
  }
  function safeGetItem(key) {
    if (Object.prototype.hasOwnProperty.call(memoryValues, key)) { return memoryValues[key]; }
    try {
      var value = window.localStorage.getItem(STORAGE_PREFIX + key);
      if (value !== null) { memoryValues[key] = value; }
      return value;
    } catch (e) {
      return null;
    }
  }

  function safeSetItem(key, value) {
    if (writesSuspended) { return true; }
    memoryValues[key] = String(value);
    try {
      window.localStorage.setItem(STORAGE_PREFIX + key, value);
      updateStorageIndicator();
      storageResult(key, true);
      return true;
    } catch (e) {
      storageResult(key, false);
      return false;
    }
  }

  function safeRemoveItem(key) {
    if (writesSuspended) { return true; }
    delete memoryValues[key];
    try {
      window.localStorage.removeItem(STORAGE_PREFIX + key);
      updateStorageIndicator();
      storageResult(key, true);
      return true;
    } catch (e) {
      storageResult(key, false);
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
      storageResult(key, false);
      return false;
    }
  }

  function getStoredRecords() {
    var records = {};
    var readable = true;
    try {
      var i;
      for (i = 0; i < window.localStorage.length; i++) {
        var key = window.localStorage.key(i);
        if (key && key.indexOf(STORAGE_PREFIX) === 0) { records[key.substring(STORAGE_PREFIX.length)] = window.localStorage.getItem(key); }
      }
    } catch (e) { readable = false; }
    var name;
    for (name in memoryValues) {
      if (Object.prototype.hasOwnProperty.call(memoryValues, name)) { records[name] = memoryValues[name]; }
    }
    return { records: records, readable: readable };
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
    if (window.InkDesktop) {
      var options = window.InkDesktop.getState().options;
      classes.push('desktop-' + options.layout);
      classes.push('density-' + options.density);
      classes.push('type-' + options.fontFamily);
      if (!options.showDescriptions) { classes.push('hide-descriptions'); }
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
      onClose: appDef.onClose || function () {},
      onSave: appDef.onSave || function () {},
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

  /* La barre ne contient que les applications réellement ouvertes cette session. */
  function buildDock() {
    var tasks = document.getElementById('os-tasks');
    if (!tasks) { return; }
    var previousScroll = tasks.scrollLeft;
    var html = '';
    var i;
    for (i = 0; i < openedApps.length; i++) {
      var app = appsRegistry[openedApps[i]];
      html += '<span class="task-item' + (currentAppId === app.id ? ' task-active' : '') + '">' +
        '<button type="button" class="task-switch" data-task-open="' + app.id + '"' +
        (currentAppId === app.id ? ' aria-current="page"' : '') + '>' + escapeHtml(app.shortTitle) + '</button>' +
        '<button type="button" class="task-close" data-task-close="' + app.id +
        '" aria-label="Fermer ' + escapeHtml(app.title) + '" title="Fermer ' + escapeHtml(app.title) + '">X</button></span>';
    }
    tasks.innerHTML = html || '<span class="tasks-empty">Aucune application ouverte</span>';
    tasks.scrollLeft = previousScroll;
    var active = tasks.querySelector('.task-active');
    if (active) {
      if (active.offsetLeft < tasks.scrollLeft) { tasks.scrollLeft = active.offsetLeft; }
      if (active.offsetLeft + active.offsetWidth > tasks.scrollLeft + tasks.clientWidth) {
        tasks.scrollLeft = Math.max(0, active.offsetLeft + active.offsetWidth - tasks.clientWidth);
      }
    }
    var count = document.getElementById('os-task-count');
    if (count) { count.innerHTML = openedApps.length + ' ouverte' + (openedApps.length === 1 ? '' : 's'); }
  }

  function closeApp(appId) {
    var index = openedApps.indexOf(appId);
    if (index === -1) { return; }
    if (window.InkPersistence && appsRegistry[appId].initialized) { window.InkPersistence.captureForms(appId); }
    try { appsRegistry[appId].onSave(); appsRegistry[appId].onClose(); } catch (e) {}
    openedApps.splice(index, 1);
    if (appId === currentAppId) {
      openApp(openedApps.length ? openedApps[openedApps.length - 1] : 'home');
    } else { buildDock(); }
    saveSession();
    /* Les vues restent initialisées pour préserver les brouillons et parties. */
  }

  function renderStartApps() {
    var list = document.getElementById('start-app-list');
    var search = document.getElementById('start-search');
    if (!list || !window.InkDesktop) { return; }
    var config = window.InkDesktop.getState();
    var query = search ? search.value.toLowerCase().replace(/^\s+|\s+$/g, '') : '';
    var html = '';
    var count = 0;
    var i;
    var j;
    for (i = 0; i < config.folders.length; i++) {
      var folder = config.folders[i];
      var entries = '';
      for (j = 0; j < appOrder.length; j++) {
        var app = appsRegistry[appOrder[j]];
        if (app.id === 'home' || config.assignments[app.id] !== folder.id) { continue; }
        if (query && (app.title + ' ' + app.shortTitle + ' ' + folder.name).toLowerCase().indexOf(query) === -1) { continue; }
        entries += '<button type="button" class="start-app" data-start-app="' + app.id + '">' +
          '<span class="start-app-icon" aria-hidden="true">' + escapeHtml(app.icon) + '</span>' +
          '<span class="start-app-name">' + escapeHtml(app.title) +
          (openedApps.indexOf(app.id) !== -1 ? '<span class="start-app-state">Ouverte</span>' : '') + '</span></button>';
        count++;
      }
      if (entries) { html += '<h3>' + escapeHtml(folder.name) + '</h3>' + entries; }
    }
    list.innerHTML = count ? html : '<p>Aucune application trouvée.</p>';
  }

  function toggleStart(show) {
    var panel = document.getElementById('os-start-menu');
    var button = document.getElementById('btn-start');
    var wasOpen = startOpen;
    startOpen = typeof show === 'boolean' ? show : !startOpen;
    if (panel) { panel.style.display = startOpen ? 'block' : 'none'; }
    if (button) { button.setAttribute('aria-expanded', startOpen ? 'true' : 'false'); }
    if (startOpen) {
      renderStartApps();
      var closeButton = document.getElementById('start-close');
      if (closeButton) { closeButton.focus(); }
    } else if (wasOpen && button) { button.focus(); }
  }

  function bindShell() {
    var start = document.getElementById('btn-start');
    var search = document.getElementById('start-search');
    bindTap(start, function () { toggleStart(); });
    bindTap(document.getElementById('start-close'), function () { toggleStart(false); if (start) { start.focus(); } });
    bindTap(document.getElementById('start-settings'), function () { openApp('settings'); });
    if (search) { search.addEventListener('input', renderStartApps, false); }
    bindTap(document.getElementById('start-app-list'), function (evt) {
      var node = evt.target;
      while (node && node !== this) {
        if (node.getAttribute && node.getAttribute('data-start-app')) { openApp(node.getAttribute('data-start-app')); break; }
        node = node.parentNode;
      }
    });
    bindTap(document.getElementById('os-tasks'), function (evt) {
      var node = evt.target;
      while (node && node !== this) {
        if (node.getAttribute) {
          if (node.getAttribute('data-task-open')) { openApp(node.getAttribute('data-task-open')); break; }
          if (node.getAttribute('data-task-close')) { closeApp(node.getAttribute('data-task-close')); break; }
        }
        node = node.parentNode;
      }
    });
    document.addEventListener('keydown', function (evt) {
      if ((evt.keyCode || evt.which) === 9 && startOpen) {
        var panel = document.getElementById('os-start-menu');
        var controls = panel.querySelectorAll('button, input, a[href]');
        var first = controls[0];
        var last = controls[controls.length - 1];
        if (evt.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
          evt.preventDefault(); last.focus();
        } else if (!evt.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
          evt.preventDefault(); first.focus();
        }
      }
      if ((evt.keyCode || evt.which) === 27 && startOpen) { toggleStart(false); if (start) { start.focus(); } }
    }, false);
    document.addEventListener('ink-desktop-change', function () {
      applyAppearance();
      if (startOpen) { renderStartApps(); }
    }, false);
  }

  function openApp(appId) {
    toggleStart(false);
    if (!appsRegistry[appId]) {
      if (appOrder.length > 0) {
        appId = appOrder[0];
      } else {
        return;
      }
    }

    if (currentAppId && appsRegistry[currentAppId] && currentAppId !== appId) {
      try { appsRegistry[currentAppId].onSave(); } catch (saveError) { storageResult('app_' + currentAppId, false); }
      if (window.InkPersistence) { window.InkPersistence.captureForms(currentAppId); }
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
      if (window.InkPersistence) { window.InkPersistence.restoreForms(appId); }
    }

    currentAppId = appId;
    osState.activeApp = appId;
    saveOsState();

    if (appId !== 'home' && openedApps.indexOf(appId) === -1) { openedApps.push(appId); }
    buildDock();
    targetApp.onShow();
    saveSession();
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
    writesSuspended = true;
    memoryValues = {};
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
    bindShell();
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

    var session = loadJson('session_state', null);
    if (session && session.opened instanceof Array) {
      var i;
      for (i = 0; i < session.opened.length; i++) {
        var id = session.opened[i];
        if (typeof id === 'string' && appOrder.indexOf(id) !== -1 && id !== 'home' && openedApps.indexOf(id) === -1) { openedApps.push(id); }
      }
    }
    restoringSession = true;
    openApp(session && (session.active === 'home' || openedApps.indexOf(session.active) !== -1) ? session.active : 'home');
    restoringSession = false;
    saveSession();
    window.addEventListener('pagehide', saveAll, false);
    window.addEventListener('beforeunload', saveAll, false);
    document.addEventListener('visibilitychange', function () { if (document.hidden) { saveAll(); } }, false);
  }

  window.InkOS = {
    registerApp: registerApp,
    getRegisteredApps: getRegisteredApps,
    openApp: openApp,
    closeApp: closeApp,
    getCurrentAppId: function () { return currentAppId; },
    saveAll: saveAll,
    suspendSavingForReload: function () { writesSuspended = true; },
    getStoredRecords: getStoredRecords,
    getSaveStatus: function () { return { ok: Object.keys(failedStorageKeys).length === 0, failedKeys: Object.keys(failedStorageKeys), savedAt: savedAt }; },
    getOpenedApps: function () { return openedApps.slice(0); },
    toggleStart: toggleStart,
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
