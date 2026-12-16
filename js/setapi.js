/* Configuration locale du jeton Puter par URL, sans appel réseau. ES5. */
(function (window, document) {
  'use strict';
  var hash = window.location.hash;
  if (hash.indexOf('#setapi/') !== 0) { return; }
  var cleanUrl = window.location.pathname + window.location.search;
  var cleaned = false;
  try {
    window.history.replaceState(null, '', cleanUrl);
    cleaned = true;
  } catch (ignore) {}

  var message;
  var token = '';
  try { token = decodeURIComponent(hash.substring(8)); } catch (ignoreDecode) {}
  hash = '';
  if (!token || token.length > 16384 || /[\s\x00-\x1f\x7f]/.test(token)) {
    message = 'Jeton Puter non enregistré : lien vide, mal encodé ou format invalide.';
  } else {
    var state = window.InkOS.loadJson('ai_state_v3', null);
    if (!state || typeof state !== 'object' || state instanceof Array) { state = { version: 1 }; }
    if (!state.credentials || typeof state.credentials !== 'object' || state.credentials instanceof Array) { state.credentials = {}; }
    state.credentials.puter = token;
    state.provider = 'puter';
    state.puterModel = 'cognitivecomputations/dolphin-mistral-24b-venice-edition';
    state.remember = true;
    var saved = window.InkOS.saveJson('ai_state_v3', state);
    message = saved ? 'Jeton Puter enregistré et modèle Dolphin sélectionné sur cet appareil. Le jeton est mémorisé localement sans chiffrement. Vous pouvez envoyer une question.' :
      'ÉCHEC de sauvegarde du jeton Puter : utilisable pour cette page seulement. Le stockage local est indisponible ou plein.';
  }
  token = '';
  if (!cleaned) {
    /* Sur les anciens navigateurs, remplacer la page retire aussi le fragment. */
    window.alert(message);
    window.location.replace(cleanUrl);
    return;
  }
  window.InkApiSetup = {
    finish: function () {
      window.InkOS.openApp('ai');
      var panel = document.createElement('p');
      panel.className = 'panel';
      panel.setAttribute('role', 'status');
      panel.textContent = message;
      var container = document.getElementById('app-ai');
      container.insertBefore(panel, container.firstChild);
      window.InkApiSetup = null;
    }
  };
})(window, document);
