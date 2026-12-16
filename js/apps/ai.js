/* IA Puter / Gemini en ES5 : aucun SDK moderne, jetons uniquement en mémoire. */
(function (window, document) {
  'use strict';
  var els = {};
  var activeXhr = null;
  var history = [];
  var authPopup = null;
  var authId = '';
  var authTimer = null;
  var authPoll = null;
  var PUTER_ORIGIN = 'https://puter.com';
  var PUTER_API = 'https://api.puter.com/drivers/call';

  function status(text) { els.status.textContent = text; }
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
        !data || data.msg !== 'puter.token' || data.msg_id !== authId) { return; }
    var token = data.success && typeof data.token === 'string' ? data.token : '';
    cleanupAuth(true);
    if (!token || token.length > 16384) { status('Connexion Puter refusée ou annulée.'); return; }
    els.token.value = token;
    status('Compte Puter connecté pour cette session. Vous pouvez envoyer votre question.');
  }
  function connectPuter() {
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
      if (!authPopup) { cleanupAuth(false); status('Fenêtre de connexion bloquée. Autorisez les fenêtres de connexion ou saisissez un jeton Puter.'); return; }
      status('Terminez la connexion dans la fenêtre Puter. Si cette page est incompatible avec la liseuse, utilisez un jeton obtenu sur un appareil récent.');
      authTimer = window.setTimeout(function () {
        cleanupAuth(true); status('Connexion Puter expirée après deux minutes. Réessayez ou saisissez un jeton.');
      }, 120000);
      authPoll = window.setInterval(function () {
        if (authPopup && authPopup.closed) { cleanupAuth(false); status('Fenêtre Puter fermée sans connexion.'); }
      }, 1000);
    } catch (e) { cleanupAuth(true); status('Connexion Puter indisponible dans ce navigateur. La saisie locale d’un jeton reste possible.'); }
  }
  function stop() {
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
  function send() {
    if (activeXhr) { return; }
    var provider = els.provider.value;
    var isPuter = provider === 'puter';
    var label = isPuter ? 'Puter' : 'Google Gemini';
    var prompt = els.input.value.replace(/^\s+|\s+$/g, '');
    var credential = (isPuter ? els.token.value : els.key.value).replace(/^\s+|\s+$/g, '');
    var model = (isPuter ? els.puterModel.value : els.model.value).replace(/^\s+|\s+$/g, '');
    if (!prompt) { status('Saisissez une question.'); return; }
    if (!credential) { status(isPuter ? 'Connectez votre compte Puter ou saisissez un jeton Puter avant d’envoyer.' : 'Saisissez votre clé API Gemini.'); return; }
    if (!isPuter && !/^[a-zA-Z0-9._-]+$/.test(model)) { status('Identifiant de modèle Gemini invalide.'); return; }
    var messages = history.concat([{ role: 'user', content: prompt }]);
    var body;
    var endpoint;
    var i;
    if (isPuter) {
      var args = { messages: messages, stream: false };
      if (model) { args.model = model; }
      body = { interface: 'puter-chat-completion', driver: 'ai-chat', method: 'complete',
        test_mode: false, auth_token: credential, args: args };
      endpoint = PUTER_API;
    } else {
      var contents = [];
      for (i = 0; i < messages.length; i++) {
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
          history = messages.concat([{ role: 'assistant', content: text }]).slice(-12);
          var block = document.createElement('div');
          block.className = 'panel'; block.style.whiteSpace = 'pre-wrap';
          block.appendChild(document.createTextNode('Vous : ' + prompt + '\n\n' + label + ' :\n' + text));
          els.log.appendChild(block);
          els.input.value = '';
          finish('Réponse ' + label + ' reçue.');
        } catch (e) { finish('Réponse ' + label + ' illisible.'); }
      };
      xhr.onerror = function () { finish('Erreur réseau, TLS ou CORS vers ' + label + '. Aucun relais tiers n’est utilisé pour vos identifiants.'); };
      xhr.ontimeout = function () { finish('Délai dépassé (60 secondes). La requête n’est pas renvoyée automatiquement.'); };
      xhr.send(JSON.stringify(body));
    } catch (e) { finish('Impossible d’envoyer la requête vers ' + label + '.'); }
  }
  function updateProvider() {
    stop(); history = []; els.log.innerHTML = '';
    var isPuter = els.provider.value === 'puter';
    els.puterPanel.style.display = isPuter ? 'block' : 'none';
    els.geminiPanel.style.display = isPuter ? 'none' : 'block';
    els.send.textContent = isPuter ? 'Envoyer à Puter' : 'Envoyer à Gemini';
    status('Service sélectionné : ' + (isPuter ? 'Puter' : 'Google Gemini') + '. Conversation remise à zéro ; aucun historique transféré entre services.');
  }
  function init(container) {
    container.innerHTML = '<div class="panel"><h2>Assistant IA</h2>' +
      '<label for="ai-provider" class="field-label">Service</label>' +
      '<select id="ai-provider"><option value="puter">Puter (compte Puter)</option><option value="gemini">Google Gemini (clé API)</option></select>' +
      '<div id="ai-puter-panel"><p>Puter fournit les modèles IA depuis votre compte, sans clé du fournisseur du modèle. La connexion, les quotas et les éventuels frais restent gérés par Puter.</p>' +
      '<button class="btn" type="button" id="ai-puter-connect">Se connecter à Puter</button>' +
      '<label for="ai-puter-token" class="field-label">Jeton Puter (rempli après connexion, ou saisi depuis un appareil compatible)</label>' +
      '<input id="ai-puter-token" type="password" autocomplete="off" spellcheck="false" autocapitalize="none">' +
      '<label for="ai-puter-model" class="field-label">Modèle Puter (facultatif)</label>' +
      '<input id="ai-puter-model" type="text" placeholder="Vide : modèle par défaut de Puter" maxlength="160">' +
      '<p>Si la page de connexion Puter ne fonctionne pas sur votre liseuse, utilisez un jeton obtenu sur un appareil récent. Ne partagez jamais ce jeton dans une conversation.</p></div>' +
      '<div id="ai-gemini-panel" style="display:none;"><label for="ai-key" class="field-label">Clé API Gemini</label>' +
      '<input id="ai-key" type="password" autocomplete="off">' +
      '<label for="ai-model" class="field-label">Modèle Gemini disponible sur votre compte</label>' +
      '<input id="ai-model" type="text" value="gemini-2.5-flash"></div>' +
      '<p>Identifiants et conversation conservés uniquement en mémoire. Votre question et l’historique sont envoyés au service sélectionné uniquement après votre appui sur Envoyer. Aucun proxy public et aucun SDK moderne n’est chargé.</p>' +
      '<label for="ai-question" class="field-label">Votre question</label>' +
      '<textarea id="ai-question" rows="3" placeholder="Votre question..."></textarea>' +
      '<button class="btn btn-primary" type="button" id="ai-send">Envoyer à Puter</button>' +
      '<button class="btn" type="button" id="ai-stop">Arrêter</button>' +
      '<button class="btn" type="button" id="ai-clear">Effacer la conversation et les identifiants</button>' +
      '<p>Arrêter interrompt l’attente locale, sans garantir l’annulation du traitement ou de la facturation côté service.</p></div>' +
      '<div id="ai-status" class="status-strip" role="status" aria-live="polite">Prêt. Connectez votre compte Puter.</div><div id="ai-log"></div>';
    els.provider = document.getElementById('ai-provider');
    els.puterPanel = document.getElementById('ai-puter-panel');
    els.geminiPanel = document.getElementById('ai-gemini-panel');
    els.token = document.getElementById('ai-puter-token');
    els.puterModel = document.getElementById('ai-puter-model');
    els.key = document.getElementById('ai-key'); els.model = document.getElementById('ai-model');
    els.input = document.getElementById('ai-question'); els.send = document.getElementById('ai-send');
    els.log = document.getElementById('ai-log'); els.status = document.getElementById('ai-status');
    // Native click keeps the explicit user gesture needed to open a sign-in window.
    document.getElementById('ai-puter-connect').addEventListener('click', connectPuter, false);
    els.provider.addEventListener('change', updateProvider, false);
    window.InkOS.bindTap(els.send, send);
    window.InkOS.bindTap(document.getElementById('ai-stop'), function () { stop(); status('Attente arrêtée localement.'); });
    window.InkOS.bindTap(document.getElementById('ai-clear'), function () {
      stop(); history = []; els.token.value = ''; els.key.value = ''; els.input.value = ''; els.log.innerHTML = '';
      status('Conversation et identifiants effacés.');
    });
  }
  window.InkOS.registerApp({ id: 'ai', title: 'Assistant IA · Puter', shortTitle: 'IA', icon: 'IA', init: init,
    onClose: function () { stop(); status('Attente arrêtée à la fermeture.'); }
  });
})(window, document);
