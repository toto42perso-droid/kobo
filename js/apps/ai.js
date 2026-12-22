/* IA Puter / Gemini en ES5 : aucun SDK moderne, sauvegarde locale et copie du jeton sur demande. */
(function (window, document) {
  'use strict';
  var els = {};
  var activeXhr = null;
  var history = [];
  var threads = { items: [], active: {} };
  var threadCounter = 0;
  function threadId() { threadCounter++; return 'chat_' + new Date().getTime() + '_' + threadCounter + '_' + Math.floor(Math.random() * 1000000); }
  function normalizeThreads(items) {
    return items.filter(function (r) { return r && typeof r.id === 'string' && (r.provider === 'puter' || r.provider === 'gemini') && typeof r.name === 'string' && r.history instanceof Array; }).map(function (r) {
      return { id: r.id, provider: r.provider, name: r.name, draft: typeof r.draft === 'string' ? r.draft : '', history: r.history.filter(function (m) { return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'; }) };
    });
  }
  function threadMenu() {
    var select = document.getElementById('ai-conversations'); if (!select) { return; } select.innerHTML = '';
    threads.items.forEach(function (row) { if (row.provider !== selectedProvider) { return; } var option = document.createElement('option'); option.value = row.id; option.textContent = row.name; option.selected = threads.active[selectedProvider] === row.id; select.appendChild(option); });
  }
  function saveThreads() {
    var row = threads.items.filter(function (r) { return r.id === threads.active[selectedProvider] && r.provider === selectedProvider; })[0];
    if (!row) { row = { id: threadId(), provider: selectedProvider, name: 'Conversation ' + (threads.items.filter(function (r) { return r.provider === selectedProvider; }).length + 1) }; threads.items.push(row); threads.active[selectedProvider] = row.id; }
    row.history = history; row.draft = els.input.value; var stored = window.InkOS.saveJson('ai_threads_v1', threads); threadMenu(); return stored;
  }
  var selectedProvider = 'puter';
  var sessions = { puter: { history: [], draft: '' }, gemini: { history: [], draft: '' } };
  var DEFAULT_MODEL = 'cognitivecomputations/dolphin-mistral-24b-venice-edition';
  var authPopup = null;
  var authId = '';
  var authTimer = null;
  var authPoll = null;
  var tabAuthXhr = null;
  var localTrigger = null;
  var TAB_AUTH_KEY = 'ink_puter_tab_auth_v1';
  var PUTER_ORIGIN = 'https://puter.com';
  var PUTER_API = 'https://api.puter.com/drivers/call';

  function status(text) {
    els.status.textContent = text;
    if (els.localStatus) { els.localStatus.textContent = text; }
  }
  function renderHistory() {
    els.log.innerHTML = '';
    var i;
    for (i = 0; i < history.length; i++) {
      var search = document.getElementById('ai-history-search');
      if (search && history[i].content.toLowerCase().indexOf(search.value.toLowerCase()) < 0) { continue; }
      var block = document.createElement('div');
      block.className = 'panel'; block.style.whiteSpace = 'pre-wrap';
      block.appendChild(document.createTextNode((history[i].role === 'user' ? 'Vous' :
        (selectedProvider === 'puter' ? 'Puter' : 'Google Gemini')) + ' :\n' + history[i].content));
      els.log.appendChild(block);
    }
  }
  function saveAi() {
    if (!els.provider) { return true; }
    sessions[selectedProvider] = { history: history, draft: els.input.value };
    var data = { version: 1, provider: selectedProvider, sessions: sessions,
      puterModel: els.puterModel.value, geminiModel: els.model.value,
      remember: els.remember.checked };
    if (data.remember) { data.credentials = { puter: els.token.value, gemini: els.key.value }; }
    var threadsSaved = saveThreads();
    var saved = window.InkOS.saveJson('ai_state_v3', data);
    saved = saved && threadsSaved;
    els.saveStatus.textContent = saved ? 'Sauvegarde locale à jour.' :
      'ÉCHEC de sauvegarde : stockage plein ou indisponible. Exportez vos données avant de quitter.';
    return saved;
  }
  function loadAi() {
    var saved = window.InkOS.loadJson('ai_state_v3', null);
    if (!saved || typeof saved !== 'object') { return; }
    var providers = ['puter', 'gemini'];
    var i;
    for (i = 0; i < providers.length; i++) {
      var id = providers[i];
      var source = saved.sessions && saved.sessions[id];
      if (!source || typeof source !== 'object') { continue; }
      var messages = [];
      var j;
      for (j = 0; source.history instanceof Array && j < source.history.length; j++) {
        var message = source.history[j];
        if (message && (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string') {
          messages.push({ role: message.role, content: message.content });
        }
      }
      sessions[id] = { history: messages, draft: typeof source.draft === 'string' ? source.draft : '' };
    }
    selectedProvider = saved.provider === 'gemini' ? 'gemini' : 'puter';
    els.provider.value = selectedProvider;
    els.puterModel.value = typeof saved.puterModel === 'string' ? saved.puterModel : DEFAULT_MODEL;
    els.model.value = typeof saved.geminiModel === 'string' ? saved.geminiModel : 'gemini-2.5-flash';
    els.remember.checked = saved.remember !== false;
    if (els.remember.checked && saved.credentials) {
      els.token.value = typeof saved.credentials.puter === 'string' ? saved.credentials.puter : '';
      els.key.value = typeof saved.credentials.gemini === 'string' ? saved.credentials.gemini : '';
    }
  }
  function displayProvider() {
    var isPuter = selectedProvider === 'puter';
    els.puterPanel.style.display = isPuter ? 'block' : 'none';
    els.geminiPanel.style.display = isPuter ? 'none' : 'block';
    els.send.textContent = isPuter ? 'Envoyer à Puter' : 'Envoyer à Gemini';
    history = sessions[selectedProvider].history;
    els.input.value = sessions[selectedProvider].draft;
    renderHistory(); threadMenu();
  }
  function copyCredential(field) {
    if (!field.value) { status('Aucun identifiant à copier. Connectez le compte ou saisissez votre clé.'); return; }
    els.copyPanel.style.display = 'block';
    els.copyValue.value = field.value;
    els.copyValue.focus(); els.copyValue.select();
    if (els.copyValue.setSelectionRange) { els.copyValue.setSelectionRange(0, els.copyValue.value.length); }
    var copied = false;
    try { copied = !!document.execCommand && document.execCommand('copy'); } catch (e) {}
    if (copied) {
      els.copyValue.value = ''; els.copyPanel.style.display = 'none';
      status('Identifiant copié. Ne le partagez pas : il permet d’utiliser votre compte.');
    } else { status('Copie automatique non prise en charge. Le texte est sélectionné : utilisez Copier dans le menu du navigateur, puis Masquer.'); }
  }
  function cleanupAuth(closePopup) {
    window.removeEventListener('message', receiveAuth, false);
    if (authTimer) { window.clearTimeout(authTimer); authTimer = null; }
    if (authPoll) { window.clearInterval(authPoll); authPoll = null; }
    if (closePopup && authPopup) { try { authPopup.close(); } catch (e) {} }
    authPopup = null;
    authId = '';
  }
  function receiveAuth(event) {
    var data = event.data;
    if (event.origin !== PUTER_ORIGIN || !authPopup || event.source !== authPopup ||
        !data || typeof data !== 'object') { return; }
    /* Avec no-referrer, Puter attend cette poignée de main pour connaître
       l'origine de l'application. Ne renvoyer ni URL ni identifiant secret. */
    if (data.msg === 'requestOrigin') {
      try { authPopup.postMessage({ msg: 'originResponse' }, PUTER_ORIGIN); }
      catch (ignore) { status('Échange avec la fenêtre Puter impossible. Fermez-la puis réessayez la connexion.'); }
      return;
    }
    if (data.msg !== 'puter.token' || data.msg_id !== authId) { return; }
    var token = data.success && typeof data.token === 'string' ? data.token : '';
    cleanupAuth(true);
    if (!token || token.length > 16384) { status('Connexion Puter refusée ou annulée.'); return; }
    els.token.value = token;
    saveAi();
    status('Compte Puter connecté pour cette session. Vous pouvez envoyer votre question.');
  }
  function localConnectionRequired() {
    var agent = window.navigator.userAgent || '';
    var webkit = /AppleWebKit\/(\d+(?:\.\d+)?)/.exec(agent);
    /* Le navigateur WebKit 538 de la liseuse ne peut pas exécuter le GUI
       moderne de Puter. Ne pas lui ouvrir une page blanche. */
    /* Chromium conserve 537.36 dans son UA même sur les versions récentes. */
    if (webkit && parseFloat(webkit[1]) < 600 && !/(Chrome|Chromium|CriOS|Edg|OPR)\//.test(agent)) { return true; }
    try {
      var crypto = window.crypto || window.msCrypto || window.webkitCrypto;
      return !crypto || !crypto.getRandomValues || !window.Uint32Array;
    } catch (ignore) { return true; }
  }
  function showLocalConnection(reason) {
    stop();
    localTrigger = document.activeElement;
    els.localInput.value = '';
    els.localLogin.style.display = 'block';
    els.localLogin.scrollTop = 0;
    status((reason ? reason + ' ' : '') + 'Connexion locale : saisissez un nouveau jeton Puter obtenu sur PC ou téléphone, puis appuyez sur « Enregistrer et utiliser ce jeton ». Un jeton révoqué doit être remplacé.');
    try {
      els.localInput.focus();
    } catch (ignore) {}
  }
  function closeLocalConnection() {
    els.localInput.value = '';
    els.localLogin.style.display = 'none';
    try { if (localTrigger && localTrigger.focus) { localTrigger.focus(); } } catch (ignore) {}
    localTrigger = null;
  }
  function applyLocalToken(value) {
    var token = (typeof value === 'string' ? value : els.token.value).replace(/^\s+|\s+$/g, '');
    if (!token || token.length > 16384 || /[\s\x00-\x1f\x7f]/.test(token)) {
      status('Saisissez seulement un jeton Puter valide, sans préfixe Bearer ni espace.'); return;
    }
    stop();
    els.token.value = token;
    els.localInput.value = '';
    selectedProvider = 'puter'; els.provider.value = 'puter';
    els.puterModel.value = DEFAULT_MODEL;
    displayProvider();
    var saved = saveAi();
    status(!saved ? 'ÉCHEC de sauvegarde : jeton disponible pour cette page seulement. Exportez vos données avant de fermer.' :
      (els.remember.checked ? 'Jeton enregistré localement sans chiffrement et modèle Dolphin sélectionné. ' : 'Jeton conservé en mémoire seulement et modèle Dolphin sélectionné. ') +
      'Utilisez « Vérifier mon accès Puter » : enregistrer ne valide pas l’accès au compte et ne réactive pas une session révoquée.');
  }
  function connectPuter() {
    if (localConnectionRequired()) { showLocalConnection('Navigateur ancien ou connexion sécurisée automatique indisponible.'); return; }
    clearTabAuth();
    cleanupAuth(true);
    var crypto = window.crypto || window.msCrypto || window.webkitCrypto;
    if (!crypto || !crypto.getRandomValues || !window.Uint32Array) {
      status('Connexion automatique non prise en charge. Vous pouvez saisir un jeton Puter obtenu sur un appareil récent.'); return;
    }
    try {
      var random = new window.Uint32Array(4);
      crypto.getRandomValues(random);
      authId = random[0].toString(16) + '-' + random[1].toString(16) + '-' + random[2].toString(16) + '-' + random[3].toString(16);
      window.addEventListener('message', receiveAuth, false);
      authPopup = window.open(PUTER_ORIGIN + '/action/sign-in?embedded_in_popup=true&request_auth=true&msg_id=' +
        encodeURIComponent(authId), 'InkPuterSignIn', 'width=600,height=700');
      if (!authPopup) { cleanupAuth(false); showLocalConnection('Fenêtre de connexion bloquée.'); return; }
      status('Terminez la connexion dans la fenêtre Puter. Si cette page est incompatible avec la liseuse, utilisez un jeton obtenu sur un appareil récent.');
      authTimer = window.setTimeout(function () {
        cleanupAuth(true); status('Connexion Puter expirée après deux minutes. Réessayez ou saisissez un jeton.');
      }, 120000);
      authPoll = window.setInterval(function () {
        if (authPopup && authPopup.closed) { cleanupAuth(false); status('Fenêtre Puter fermée sans connexion.'); }
      }, 1000);
    } catch (e) { cleanupAuth(true); status('Connexion Puter indisponible dans ce navigateur. La saisie locale d’un jeton reste possible.'); }
  }
  function clearTabAuth() {
    if (tabAuthXhr) { var xhr = tabAuthXhr; tabAuthXhr = null; xhr.abort(); }
    try { window.sessionStorage.removeItem(TAB_AUTH_KEY); } catch (ignore) {}
  }
  function connectPuterInTab(event) {
    if (localConnectionRequired()) { event.preventDefault(); showLocalConnection('Connexion sans quitter Ink OS.'); return; }
    /* Le lien natif navigue dans _self et ne transmet que l'origine HTTP,
       jamais le chemin, le fragment ou les paramètres de la page. */
    stop();
    var crypto = window.crypto || window.msCrypto || window.webkitCrypto;
    if (!crypto || !crypto.getRandomValues || !window.Uint32Array) {
      event.preventDefault(); status('Connexion dans cet onglet indisponible : générateur aléatoire sécurisé absent.'); return;
    }
    try {
      var random = new window.Uint32Array(4);
      crypto.getRandomValues(random);
      var hex = '';
      var i;
      for (i = 0; i < random.length; i++) { hex += ('00000000' + random[i].toString(16)).slice(-8); }
      var id = hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-4' + hex.slice(13, 16) + '-' +
        ((parseInt(hex.charAt(16), 16) & 3) | 8).toString(16) + hex.slice(17, 20) + '-' + hex.slice(20);
      var pending = JSON.stringify({ id: id, created: new Date().getTime() });
      window.sessionStorage.setItem(TAB_AUTH_KEY, pending);
      if (window.sessionStorage.getItem(TAB_AUTH_KEY) !== pending) { throw new Error('storage'); }
      if (!saveAi() || (window.InkOS.saveAll && window.InkOS.saveAll() === false)) {
        event.preventDefault(); clearTabAuth();
        status('Départ annulé : sauvegarde locale en échec. Exportez vos données dans Réglages avant de quitter cette page.'); return;
      }
      this.href = PUTER_ORIGIN + '/action/sign-in?embedded_in_popup=true&request_auth=true&cross_origin_isolated=true&msg_id=' +
        encodeURIComponent(id) + '&signin_session=' + encodeURIComponent(id);
      status('Connectez-vous sur Puter, puis utilisez Précédent pour revenir ici rapidement. Le retour tentera de récupérer le jeton.');
    } catch (ignore) {
      event.preventDefault(); clearTabAuth();
      status('Connexion dans cet onglet impossible : le stockage temporaire ou la sauvegarde est indisponible.');
    }
  }
  function resumePuterInTab() {
    if (tabAuthXhr) { return; }
    var pending;
    try { pending = JSON.parse(window.sessionStorage.getItem(TAB_AUTH_KEY) || 'null'); }
    catch (ignore) { clearTabAuth(); return; }
    if (!pending) { return; }
    if (typeof pending.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(pending.id) ||
        typeof pending.created !== 'number' || pending.created > new Date().getTime() || new Date().getTime() - pending.created > 600000) {
      clearTabAuth(); status('Tentative de connexion dans cet onglet expirée ou invalide. Recommencez la connexion.'); return;
    }
    var xhr = new window.XMLHttpRequest();
    tabAuthXhr = xhr;
    status('Retour de Puter : récupération du jeton en cours (15 secondes maximum)...');
    function finish(message, token) {
      if (tabAuthXhr !== xhr) { return; }
      tabAuthXhr = null;
      clearTabAuth();
      if (token) {
        if (activeXhr) { var oldXhr = activeXhr; activeXhr = null; oldXhr.abort(); }
        els.token.value = token;
        selectedProvider = 'puter'; els.provider.value = 'puter';
        displayProvider(); saveAi();
      }
      status(message);
    }
    try {
      xhr.open('POST', 'https://api.puter.com/login/wait', true);
      xhr.timeout = 15000;
      xhr.withCredentials = true;
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4 || tabAuthXhr !== xhr || xhr.status === 0) { return; }
        if (xhr.status < 200 || xhr.status >= 300) {
          finish('Jeton non récupéré au retour de Puter (HTTP ' + xhr.status + '). Terminez la connexion puis revenez rapidement avec Précédent. Vous pouvez réessayer le bouton dans cet onglet.'); return;
        }
        try {
          var data = JSON.parse(xhr.responseText);
          var token = data && data.auth_token;
          if (typeof token !== 'string' || !token || token.length > 16384 || /[\s\x00-\x1f\x7f]/.test(token)) {
            finish('Puter n’a pas transmis de jeton valide. L’ancien identifiant est conservé.'); return;
          }
          finish('Jeton reçu après connexion dans cet onglet. Utilisez « Vérifier mon accès Puter » pour confirmer sa validité.', token);
        } catch (ignoreParse) { finish('Réponse de connexion Puter illisible. L’ancien identifiant est conservé.'); }
      };
      xhr.onerror = function () { finish('Récupération Puter impossible : réseau, TLS ou CORS. L’ancien identifiant est conservé.'); };
      xhr.ontimeout = function () { finish('Récupération Puter expirée. Réessayez la connexion dans cet onglet et revenez rapidement avec Précédent.'); };
      xhr.send(JSON.stringify({ session: pending.id }));
    } catch (ignoreSend) { finish('Récupération du jeton indisponible dans ce navigateur. L’ancien identifiant est conservé.'); }
  }
  function stop() {
    clearTabAuth();
    if (activeXhr) { var xhr = activeXhr; activeXhr = null; xhr.abort(); }
    cleanupAuth(true);
  }
  function contentText(content) {
    if (typeof content === 'string') { return content; }
    var text = '';
    var i;
    if (content instanceof Array) {
      for (i = 0; i < content.length; i++) {
        var part = content[i];
        if (part && typeof part.text === 'string' && (!part.type || part.type === 'text')) { text += part.text; }
      }
    }
    return text;
  }
  function puterReply(data) {
    var result = typeof data.result !== 'undefined' ? data.result : data;
    if (!result) { return ''; }
    if (typeof result === 'string') { return result; }
    if (result.message) { return contentText(result.message.content); }
    if (result.choices && result.choices[0] && result.choices[0].message) {
      return contentText(result.choices[0].message.content);
    }
    return '';
  }
  function puterAuthReason(responseText) {
    var data;
    try { data = JSON.parse(responseText); } catch (ignore) { return ''; }
    if (!data || typeof data !== 'object') { return ''; }
    /* Liste fermée : ne jamais afficher le message brut, qui peut contenir
       un jeton, un identifiant ou des détails renvoyés par le serveur. */
    var error = data.error && typeof data.error === 'object' ? data.error : data;
    var code = error.code || (typeof data.error === 'string' ? data.error : data.code);
    if (code === 'reauth_required') {
      if (error.reason === 'session_expired') { return ' [reauth_required / session_expired] La session a expiré : reconnectez-vous à Puter pour obtenir un nouveau jeton.'; }
      if (error.reason === 'session_revoked') { return ' [reauth_required / session_revoked] La session a été révoquée : reconnectez-vous à Puter.'; }
      return ' [reauth_required] Puter exige une nouvelle connexion, même si cet identifiant fonctionnait auparavant.';
    }
    if (code === 'token_auth_failed') { return ' [token_auth_failed] Puter ne reconnaît pas cet identifiant. Utilisez un jeton Puter, et non une clé Gemini ou d’un autre fournisseur.'; }
    if (code === 'token_missing') { return ' [token_missing] Puter indique ne pas avoir reçu de jeton d’authentification.'; }
    return '';
  }
  function verifyPuter() {
    if (activeXhr || tabAuthXhr) { status('Une requête est déjà en cours. Arrêtez-la ou attendez sa fin avant de vérifier l’accès.'); return; }
    var credential = els.token.value.replace(/^\s+|\s+$/g, '');
    if (!credential) { status('Saisissez votre jeton Puter ou connectez votre compte avant la vérification.'); return; }
    if (/[\s\x00-\x1f\x7f]/.test(credential)) { status('Format incorrect : collez seulement le jeton Puter, sans préfixe Bearer, espace ni retour à la ligne.'); return; }
    var xhr = new window.XMLHttpRequest();
    activeXhr = xhr;
    status('Vérification de l’accès Puter, sans question ni appel au modèle IA...');
    function finish(text) {
      if (activeXhr !== xhr) { return; }
      activeXhr = null; status(text);
    }
    try {
      xhr.open('GET', 'https://api.puter.com/whoami', true);
      xhr.timeout = 30000;
      xhr.withCredentials = true;
      xhr.setRequestHeader('Authorization', 'Bearer ' + credential);
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4 || activeXhr !== xhr || xhr.status === 0) { return; }
        if (xhr.status < 200 || xhr.status >= 300) {
          var reason = puterAuthReason(xhr.responseText);
          finish('Vérification Puter HTTP ' + xhr.status + '.' + (reason ||
            (xhr.status === 401 ? ' Puter refuse cet identifiant pour l’accès au compte. Vérifiez son origine ou reconnectez-vous. Ce test ne fait pas appel à Dolphin.' : ' L’accès au compte n’a pas pu être confirmé.')));
          return;
        }
        try {
          var data = JSON.parse(xhr.responseText);
          if (!data || data.error || data.success === false || typeof data.uuid !== 'string' || !data.uuid) {
            finish('Réponse de vérification Puter inattendue : accès non confirmé.'); return;
          }
          finish('Accès au compte Puter confirmé. Ce test ne valide pas encore le modèle Dolphin ni ses quotas. Vous pouvez envoyer une question pour tester l’IA.');
        } catch (ignore) { finish('Réponse de vérification Puter illisible : accès non confirmé.'); }
      };
      xhr.onerror = function () { finish('Vérification Puter impossible : erreur réseau, TLS ou CORS. Cela ne prouve pas que le jeton est incorrect.'); };
      xhr.ontimeout = function () { finish('Vérification Puter : délai dépassé. Aucun nouvel essai automatique.'); };
      xhr.send(null);
    } catch (ignoreSend) { finish('Vérification Puter impossible dans ce navigateur. Aucun identifiant n’a été affiché.'); }
  }
  function send() {
    if (activeXhr || tabAuthXhr) { return; }
    var provider = els.provider.value;
    var isPuter = provider === 'puter';
    var label = isPuter ? 'Puter' : 'Google Gemini';
    var prompt = els.input.value.replace(/^\s+|\s+$/g, '');
    var credential = (isPuter ? els.token.value : els.key.value).replace(/^\s+|\s+$/g, '');
    var model = (isPuter ? els.puterModel.value : els.model.value).replace(/^\s+|\s+$/g, '');
    if (!prompt) { status('Saisissez une question.'); return; }
    if (!credential) { status(isPuter ? 'Connectez votre compte Puter ou saisissez un jeton Puter avant d’envoyer.' : 'Saisissez votre clé API Gemini.'); return; }
    if (!isPuter && !/^[a-zA-Z0-9._-]+$/.test(model)) { status('Identifiant de modèle Gemini invalide.'); return; }
    if (isPuter && /[\s\x00-\x1f\x7f]/.test(credential)) { status('Format incorrect : collez seulement le jeton Puter, sans préfixe Bearer, espace ni retour à la ligne.'); return; }
    saveAi();
    var messages = history.concat([{ role: 'user', content: prompt }]);
    var body;
    var endpoint;
    var i;
    if (isPuter) {
      var args = { messages: messages.slice(-13), stream: false };
      if (model) { args.model = model; }
      body = { interface: 'puter-chat-completion', driver: 'ai-chat', method: 'complete',
        test_mode: false, auth_token: credential, args: args };
      endpoint = PUTER_API;
    } else {
      var contents = [];
      for (i = Math.max(0, messages.length - 13); i < messages.length; i++) {
        contents.push({ role: messages[i].role === 'assistant' ? 'model' : 'user', parts: [{ text: messages[i].content }] });
      }
      body = { contents: contents };
      endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
    }
    var xhr = new window.XMLHttpRequest();
    activeXhr = xhr;
    status('Requête vers ' + label + ' en cours...');
    function finish(text) {
      if (activeXhr !== xhr) { return; }
      activeXhr = null; status(text);
    }
    try {
      xhr.open('POST', endpoint, true);
      xhr.timeout = 60000;
      xhr.setRequestHeader('Content-Type', isPuter ? 'text/plain;actually=json' : 'application/json');
      if (isPuter) { xhr.withCredentials = true; }
      else { xhr.setRequestHeader('x-goog-api-key', credential); }
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4 || activeXhr !== xhr) { return; }
        if (xhr.status === 0) { return; } /* onerror/ontimeout donne la cause réseau. */
        if (xhr.status < 200 || xhr.status >= 300) {
          var reason = xhr.status === 401 || xhr.status === 403 ? ' Reconnectez le compte ou vérifiez le jeton/la clé et les permissions.' :
            (xhr.status === 402 || xhr.status === 429 ? ' Vérifiez les quotas ou le solde du compte.' : ' Vérifiez la connexion et le modèle choisi.');
          if (isPuter && (xhr.status === 401 || xhr.status === 403)) { reason = puterAuthReason(xhr.responseText) || ' Authentification refusée pour cet appel IA. Utilisez « Vérifier mon accès Puter » pour tester séparément l’accès au compte.'; }
          finish('Erreur ' + label + ' HTTP ' + xhr.status + '.' + reason); return;
        }
        try {
          var data = JSON.parse(xhr.responseText);
          if (!data || data.success === false || data.error) {
            finish(label + ' a refusé la requête. Vérifiez le compte, les permissions, le modèle et les quotas.'); return;
          }
          var text = '';
          if (isPuter) { text = puterReply(data); }
          else {
            var candidate = data.candidates && data.candidates[0];
            var parts = candidate && candidate.content && candidate.content.parts;
            for (i = 0; parts && i < parts.length; i++) { if (typeof parts[i].text === 'string') { text += parts[i].text; } }
          }
          if (!text) { finish(label + ' n’a pas renvoyé de texte (filtrage ou format non pris en charge).'); return; }
          history = messages.concat([{ role: 'assistant', content: text }]);
          if (els.input.value === prompt) { els.input.value = ''; }
          saveAi(); renderHistory();
          finish('Réponse ' + label + ' reçue.');
        } catch (e) { finish('Réponse ' + label + ' illisible.'); }
      };
      xhr.onerror = function () { finish('Erreur réseau, TLS ou CORS vers ' + label + '. Aucun relais tiers n’est utilisé pour vos identifiants.'); };
      xhr.ontimeout = function () { finish('Délai dépassé (60 secondes). La requête n’est pas renvoyée automatiquement.'); };
      xhr.send(JSON.stringify(body));
    } catch (e) { finish('Impossible d’envoyer la requête vers ' + label + '.'); }
  }
  function updateProvider() {
    stop();
    saveAi();
    selectedProvider = els.provider.value === 'gemini' ? 'gemini' : 'puter';
    displayProvider(); saveAi();
    status('Conversation ' + (selectedProvider === 'puter' ? 'Puter' : 'Gemini') + ' restaurée. Les historiques restent séparés.');
  }
  function init(container) {
    container.innerHTML = '<div class="panel"><h2>Assistant IA</h2>' +
      '<label for="ai-conversations">Conversations</label><select id="ai-conversations"></select><input id="ai-conversation-name" aria-label="Nom de la conversation" type="text"><button class="btn" type="button" id="ai-new-conversation">Nouvelle conversation</button><button class="btn" type="button" id="ai-rename-conversation">Renommer</button><button class="btn" type="button" id="ai-export-conversation">Exporter</button>' +
      '<label for="ai-provider" class="field-label">Service</label>' +
      '<select id="ai-provider"><option value="puter">Puter (compte Puter)</option><option value="gemini">Google Gemini (clé API)</option></select>' +
      '<div id="ai-puter-panel"><p>Puter fournit les modèles IA depuis votre compte, sans clé du fournisseur du modèle. La connexion, les quotas et les éventuels frais restent gérés par Puter.</p>' +
      '<button class="btn" type="button" id="ai-puter-connect">Se connecter à Puter</button>' +
      '<a class="btn" role="button" id="ai-puter-connect-tab" href="https://puter.com/" target="_self" referrerpolicy="origin">Se connecter dans cet onglet</a>' +
      '<div id="ai-local-login" class="reader-login-screen" role="dialog" aria-modal="true" aria-labelledby="ai-local-title" style="display:none;"><h2 id="ai-local-title">Connexion sur la liseuse</h2><button class="btn btn-block" type="button" id="ai-local-close">Fermer et revenir à l’assistant</button><p>Ne partagez pas votre jeton. Aucun mot de passe Puter n’est demandé.</p><label class="field-label" for="ai-local-token">Saisir le nouveau jeton Puter</label><input id="ai-local-token" type="password" autocomplete="off" spellcheck="false" autocapitalize="none" data-draft-ignore="true"><button class="btn btn-block" type="button" id="ai-local-save">Enregistrer ce jeton et sélectionner Dolphin</button><p>La mémorisation suit la case de l’assistant. Les identifiants mémorisés sont stockés sans chiffrement. Enregistrer ne confirme pas leur validité.</p><p id="ai-local-status" class="status-strip" role="status" aria-live="polite"></p></div>' +
      '<button class="btn" type="button" id="ai-puter-verify">Vérifier mon accès Puter</button>' +
      '<label for="ai-puter-token" class="field-label">Jeton Puter</label>' +
      '<input id="ai-puter-token" type="password" autocomplete="off" spellcheck="false" autocapitalize="none">' +
      '<button class="btn btn-block" type="button" id="ai-puter-apply">Enregistrer et utiliser ce jeton</button>' +
      '<button class="btn" type="button" id="ai-token-show" aria-pressed="false">Afficher le jeton</button>' +
      '<button class="btn" type="button" id="ai-token-copy">Copier mon jeton Puter</button>' +
      '<label for="ai-puter-model" class="field-label">Modèle Puter (facultatif)</label>' +
      '<input id="ai-puter-model" type="text" value="' + DEFAULT_MODEL + '" maxlength="160">' +
      '<p>Ne partagez jamais votre jeton dans une conversation.</p></div>' +
      '<div id="ai-gemini-panel" style="display:none;"><label for="ai-key" class="field-label">Clé API Gemini</label>' +
      '<input id="ai-key" type="password" autocomplete="off">' +
      '<button class="btn" type="button" id="ai-key-show" aria-pressed="false">Afficher la clé</button>' +
      '<button class="btn" type="button" id="ai-key-copy">Copier ma clé Gemini</button>' +
      '<label for="ai-model" class="field-label">Modèle Gemini disponible sur votre compte</label>' +
      '<input id="ai-model" type="text" value="gemini-2.5-flash"></div>' +
      '<label class="option-toggle"><input id="ai-remember" type="checkbox" checked> Mémoriser mes identifiants sur cet appareil</label>' +
      '<p id="ai-save-status" role="status"></p>' +
      '<div id="ai-copy-panel" style="display:none;"><label for="ai-copy-value">Copie manuelle — contenu sensible</label><textarea id="ai-copy-value" readonly data-draft-ignore="true"></textarea><button class="btn" type="button" id="ai-copy-hide">Masquer et vider la zone de copie</button></div>' +
      '<label for="ai-question" class="field-label">Votre question</label>' +
      '<textarea id="ai-question" rows="3" placeholder="Votre question..."></textarea>' +
      '<button class="btn btn-primary" type="button" id="ai-send">Envoyer à Puter</button>' +
      '<button class="btn" type="button" id="ai-regenerate">Régénérer</button><label for="ai-history-search">Rechercher dans la conversation</label><input id="ai-history-search" type="text">' +
      '<button class="btn" type="button" id="ai-stop">Arrêter</button>' +
      '<button class="btn" type="button" id="ai-clear">Supprimer la conversation</button>' +
      '<button class="btn" type="button" id="ai-clear-credentials">Supprimer les identifiants</button>' +
      '</div>' +
      '<div id="ai-status" class="status-strip" role="status" aria-live="polite">Prêt. Connectez votre compte Puter.</div><div id="ai-log"></div>';
    container.setAttribute('data-draft-ignore', 'true');
    els.provider = document.getElementById('ai-provider');
    els.puterPanel = document.getElementById('ai-puter-panel');
    els.geminiPanel = document.getElementById('ai-gemini-panel');
    els.token = document.getElementById('ai-puter-token');
    els.puterModel = document.getElementById('ai-puter-model');
    els.localLogin = document.getElementById('ai-local-login');
    els.localInput = document.getElementById('ai-local-token');
    els.localStatus = document.getElementById('ai-local-status');
    els.key = document.getElementById('ai-key'); els.model = document.getElementById('ai-model');
    els.input = document.getElementById('ai-question'); els.send = document.getElementById('ai-send');
    els.log = document.getElementById('ai-log'); els.status = document.getElementById('ai-status');
    els.remember = document.getElementById('ai-remember');
    els.saveStatus = document.getElementById('ai-save-status');
    els.copyPanel = document.getElementById('ai-copy-panel');
    els.copyValue = document.getElementById('ai-copy-value');
    function credentialButtons(id, field, name) {
      document.getElementById(id + '-copy').addEventListener('click', function () { copyCredential(field); }, false);
      document.getElementById(id + '-show').addEventListener('click', function () {
        var show = field.type === 'password'; field.type = show ? 'text' : 'password';
        this.textContent = (show ? 'Masquer ' : 'Afficher ') + name;
        this.setAttribute('aria-pressed', show ? 'true' : 'false');
      }, false);
    }
    credentialButtons('ai-token', els.token, 'le jeton');
    credentialButtons('ai-key', els.key, 'la clé');
    document.getElementById('ai-copy-hide').addEventListener('click', function () {
      els.copyValue.value = ''; els.copyPanel.style.display = 'none';
    }, false);
    container.addEventListener('input', function (event) {
      if (event.target !== els.copyValue) { saveAi(); }
    }, false);
    container.addEventListener('change', function (event) {
      if (event.target !== els.provider && event.target !== els.copyValue) { saveAi(); }
    }, false);
    loadAi();
    var savedThreads = window.InkOS.loadJson('ai_threads_v1', null);
    if (savedThreads && savedThreads.items instanceof Array) { threads.items = normalizeThreads(savedThreads.items); threads.active = savedThreads.active && typeof savedThreads.active === 'object' ? savedThreads.active : {}; }
    displayProvider();
    /* Migration des conversations existantes, sans déplacer ni toucher aux jetons. */
    ['puter', 'gemini'].forEach(function (provider) { if (!threads.items.some(function (r) { return r.provider === provider; }) && (sessions[provider].history.length || sessions[provider].draft)) { var r = { id: threadId(), provider: provider, name: 'Conversation 1', history: sessions[provider].history, draft: sessions[provider].draft }; threads.items.push(r); threads.active[provider] = r.id; } });
    saveThreads();
    var popupButton = document.getElementById('ai-puter-connect');
    var tabButton = document.getElementById('ai-puter-connect-tab');
    if (localConnectionRequired()) {
      popupButton.textContent = 'Connexion liseuse : saisir un jeton';
      tabButton.textContent = 'Connexion dans cet écran : saisir un jeton';
      tabButton.setAttribute('href', '#ai-puter-token');
      var localTap = function (event) { event.preventDefault(); showLocalConnection('Mode liseuse, sans fenêtre externe.'); };
      window.InkOS.bindTap(popupButton, localTap);
      window.InkOS.bindTap(tabButton, localTap);
      /* Le click synthétique suivant touchend ne doit jamais naviguer. */
      tabButton.addEventListener('click', function (event) { event.preventDefault(); }, false);
    } else {
      // Native click preserves the user gesture for browser sign-in.
      popupButton.addEventListener('click', connectPuter, false);
      tabButton.addEventListener('click', connectPuterInTab, false);
    }
    document.getElementById('ai-history-search').addEventListener('input', renderHistory, false);
    document.getElementById('ai-conversations').addEventListener('change', function () {
      var id = this.value; stop(); saveAi(); var row = threads.items.filter(function (r) { return r.id === id && r.provider === selectedProvider; })[0];
      if (!row) { return; } threads.active[selectedProvider] = id; sessions[selectedProvider] = { history: row.history, draft: row.draft || '' }; displayProvider(); saveAi();
    }, false);
    window.InkOS.bindTap(document.getElementById('ai-new-conversation'), function () {
      stop(); saveAi(); var row = { id: threadId(), provider: selectedProvider, name: document.getElementById('ai-conversation-name').value.replace(/^\s+|\s+$/g, '').substring(0, 80) || 'Nouvelle conversation', history: [], draft: '' };
      threads.items.push(row); threads.active[selectedProvider] = row.id; sessions[selectedProvider] = { history: [], draft: '' }; document.getElementById('ai-conversation-name').value = ''; displayProvider(); saveAi();
    });
    window.InkOS.bindTap(document.getElementById('ai-rename-conversation'), function () { var name = document.getElementById('ai-conversation-name').value.replace(/^\s+|\s+$/g, '').substring(0, 80); if (!name) { return; } threads.items.forEach(function (r) { if (r.id === threads.active[selectedProvider]) { r.name = name; } }); saveAi(); });
    window.InkOS.bindTap(document.getElementById('ai-export-conversation'), function () { if (window.InkWorkspace) { window.InkWorkspace.exportText('conversation.txt', history.map(function (r) { return r.role + ' : ' + r.content; }).join('\n\n')); } });
    window.InkOS.bindTap(document.getElementById('ai-regenerate'), function () {
      if (activeXhr || tabAuthXhr || els.input.value.replace(/\s/g, '')) { status('Terminez la requête et conservez ou envoyez votre brouillon avant de régénérer.'); return; }
      if (!(selectedProvider === 'puter' ? els.token.value : els.key.value)) { status('Identifiant requis.'); return; }
      var end = history.length; if (end && history[end - 1].role === 'assistant') { end--; }
      if (!end || history[end - 1].role !== 'user') { status('Aucune réponse à régénérer.'); return; }
      var previous = history; var prompt = history[end - 1].content; history = history.slice(0, end - 1); els.input.value = prompt; send();
      history = previous; els.input.value = ''; renderHistory(); saveAi();
    });
    window.InkOS.bindTap(document.getElementById('ai-puter-apply'), applyLocalToken);
    window.InkOS.bindTap(document.getElementById('ai-local-close'), closeLocalConnection);
    window.InkOS.bindTap(document.getElementById('ai-local-save'), function () { applyLocalToken(els.localInput.value); });
    els.localLogin.addEventListener('keydown', function (event) {
      var key = event.key || event.keyCode;
      if (key === 'Escape' || key === 27) { event.preventDefault(); closeLocalConnection(); return; }
      if (key === 'Tab' || key === 9) {
        var first = document.getElementById('ai-local-close');
        var last = document.getElementById('ai-local-save');
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }, false);
    window.addEventListener('pageshow', resumePuterInTab, false);
    resumePuterInTab();
    window.InkOS.bindTap(document.getElementById('ai-puter-verify'), verifyPuter);
    els.provider.addEventListener('change', updateProvider, false);
    window.InkOS.bindTap(els.send, send);
    window.InkOS.bindTap(document.getElementById('ai-stop'), function () { stop(); status('Attente arrêtée localement.'); });
    window.InkOS.bindTap(document.getElementById('ai-clear'), function () {
      stop();
      var deleted = threads.items.filter(function (r) { return r.id === threads.active[selectedProvider]; })[0];
      if (deleted && window.InkWorkspace && !window.InkWorkspace.archive('ai_threads_v1', deleted)) { return; }
      history = []; sessions[selectedProvider] = { history: history, draft: '' };
      els.input.value = ''; renderHistory(); saveAi();
      status('Conversation supprimée. Identifiants conservés.');
    });
    window.InkOS.bindTap(document.getElementById('ai-clear-credentials'), function () {
      closeLocalConnection(); stop();
      els.token.value = ''; els.key.value = '';
      els.token.type = 'password'; els.key.type = 'password';
      document.getElementById('ai-token-show').textContent = 'Afficher le jeton';
      document.getElementById('ai-key-show').textContent = 'Afficher la clé';
      document.getElementById('ai-token-show').setAttribute('aria-pressed', 'false');
      document.getElementById('ai-key-show').setAttribute('aria-pressed', 'false');
      els.copyValue.value = ''; els.copyPanel.style.display = 'none'; saveAi();
      status('Identifiants supprimés de cet appareil. Conversations conservées.');
    });
  }
  document.addEventListener('ink-records-changed', function (event) { if (event.recordKey === 'ai_threads_v1') { var data = window.InkOS.loadJson('ai_threads_v1', null); if (data && data.items instanceof Array) { threads.items = normalizeThreads(data.items); threadMenu(); } } }, false);
  document.addEventListener('ink-puter-credentials-changed', function () {
    if (!els.provider) { return; }
    stop(); loadAi(); displayProvider();
    status('Identifiant importé depuis setapi. Consultez le résultat de vérification affiché au-dessus de l’assistant.');
  }, false);
  window.InkOS.registerApp({ id: 'ai', title: 'Assistant IA · Puter', shortTitle: 'IA', icon: 'IA', init: init,
    onSave: saveAi,
    onClose: function () { closeLocalConnection(); saveAi(); stop(); els.copyValue.value = ''; els.copyPanel.style.display = 'none'; status('Attente arrêtée à la fermeture.'); }
  });
})(window, document);
