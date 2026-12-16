/* Import Puter par URL : vérifier l'accès avant de remplacer le jeton. ES5. */
(function (window, document) {
  'use strict';
  var hash = window.location.hash;
  if (hash.indexOf('#setapi/') !== 0) { return; }
  var cleanUrl = window.location.pathname + window.location.search;
  var cleaned = false;
  try { window.history.replaceState(null, '', cleanUrl); cleaned = true; } catch (ignore) {}
  var token = '';
  try { token = decodeURIComponent(hash.substring(8)); } catch (ignoreDecode) {}
  hash = '';

  function fingerprint(state) {
    return JSON.stringify({ credentials: state && state.credentials, provider: state && state.provider,
      remember: state && state.remember, puterModel: state && state.puterModel });
  }
  function refusal(responseText) {
    var data;
    try { data = JSON.parse(responseText); } catch (ignore) { return ''; }
    if (!data || typeof data !== 'object') { return ''; }
    var error = data.error && typeof data.error === 'object' ? data.error : data;
    var code = error.code || (typeof data.error === 'string' ? data.error : data.code);
    if (code === 'reauth_required') {
      if (error.reason === 'session_revoked') { return ' [reauth_required / session_revoked] La session de ce lien a été révoquée par Puter.'; }
      if (error.reason === 'session_expired') { return ' [reauth_required / session_expired] La session de ce lien a expiré.'; }
      return ' [reauth_required] Puter exige une nouvelle connexion pour ce jeton.';
    }
    if (code === 'token_auth_failed') { return ' [token_auth_failed] Puter refuse l’identifiant fourni dans le lien.'; }
    if (code === 'token_missing') { return ' [token_missing] Puter indique ne pas avoir reçu l’identifiant.'; }
    return '';
  }
  window.InkApiSetup = {
    finish: function () {
      window.InkApiSetup = null;
      window.InkOS.openApp('ai');
      var panel = document.createElement('p');
      panel.className = 'panel'; panel.setAttribute('role', 'status');
      var container = document.getElementById('app-ai');
      container.insertBefore(panel, container.firstChild);
      var xhr = null;
      var ended = false;
      function finish(message) {
        if (ended) { return; }
        ended = true;
        token = '';
        document.removeEventListener('ink-puter-credentials-changed', credentialsChanged, false);
        document.removeEventListener('input', manualChange, true);
        document.removeEventListener('change', manualChange, true);
        document.removeEventListener('click', manualChange, true);
        window.removeEventListener('pagehide', cancel, false);
        panel.textContent = message;
        if (!cleaned) { window.alert(message); window.location.replace(cleanUrl); }
      }
      function cancel() {
        if (ended) { return; }
        finish('Configuration setapi annulée. Aucun identifiant n’a été remplacé.');
        if (xhr) { xhr.abort(); }
      }
      function credentialsChanged() { cancel(); }
      function manualChange(event) {
        var id = event.target && event.target.id;
        if (/^ai-(puter-token|local-token|key|puter-model|model|remember|provider|puter-apply|local-save|puter-connect|puter-connect-tab|clear)$/.test(id || '')) { cancel(); }
      }
      if (!token || token.length > 16384 || /[\s\x00-\x1f\x7f]/.test(token)) {
        finish('Jeton Puter non enregistré : lien vide, mal encodé ou format invalide. Aucun identifiant n’a été remplacé.'); return;
      }
      if (window.InkOS.saveAll && window.InkOS.saveAll() === false) {
        finish('Configuration setapi annulée : sauvegarde locale en échec. Exportez vos données avant de quitter. Aucun identifiant n’a été remplacé.'); return;
      }
      var original = fingerprint(window.InkOS.loadJson('ai_state_v3', null));
      panel.textContent = 'Vérification du jeton du lien auprès de Puter avant remplacement. Aucun appel au modèle IA.';
      window.addEventListener('pagehide', cancel, false);
      document.addEventListener('ink-puter-credentials-changed', credentialsChanged, false);
      document.addEventListener('input', manualChange, true);
      document.addEventListener('change', manualChange, true);
      document.addEventListener('click', manualChange, true);
      try {
        xhr = new window.XMLHttpRequest();
        xhr.open('GET', 'https://api.puter.com/whoami', true);
        xhr.timeout = 30000;
        xhr.withCredentials = true;
        xhr.setRequestHeader('Authorization', 'Bearer ' + token);
        xhr.onreadystatechange = function () {
          if (ended || xhr.readyState !== 4 || xhr.status === 0) { return; }
          if (xhr.status < 200 || xhr.status >= 300) {
            finish('Jeton du lien non enregistré : Puter HTTP ' + xhr.status + '.' + refusal(xhr.responseText) +
              ' L’identifiant existant et les conversations sont conservés.'); return;
          }
          var user;
          try { user = JSON.parse(xhr.responseText); } catch (ignoreParse) {}
          if (!user || user.error || user.success === false || typeof user.uuid !== 'string' || !user.uuid) {
            finish('Jeton du lien non enregistré : accès au compte non confirmé par la réponse Puter. L’identifiant existant est conservé.'); return;
          }
          if (window.InkOS.saveAll && window.InkOS.saveAll() === false) {
            finish('Jeton du lien non enregistré : sauvegarde locale en échec. L’identifiant existant est conservé.'); return;
          }
          var state = window.InkOS.loadJson('ai_state_v3', null);
          if (fingerprint(state) !== original) {
            finish('Configuration setapi annulée : les réglages IA ont changé pendant la vérification. Vos nouveaux réglages sont conservés.'); return;
          }
          if (!state || typeof state !== 'object' || state instanceof Array) { state = { version: 1 }; }
          if (!state.credentials || typeof state.credentials !== 'object' || state.credentials instanceof Array) { state.credentials = {}; }
          state.credentials.puter = token;
          state.provider = 'puter'; state.remember = true;
          state.puterModel = 'cognitivecomputations/dolphin-mistral-24b-venice-edition';
          var saved = window.InkOS.saveJson('ai_state_v3', state);
          finish(saved ? 'Accès au compte Puter confirmé, jeton enregistré localement sans chiffrement et modèle Dolphin sélectionné. Ce test ne valide pas encore le modèle ni ses quotas.' :
            'ÉCHEC de sauvegarde : accès Puter confirmé mais jeton disponible pour cette page seulement. Exportez vos données avant de quitter.');
          var event = document.createEvent('Event');
          event.initEvent('ink-puter-credentials-changed', false, false);
          document.dispatchEvent(event);
        };
        xhr.onerror = function () {
          finish('Jeton du lien non enregistré : vérification réseau, TLS ou CORS impossible. Cela ne prouve pas que le jeton est incorrect. L’identifiant existant est conservé.');
        };
        xhr.ontimeout = function () { finish('Jeton du lien non enregistré : délai de vérification dépassé. L’identifiant existant est conservé. Aucun nouvel essai automatique.'); };
        xhr.send(null);
      } catch (ignoreSend) {
        finish('Jeton du lien non enregistré : vérification indisponible dans ce navigateur. L’identifiant existant est conservé.');
      }
    }
  };
})(window, document);
