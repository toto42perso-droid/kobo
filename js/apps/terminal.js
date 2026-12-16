/* ==========================================================================
   Application 7 : Client Chat / Terminal WebSocket — ES5 STRICT
   Exploite WebSocket natif pour communiquer avec un serveur externe OU
   exécuter des commandes système locales (/help, /status, /ls, /date, etc.).
   ========================================================================== */

(function (window, document) {
  'use strict';

  var state = {
    wsUrl: 'wss://echo.websocket.events',
    logs: []
  };

  var socket = null;
  var els = {};

  function loadWsState() {
    var saved = window.InkOS.loadJson('ws_state', null);
    if (saved && typeof saved === 'object') {
      state.wsUrl = saved.wsUrl || state.wsUrl;
      state.logs = saved.logs || [];
    }
    if (state.logs.length === 0) {
      state.logs.push('[Ink Shell] Terminal prêt. Tapez /help pour voir les commandes locales ou connectez-vous à un serveur WebSocket.');
    }
  }

  function saveWsState() {
    if (state.logs.length > 80) {
      state.logs = state.logs.slice(state.logs.length - 80);
    }
    window.InkOS.saveJson('ws_state', state);
  }

  function appendLog(line) {
    var now = new Date();
    var hh = now.getHours() < 10 ? '0' + now.getHours() : '' + now.getHours();
    var mm = now.getMinutes() < 10 ? '0' + now.getMinutes() : '' + now.getMinutes();
    var ss = now.getSeconds() < 10 ? '0' + now.getSeconds() : '' + now.getSeconds();
    state.logs.push('[' + hh + ':' + mm + ':' + ss + '] ' + line);
    saveWsState();
    renderLogs();
  }

  function renderLogs() {
    if (!els.logBox) {
      return;
    }
    els.logBox.innerHTML = window.InkOS.escapeHtml(state.logs.join('\n'));
    els.logBox.scrollTop = els.logBox.scrollHeight;
  }

  function updateConnBadge() {
    if (!els.status) {
      return;
    }
    if (socket && socket.readyState === 1) {
      els.status.innerHTML = 'ÉTAT : CONNECTÉ à ' + window.InkOS.escapeHtml(state.wsUrl);
    } else if (socket && socket.readyState === 0) {
      els.status.innerHTML = 'ÉTAT : CONNEXION EN COURS...';
    } else {
      els.status.innerHTML = 'ÉTAT : HORS-LIGNE (Shell local actif — tapez /help)';
    }
  }

  function connectSocket() {
    if (typeof window.WebSocket === 'undefined') {
      appendLog('ERREUR : API WebSocket non disponible sur ce navigateur.');
      return;
    }
    disconnectSocket();
    state.wsUrl = els.urlInput.value.replace(/^\s+|\s+$/g, '') || state.wsUrl;
    saveWsState();

    appendLog('Connexion vers ' + state.wsUrl + ' ...');
    try {
      socket = new window.WebSocket(state.wsUrl);
      updateConnBadge();

      socket.onopen = function () {
        appendLog('WebSocket ouvert avec succès.');
        updateConnBadge();
      };
      socket.onmessage = function (evt) {
        appendLog('RX < ' + (evt && evt.data ? String(evt.data) : ''));
      };
      socket.onerror = function () {
        appendLog('Erreur sur le canal WebSocket.');
        updateConnBadge();
      };
      socket.onclose = function (evt) {
        appendLog('Connexion fermée (code ' + (evt ? evt.code : 0) + ').');
        socket = null;
        updateConnBadge();
      };
    } catch (e) {
      appendLog('Exception WebSocket : ' + String(e));
      socket = null;
      updateConnBadge();
    }
  }

  function disconnectSocket() {
    if (socket) {
      try {
        socket.close();
      } catch (e) {}
      socket = null;
      updateConnBadge();
    }
  }

  function executeLocalCommand(cmdLine) {
    var parts = cmdLine.split(/\s+/);
    var cmd = parts[0].toLowerCase();
    var arg = parts.slice(1).join(' ');

    if (cmd === '/help' || cmd === 'help') {
      appendLog(
        'Commandes locales Ink :\n' +
        '  /help        : Afficher cette aide\n' +
        '  /status      : État matériel, écran & mémoire localStorage\n' +
        '  /ls          : Lister les clés stockées dans localStorage\n' +
        '  /date        : Date et heure complètes\n' +
        '  /echo <txt>  : Afficher un texte\n' +
        '  /refresh     : Nettoyer le ghosting E-Ink\n' +
        '  /open <app>  : Ouvrir une app (reader, ai, chess, notes, calc, rss, sensors, settings)\n' +
        '  /clear       : Vider le terminal'
      );
    } else if (cmd === '/status' || cmd === 'uname') {
      var st = window.InkOS.getStorageStats();
      appendLog(
        'Système : Ink WebOS ES5\n' +
        '  UA      : ' + window.navigator.userAgent + '\n' +
        '  Écran   : ' + window.innerWidth + 'x' + window.innerHeight + ' (cible 1080x1440)\n' +
        '  Stockage: ' + st.kb + ' Ko (' + st.keys + ' clés)'
      );
    } else if (cmd === '/ls' || cmd === 'ls') {
      var list = [];
      var i;
      try {
        for (i = 0; i < window.localStorage.length; i++) {
          list.push(window.localStorage.key(i));
        }
      } catch (e) {}
      appendLog('Clés localStorage (' + list.length + ') : ' + (list.join(', ') || '(vide)'));
    } else if (cmd === '/date' || cmd === 'date') {
      appendLog(new Date().toString());
    } else if (cmd === '/echo') {
      appendLog(arg);
    } else if (cmd === '/refresh') {
      window.InkOS.refreshEinkScreen();
      appendLog('Flash anti-ghosting exécuté.');
    } else if (cmd === '/open') {
      if (arg) {
        appendLog('Ouverture de l\'application : ' + arg);
        window.InkOS.openApp(arg);
      } else {
        appendLog('Usage : /open reader|ai|chess|notes|calc|rss|sensors|settings');
      }
    } else if (cmd === '/clear' || cmd === 'clear') {
      state.logs = ['[Terminal vidé]'];
      saveWsState();
      renderLogs();
    } else {
      appendLog('Commande locale inconnue : ' + cmd + ' (tapez /help)');
    }
  }

  function sendOrRun() {
    var raw = els.cmdInput.value ? els.cmdInput.value.replace(/^\s+|\s+$/g, '') : '';
    if (!raw) {
      return;
    }
    els.cmdInput.value = '';
    appendLog('TX > ' + raw);

    if (raw.charAt(0) === '/' || !socket || socket.readyState !== 1) {
      if (raw.charAt(0) === '/' || raw === 'help' || raw === 'clear' || raw === 'ls' || raw === 'date' || raw === 'uname') {
        executeLocalCommand(raw);
        return;
      }
      if (!socket || socket.readyState !== 1) {
        appendLog('(Non connecté au WebSocket — utilisez /help pour le shell local ou cliquez sur Connecter)');
        return;
      }
    }

    try {
      socket.send(raw);
    } catch (e) {
      appendLog('Erreur envoi WS : ' + String(e));
    }
  }

  function initWs(container) {
    loadWsState();

    container.innerHTML =
      '<div>' +
        '<div class="panel">' +
          '<label class="field-label" style="margin-top:0;">Serveur WebSocket (ws:// ou wss://) :</label>' +
          '<input type="text" id="ws-url-input" value="' + window.InkOS.escapeHtml(state.wsUrl) + '">' +
          '<div class="toolbar" style="margin-top:8px;margin-bottom:0;">' +
            '<button type="button" class="btn btn-primary" id="ws-btn-connect">Connecter WS</button>' +
            '<button type="button" class="btn" id="ws-btn-disconnect">Déconnecter</button>' +
            '<button type="button" class="btn btn-subtle" id="ws-btn-help">/help</button>' +
            '<button type="button" class="btn btn-subtle" id="ws-btn-clear">Effacer</button>' +
          '</div>' +
        '</div>' +

        '<div class="status-strip" id="ws-status"></div>' +
        '<div class="ws-terminal-log" id="ws-log-box"></div>' +

        '<input type="text" id="ws-cmd-input" placeholder="Message WebSocket ou commande locale (/help, /status, /ls)...">' +
        '<button type="button" class="btn btn-primary btn-block" id="ws-btn-send">Envoyer / Exécuter</button>' +
      '</div>';

    els.urlInput = document.getElementById('ws-url-input');
    els.status = document.getElementById('ws-status');
    els.logBox = document.getElementById('ws-log-box');
    els.cmdInput = document.getElementById('ws-cmd-input');

    window.InkOS.bindTap(document.getElementById('ws-btn-connect'), connectSocket);
    window.InkOS.bindTap(document.getElementById('ws-btn-disconnect'), disconnectSocket);
    window.InkOS.bindTap(document.getElementById('ws-btn-help'), function () {
      executeLocalCommand('/help');
    });
    window.InkOS.bindTap(document.getElementById('ws-btn-clear'), function () {
      executeLocalCommand('/clear');
    });
    window.InkOS.bindTap(document.getElementById('ws-btn-send'), sendOrRun);

    els.cmdInput.addEventListener('keydown', function (evt) {
      var code = evt.keyCode || evt.which;
      if (code === 13) {
        evt.preventDefault();
        sendOrRun();
      }
    }, false);

    updateConnBadge();
    renderLogs();
  }

  window.InkOS.registerApp({
    id: 'terminal',
    title: 'Terminal & WebSocket',
    shortTitle: 'Term',
    icon: '⌘',
    inDock: false,
    init: initWs,
    onClose: disconnectSocket
  });
})(window, document);
