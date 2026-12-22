/* Infini UNO : interface E-Ink ES5 pour le Worker et ses Durable Objects. */
(function (window, document) {
  'use strict';
  var els = {};
  var config = { room: '', humans: 2, ai: 0, level: 'simple', mode: 'seven' };
  var player = '';
  var socket = null;
  var request = null;
  var retry = null;
  var active = false;
  var generation = 0;
  var reconnects = 0;
  var state = null;
  var pending = '';
  var waiting = false;
  var NAMES = { red: 'Rouge [R]', yellow: 'Jaune [J]', green: 'Vert [V]', blue: 'Bleu [B]', wild: 'Joker' };
  var VALUES = { draw2: '+2', draw4: '+4', reverse: 'Inverse', skip: 'Passe', wild: 'Joker' };
  function message(text) { els.status.textContent = text; }
  function save() { return window.InkOS.saveJson('uno_state', config); }
  function integer(value, min, max, fallback) {
    value = Number(value);
    return isFinite(value) && Math.floor(value) === value && value >= min && value <= max ? value : fallback;
  }
  function cardValid(card) {
    return card && typeof card.id === 'string' && /^[a-z0-9]{1,40}$/.test(card.id) && Object.prototype.hasOwnProperty.call(NAMES, card.color) &&
      typeof card.value === 'string' && (/^[0-9]$/.test(card.value) || Object.prototype.hasOwnProperty.call(VALUES, card.value));
  }
  function label(card) { return NAMES[card.color] + ' · ' + (VALUES[card.value] || card.value); }
  function stop() {
    generation++; waiting = false;
    if (request) { request.abort(); request = null; }
    if (retry) { window.clearTimeout(retry); retry = null; }
    if (socket) { var old = socket; socket = null; old.onclose = null; try { old.close(); } catch (ignore) {} }
  }
  function send(data) {
    if (waiting || !socket || socket.readyState !== 1) { message('Connexion ou réponse attendue. Aucune action rejouée automatiquement.'); return; }
    try { socket.send(JSON.stringify(data)); waiting = true; message('Action envoyée, attente du serveur…'); }
    catch (ignore) { waiting = false; message('Envoi impossible. Reconnectez-vous, puis vérifiez l’état de la partie.'); }
  }
  function render() {
    els.lobby.style.display = config.room ? 'none' : 'block';
    els.game.style.display = config.room ? 'block' : 'none';
    els.room.textContent = config.room ? 'Partie ' + config.room : '';
    els.hand.innerHTML = ''; els.opponents.innerHTML = '';
    els.colors.style.display = pending ? 'block' : 'none';
    if (!state) { els.top.textContent = 'En attente de l’état de la partie'; els.summary.textContent = ''; els.again.style.display = 'none'; els.draw.disabled = true; els.start.disabled = true; return; }
    var myTurn = state.status === 'playing' && state.yourTurn && !state.winner;
    els.top.textContent = state.top ? label(state.top) + (state.top.chosenColor ? ' · Couleur choisie : ' + NAMES[state.top.chosenColor] : '') : 'UNO';
    els.summary.textContent = state.winner ? (state.winner === 'you' ? 'Vous gagnez !' : 'Un adversaire gagne la partie.') :
      (state.status === 'waiting' ? 'En attente : ' + state.joined + '/' + state.humans + ' joueurs humains.' : (myTurn ? 'À vous de jouer !' : 'Tour adverse.') + ' Vous : ' + state.you.hand.length + ' cartes.');
    state.you.hand.forEach(function (card) {
      var button = document.createElement('button'); button.type = 'button'; button.className = 'btn uno-card';
      button.textContent = label(card); button.setAttribute('data-uno-card', card.id); button.disabled = !myTurn;
      els.hand.appendChild(button);
    });
    state.opponents.forEach(function (opponent, i) {
      var text = document.createElement('p');
      text.textContent = (opponent.ai ? 'IA' : 'Adversaire') + ' ' + (i + 1) + ' : ' + opponent.count + ' cartes' + (opponent.turn ? ' · Joue' : '');
      els.opponents.appendChild(text);
    });
    els.draw.disabled = !myTurn;
    els.start.disabled = !state.canStart || !!state.winner || state.status !== 'waiting';
    els.mode.disabled = state.status !== 'waiting'; els.mode.value = state.mode;
    els.again.style.display = state.winner ? 'inline-block' : 'none';
  }
  function validState(data) {
    if (!data || (data.status !== 'waiting' && data.status !== 'playing') || !data.you || !(data.you.hand instanceof Array) ||
        data.you.hand.length > 2000 || !(data.opponents instanceof Array) || data.opponents.length > 13 ||
        typeof data.yourTurn !== 'boolean' || integer(data.joined, 0, 10, -1) < 0 || integer(data.humans, 1, 10, -1) < 0) { return false; }
    if (data.top && (!cardValid(data.top) || (data.top.chosenColor && ['red', 'yellow', 'green', 'blue'].indexOf(data.top.chosenColor) === -1))) { return false; }
    var i;
    for (i = 0; i < data.you.hand.length; i++) { if (!cardValid(data.you.hand[i])) { return false; } }
    for (i = 0; i < data.opponents.length; i++) {
      if (!data.opponents[i] || integer(data.opponents[i].count, 0, 2000, -1) < 0) { return false; }
    }
    return true;
  }
  function connect() {
    stop(); state = null; pending = ''; render();
    if (!active || !config.room) { return; }
    if (!window.WebSocket) { message('WebSocket indisponible : ce navigateur ne permet pas le jeu multijoueur.'); return; }
    if (!player) { message('Identité de partie absente. Revenez aux parties et rejoignez-en une.'); return; }
    var version = generation;
    try {
      socket = new window.WebSocket('wss://infiniuno.toto42perso.workers.dev/room/' + encodeURIComponent(config.room) +
        '?player=' + encodeURIComponent(player) + '&h=' + config.humans + '&a=' + config.ai + '&d=' + encodeURIComponent(config.level));
      socket.onopen = function () { if (generation === version) { message('Connecté. Réception de la partie…'); } };
      socket.onmessage = function (event) {
        if (generation !== version) { return; }
        var data;
        try { data = JSON.parse(event.data); } catch (ignore) { message('Message de partie illisible.'); return; }
        if (data.type === 'error') { waiting = false; pending = ''; render(); message(typeof data.message === 'string' ? data.message.substring(0, 400) : 'Action refusée.'); return; }
        if (data.type !== 'state' || !validState(data)) { message('État de partie inattendu. Aucune carte modifiée.'); return; }
        waiting = false; pending = ''; reconnects = 0; state = data;
        config.humans = data.humans; config.ai = integer(data.aiN, 0, 4, config.ai);
        if (['none', 'simple', 'hard'].indexOf(data.level) !== -1) { config.level = data.level; }
        if (data.winner && config.lastResult !== config.room) {
          var results = window.InkOS.loadJson('uno_history', { items: [] }) || {}; results.items = results.items instanceof Array ? results.items : [];
          results.items.push({ room: config.room, won: data.winner === 'you', at: new Date().getTime(), level: config.level, mode: data.mode === 'full' ? 'full' : 'seven' });
          window.InkOS.saveJson('uno_history', results); config.lastResult = config.room; stats();
        } else if (!data.winner && data.status === 'playing') { config.lastResult = ''; }
        state.mode = data.mode === 'full' ? 'full' : 'seven'; config.mode = state.mode; save(); render(); message('État reçu du serveur.');
      };
      socket.onerror = function () { if (generation === version) { message('Erreur WebSocket ou TLS. Vérifiez le Worker et votre connexion.'); } };
      socket.onclose = function () {
        if (generation !== version || !active) { return; }
        socket = null; waiting = false;
        if (state && state.winner) { return; }
        if (reconnects >= 3) { message('Connexion interrompue. Utilisez Reconnecter. Aucune action n’est rejouée.'); return; }
        reconnects++; message('Connexion interrompue, tentative de reconnexion ' + reconnects + '/3…');
        retry = window.setTimeout(connect, 2000);
      };
      message('Connexion sécurisée à la partie…');
    } catch (ignoreConnect) { socket = null; message('Connexion WebSocket non prise en charge ou refusée.'); }
  }
  function ensurePlayer(callback) {
    if (player) { callback(); return; }
    var version = generation;
    request = window.InkWorkers.request('uno', 'POST', '/api/player', {}, function (error, data) {
      if (generation !== version) { return; }
      request = null;
      if (error || typeof data.player !== 'string' || !/^[a-zA-Z0-9-]{16,100}$/.test(data.player)) {
        message(error || 'Identité invalide. Installez l’adaptateur UNO (/api/player) fourni dans le dépôt.'); return;
      }
      player = data.player;
      try { window.sessionStorage.setItem('ink_uno_player', player); } catch (ignore) {}
      callback();
    });
  }
  function join(room, humans, ai, level) {
    if (!/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(room)) { message('Code de partie invalide : six caractères, sans I, O, 0 ni 1.'); return; }
    stop(); config.room = room; config.lastRoom = room; config.humans = integer(humans, 1, 10, 2); config.ai = integer(ai, 0, 4, 0);
    config.level = ['none', 'simple', 'hard'].indexOf(level) !== -1 ? level : 'simple'; save();
    state = null; pending = ''; els.link.textContent = ''; render();
    message('Préparation du joueur…'); ensurePlayer(connect);
  }
  function loadRooms() {
    stop(); var version = generation; message('Chargement des parties…');
    request = window.InkWorkers.request('uno', 'GET', '/api/rooms', null, function (error, data) {
      if (generation !== version) { return; }
      request = null;
      if (error) { message(error); return; }
      if (!(data instanceof Array)) { message('Liste des parties invalide.'); return; }
      els.rooms.innerHTML = '';
      data.slice(0, 40).forEach(function (room) {
        if (!room || typeof room.code !== 'string' || !/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(room.code)) { return; }
        var button = document.createElement('button'); button.type = 'button'; button.className = 'btn btn-block';
        button.textContent = 'Rejoindre ' + room.code + ' · ' + integer(room.players, 0, 10, 0) + '/' + integer(room.max, 1, 10, 2) + ' joueurs · ' + integer(room.ai, 0, 4, 0) + ' IA';
        window.InkOS.bindTap(button, function () { join(room.code, room.max, room.ai, room.level); }); els.rooms.appendChild(button);
      });
      message(els.rooms.childNodes.length ? 'Choisissez une partie.' : 'Aucune partie disponible. Créez-en une.');
    });
  }
  function create() {
    stop(); var version = generation;
    var humans = Number(els.humans.value); var ai = Number(els.ai.value);
    if (humans + ai < 2) { ai = 1; els.ai.value = '1'; }
    message('Création de la partie…');
    request = window.InkWorkers.request('uno', 'POST', '/api/rooms', { humans: humans, ai: ai, level: ai ? els.level.value : '' }, function (error, data) {
      if (generation !== version) { return; }
      request = null;
      if (error) { message(error); return; }
      if (typeof data.room !== 'string') { message('Réponse de création invalide.'); return; }
      join(data.room, data.humans, data.aiN, data.level);
    });
  }
  function stats() {
    var box = document.getElementById('uno-stats'); if (!box) { return; } box.innerHTML = '';
    var data = window.InkOS.loadJson('uno_history', {}) || {}; var rows = data.items instanceof Array ? data.items : [];
    var score = document.createElement('h2'); score.textContent = rows.filter(function (r) { return r && r.won; }).length + ' victoire(s) sur ' + rows.length + ' partie(s)'; box.appendChild(score);
    rows.slice().reverse().forEach(function (r) { if (!r) { return; } var p = document.createElement('p'); p.textContent = r.room + ' · ' + (r.won ? 'Victoire' : 'Défaite') + ' · ' + new Date(r.at).toLocaleString(); box.appendChild(p); });
  }
  function init(container) {
    container.setAttribute('data-draft-ignore', 'true');
    var stored = window.InkOS.loadJson('uno_state', null);
    if (stored && typeof stored === 'object') {
      config.room = typeof stored.room === 'string' && /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(stored.room) ? stored.room : '';
      config.lastRoom = typeof stored.lastRoom === 'string' && /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(stored.lastRoom) ? stored.lastRoom : config.room;
      config.lastResult = typeof stored.lastResult === 'string' ? stored.lastResult : '';
      config.humans = integer(stored.humans, 1, 10, 2); config.ai = integer(stored.ai, 0, 4, 0);
      config.level = ['none', 'simple', 'hard'].indexOf(stored.level) !== -1 ? stored.level : 'simple'; config.mode = stored.mode === 'full' ? 'full' : 'seven';
    }
    try { player = window.sessionStorage.getItem('ink_uno_player') || ''; } catch (ignore) {}
    if (!/^[a-zA-Z0-9-]{16,100}$/.test(player)) { player = ''; }
    var html = '<h1>Infini UNO</h1><button class="btn" type="button" id="uno-resume">Reprendre le dernier salon</button><button class="btn" type="button" id="uno-stats-toggle">Mes résultats</button><div id="uno-stats" style="display:none;"></div><p id="uno-status" role="status"></p>' +
      '<div id="uno-lobby"><div class="panel"><h2>Nouvelle partie</h2><label for="uno-humans">Joueurs humains</label><select id="uno-humans">';
    var i;
    for (i = 1; i <= 10; i++) { html += '<option value="' + i + '">' + i + '</option>'; }
    html += '</select><label for="uno-ai">IA (au moins une si vous jouez seul)</label><select id="uno-ai">';
    for (i = 0; i <= 4; i++) { html += '<option value="' + i + '">' + i + '</option>'; }
    html += '</select><label for="uno-level">Difficulté IA</label><select id="uno-level"><option value="none">Aléatoire</option><option value="simple">Simple</option><option value="hard">Dure</option></select>' +
      '<button class="btn" id="uno-create" type="button">Créer la partie</button></div><label for="uno-code">Code de partie à rejoindre</label><input id="uno-code" maxlength="6" type="text">' +
      '<button class="btn" id="uno-join" type="button">Rejoindre ce code</button><button class="btn" id="uno-refresh" type="button">Actualiser les parties</button><div id="uno-rooms"></div></div>' +
      '<div id="uno-game" style="display:none;"><h2 id="uno-room"></h2><p id="uno-summary"></p><div class="panel" id="uno-top"></div><div id="uno-opponents"></div>' +
      '<label for="uno-mode">Main de départ (partagée avec les joueurs)</label><select id="uno-mode"><option value="seven">7 cartes</option><option value="full">Deck entier (53 cartes)</option></select>' +
      '<button class="btn" id="uno-start" type="button">Lancer la partie</button><button class="btn" id="uno-draw" type="button">Piocher</button>' +
      '<button class="btn" id="uno-reconnect" type="button">Reconnecter</button><button class="btn" id="uno-invite" type="button">Inviter</button><p id="uno-link"></p>' +
      '<div class="panel" id="uno-colors" style="display:none;"><h2>Choisir la couleur du joker</h2>';
    ['red', 'yellow', 'green', 'blue'].forEach(function (color) { html += '<button class="btn" type="button" data-uno-color="' + color + '">' + NAMES[color] + '</button>'; });
    html += '<button class="btn" id="uno-cancel-color" type="button">Annuler</button></div><div id="uno-hand"></div>' +
      '<button class="btn" id="uno-leave" type="button">Retour aux parties</button><button class="btn" id="uno-again" type="button" style="display:none;">Nouvelle partie</button></div>';
    container.innerHTML = html;
    ['status', 'lobby', 'game', 'room', 'hand', 'opponents', 'colors', 'top', 'summary', 'draw', 'start', 'mode', 'again', 'rooms', 'humans', 'ai', 'level', 'code', 'link'].forEach(function (id) { els[id] = document.getElementById('uno-' + id); });
    els.humans.value = String(config.humans); els.ai.value = String(config.ai); els.level.value = config.level;
    function saveForm() { config.humans = Number(els.humans.value); config.ai = Number(els.ai.value); config.level = els.level.value; save(); }
    [els.humans, els.ai, els.level].forEach(function (field) { field.addEventListener('change', saveForm, false); });
    window.InkOS.bindTap(document.getElementById('uno-resume'), function () { if (config.lastRoom) { join(config.lastRoom, config.humans, config.ai, config.level); } else { message('Aucun salon précédent.'); } });
    window.InkOS.bindTap(document.getElementById('uno-stats-toggle'), function () { var box = document.getElementById('uno-stats'); box.style.display = box.style.display === 'none' ? 'block' : 'none'; stats(); });
    window.InkOS.bindTap(document.getElementById('uno-create'), create);
    window.InkOS.bindTap(document.getElementById('uno-join'), function () { join(els.code.value.toUpperCase(), els.humans.value, els.ai.value, els.level.value); });
    window.InkOS.bindTap(document.getElementById('uno-refresh'), loadRooms);
    window.InkOS.bindTap(els.start, function () { send({ type: 'start', mode: els.mode.value }); });
    els.mode.addEventListener('change', function () { send({ type: 'mode', mode: els.mode.value }); }, false);
    window.InkOS.bindTap(els.draw, function () { send({ type: 'draw' }); });
    window.InkOS.bindTap(document.getElementById('uno-reconnect'), function () { reconnects = 0; connect(); });
    window.InkOS.bindTap(document.getElementById('uno-invite'), function () {
      els.link.textContent = 'Code : ' + config.room + ' · Lien public (sans identifiant joueur) : https://infiniuno.toto42perso.workers.dev/low?room=' +
        config.room + '&h=' + config.humans + '&a=' + config.ai + '&d=' + config.level;
    });
    function leave() { stop(); config.room = ''; state = null; pending = ''; els.link.textContent = ''; save(); render(); loadRooms(); }
    window.InkOS.bindTap(document.getElementById('uno-leave'), leave); window.InkOS.bindTap(els.again, leave);
    window.InkOS.bindTap(els.hand, function (event) {
      var node = event.target;
      var id = node && node.getAttribute && node.getAttribute('data-uno-card');
      if (!id || !state || !state.yourTurn || waiting) { return; }
      state.you.hand.forEach(function (card) {
        if (card.id !== id) { return; }
        if (card.color === 'wild') { pending = id; render(); } else { send({ type: 'play', id: id }); }
      });
    });
    window.InkOS.bindTap(els.colors, function (event) {
      var color = event.target.getAttribute && event.target.getAttribute('data-uno-color');
      if (color && pending && ['red', 'yellow', 'green', 'blue'].indexOf(color) !== -1) { var id = pending; pending = ''; render(); send({ type: 'play', id: id, color: color }); }
    });
    window.InkOS.bindTap(document.getElementById('uno-cancel-color'), function () { pending = ''; render(); });
    render();
  }
  window.InkOS.registerApp({ id: 'uno', title: 'Infini UNO', shortTitle: 'Infini UNO', icon: 'UNO', init: init,
    onShow: function () { active = true; reconnects = 0; if (config.room && player) { connect(); } else { config.room = ''; render(); loadRooms(); } },
    onHide: function () { active = false; stop(); }, onClose: function () { active = false; stop(); state = null; pending = ''; render(); }, onSave: save });
})(window, document);
