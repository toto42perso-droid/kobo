/* Assistant Google : ouverture du Mode IA et client officiel Gemini en ES5. */
(function (window, document) {
  'use strict';
  var els = {};
  var activeXhr = null;
  var history = [];

  function status(text) { els.status.innerHTML = window.InkOS.escapeHtml(text); }

  function updateGoogleLink() {
    els.google.href = 'https://www.google.com/search?udm=50&hl=fr&q=' + encodeURIComponent(els.input.value);
  }

  function sendGemini() {
    if (activeXhr) { return; }
    var prompt = els.input.value.replace(/^\s+|\s+$/g, '');
    var key = els.key.value.replace(/^\s+|\s+$/g, '');
    var model = els.model.value.replace(/^\s+|\s+$/g, '');
    if (!prompt || !key) { status('Saisissez une question et votre clé Gemini pour une réponse ici. Sinon, utilisez le lien Mode IA Google.'); return; }
    if (!/^[a-zA-Z0-9._-]+$/.test(model)) { status('Identifiant de modèle invalide.'); return; }
    var contents = history.concat([{ role: 'user', parts: [{ text: prompt }] }]);
    var xhr = new window.XMLHttpRequest();
    activeXhr = xhr;
    status('Requête vers Google Gemini en cours...');
    function finish(text) {
      if (activeXhr !== xhr) { return; }
      activeXhr = null;
      status(text);
    }
    xhr.open('POST', 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', true);
    xhr.timeout = 60000;
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('x-goog-api-key', key);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4 || activeXhr !== xhr) { return; }
      if (xhr.status < 200 || xhr.status >= 300) {
        finish('Erreur Google HTTP ' + xhr.status + '. Vérifiez la clé, les quotas, le modèle et la connexion.'); return;
      }
      try {
        var data = JSON.parse(xhr.responseText);
        var candidate = data.candidates && data.candidates[0];
        var parts = candidate && candidate.content && candidate.content.parts;
        var text = '';
        var i;
        for (i = 0; parts && i < parts.length; i++) { text += parts[i].text || ''; }
        if (!text) { finish('Google n’a pas renvoyé de texte (filtrage ou réponse vide).'); return; }
        history = contents.concat([{ role: 'model', parts: [{ text: text }] }]).slice(-12);
        var block = document.createElement('div');
        block.className = 'panel';
        block.style.whiteSpace = 'pre-wrap';
        block.appendChild(document.createTextNode('Vous : ' + prompt + '\n\nGoogle Gemini :\n' + text));
        els.log.appendChild(block);
        finish('Réponse Google Gemini reçue.');
      } catch (e) { finish('Réponse Google illisible.'); }
    };
    xhr.onerror = function () { finish('Erreur réseau ou CORS. Vous pouvez ouvrir le Mode IA Google directement.'); };
    xhr.ontimeout = function () { finish('Délai dépassé (60 secondes). Réessayez.'); };
    try { xhr.send(JSON.stringify({ contents: contents })); }
    catch (e) { finish('Impossible d’envoyer la requête Google.'); }
  }

  function init(container) {
    container.innerHTML =
      '<div class="panel"><h2>Google IA</h2>' +
      '<p>Posez votre question puis ouvrez le Mode IA Google. Google gère la réponse sur son site ; sa disponibilité dépend de votre compte, de votre région et du navigateur.</p>' +
      '<textarea id="ai-question" rows="3" placeholder="Votre question..."></textarea>' +
      '<a class="btn btn-primary" id="ai-google" href="https://www.google.com/search?udm=50&amp;hl=fr">Ouvrir le Mode IA Google</a>' +
      '<p>Le Mode IA de Recherche Google ne propose pas d’API publique pour récupérer ses réponses ici. Pour obtenir une réponse intégrée, utilisez l’API officielle Google Gemini ci-dessous (service distinct).</p></div>' +
      '<div class="panel"><h3>Réponse intégrée avec Google Gemini</h3>' +
      '<label for="ai-key" class="field-label">Clé API Gemini — conservée uniquement en mémoire pendant cette session</label>' +
      '<input id="ai-key" type="password" autocomplete="off">' +
      '<label for="ai-model" class="field-label">Modèle disponible sur votre compte Google AI Studio</label>' +
      '<input id="ai-model" type="text" value="gemini-2.5-flash">' +
      '<button class="btn" type="button" id="ai-send">Demander à Gemini ici</button>' +
      '<button class="btn" type="button" id="ai-stop">Arrêter</button>' +
      '<button class="btn" type="button" id="ai-clear">Effacer la conversation et la clé</button>' +
      '<p>La question et l’historique de cette conversation sont envoyés à Google uniquement après votre appui sur ce bouton. Des quotas ou frais API peuvent s’appliquer.</p></div>' +
      '<div id="ai-status" class="status-strip">Prêt.</div><div id="ai-log"></div>';
    els.input = document.getElementById('ai-question');
    els.google = document.getElementById('ai-google');
    els.key = document.getElementById('ai-key');
    els.model = document.getElementById('ai-model');
    els.log = document.getElementById('ai-log');
    els.status = document.getElementById('ai-status');
    els.input.addEventListener('input', updateGoogleLink, false);
    els.input.addEventListener('change', updateGoogleLink, false);
    els.google.addEventListener('click', updateGoogleLink, false);
    window.InkOS.bindTap(document.getElementById('ai-send'), sendGemini);
    function stop() {
      if (activeXhr) { var xhr = activeXhr; activeXhr = null; xhr.abort(); }
      status('Requête arrêtée.');
    }
    window.InkOS.bindTap(document.getElementById('ai-stop'), stop);
    window.InkOS.bindTap(document.getElementById('ai-clear'), function () {
      stop(); history = []; els.key.value = ''; els.input.value = ''; els.log.innerHTML = '';
      updateGoogleLink(); status('Conversation et clé effacées.');
    });
  }
  window.InkOS.registerApp({ id: 'ai', title: 'Google IA', shortTitle: 'IA', icon: 'G', init: init, onClose: function () {
    if (activeXhr) { var xhr = activeXhr; activeXhr = null; xhr.abort(); }
    status('Requête arrêtée à la fermeture.');
  } });
})(window, document);
