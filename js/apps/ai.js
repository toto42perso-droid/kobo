/* ==========================================================================
   Application 2 : Assistant IA (Client API REST via XMLHttpRequest) — ES5 STRICT
   Compatible OpenAI / Ollama / OpenRouter / vLLM / LM Studio via XHR POST.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var state = {
    endpoint: 'https://api.openai.com/v1/chat/completions',
    apiKey: '',
    model: 'gpt-4o-mini',
    systemPrompt: 'Tu es un assistant concis, clair et structuré, optimisé pour une lecture sur liseuse E-Ink Kobo.',
    messages: []
  };

  var configVisible = false;
  var requestInFlight = false;
  var activeXhr = null;
  var els = {};

  function loadAiState() {
    var saved = window.KoboOS.loadJson('ai_state', null);
    if (saved && typeof saved === 'object') {
      state.endpoint = saved.endpoint || state.endpoint;
      state.apiKey = saved.apiKey || '';
      state.model = saved.model || state.model;
      state.systemPrompt = saved.systemPrompt || state.systemPrompt;
      state.messages = saved.messages && saved.messages.length ? saved.messages : [];
    }
  }

  function saveAiState() {
    window.KoboOS.saveJson('ai_state', state);
  }

  function renderMessages() {
    if (!els.chatLog) {
      return;
    }
    if (!state.messages || state.messages.length === 0) {
      els.chatLog.innerHTML =
        '<div class="chat-msg msg-assistant">' +
          '<div class="msg-role">Système IA</div>' +
          'Configurez votre URL d\'API compatible OpenAI ou Ollama (ex. http://192.168.1.10:11434/v1/chat/completions), votre clé API éventuelle et votre modèle via le bouton "Configurer API", puis posez votre question.' +
        '</div>';
      return;
    }
    var html = '';
    var i;
    var msg;
    var cls;
    var roleTitle;
    for (i = 0; i < state.messages.length; i++) {
      msg = state.messages[i];
      cls = (msg.role === 'user') ? 'chat-msg msg-user' : 'chat-msg msg-assistant';
      roleTitle = (msg.role === 'user') ? 'Vous' : ('Assistant (' + state.model + ')');
      html +=
        '<div class="' + cls + '">' +
          '<div class="msg-role">' + window.KoboOS.escapeHtml(roleTitle) + '</div>' +
          '<div>' + window.KoboOS.escapeHtml(msg.content) + '</div>' +
        '</div>';
    }
    els.chatLog.innerHTML = html;
    els.chatLog.scrollTop = els.chatLog.scrollHeight;
  }

  function setStatus(txt) {
    if (els.status) {
      els.status.innerHTML = window.KoboOS.escapeHtml(txt);
    }
  }

  function sendPrompt() {
    if (requestInFlight) {
      return;
    }
    var promptText = els.input.value ? els.input.value.replace(/^\s+|\s+$/g, '') : '';
    if (!promptText) {
      return;
    }

    state.messages.push({ role: 'user', content: promptText });
    if (state.messages.length > 24) {
      state.messages = state.messages.slice(state.messages.length - 24);
    }
    els.input.value = '';
    saveAiState();
    renderMessages();

    var payloadMessages = [];
    if (state.systemPrompt) {
      payloadMessages.push({ role: 'system', content: state.systemPrompt });
    }
    var i;
    for (i = 0; i < state.messages.length; i++) {
      payloadMessages.push({
        role: state.messages[i].role,
        content: state.messages[i].content
      });
    }

    var bodyObj = {
      model: state.model || 'gpt-4o-mini',
      messages: payloadMessages,
      stream: false
    };

    requestInFlight = true;
    setStatus('Envoi de la requête XHR vers ' + state.endpoint + ' ...');

    var xhr = new window.XMLHttpRequest();
    activeXhr = xhr;
    try {
      xhr.open('POST', state.endpoint, true);
      xhr.timeout = 60000;
      xhr.setRequestHeader('Content-Type', 'application/json');
      if (state.apiKey) {
        xhr.setRequestHeader('Authorization', 'Bearer ' + state.apiKey);
      }

      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) {
          return;
        }
        requestInFlight = false;
        activeXhr = null;

        if (xhr.status >= 200 && xhr.status < 300) {
          var reply = '';
          try {
            var data = JSON.parse(xhr.responseText);
            if (data && data.choices && data.choices[0] && data.choices[0].message) {
              reply = data.choices[0].message.content || '';
            } else if (data && data.message && data.message.content) {
              reply = data.message.content;
            } else if (data && data.response) {
              reply = data.response;
            } else {
              reply = xhr.responseText;
            }
          } catch (parseErr) {
            reply = xhr.responseText || '(Réponse brute non JSON)';
          }
          state.messages.push({ role: 'assistant', content: reply });
          saveAiState();
          renderMessages();
          setStatus('Réponse reçue (HTTP ' + xhr.status + ').');
        } else {
          var errMsg = 'Erreur HTTP ' + xhr.status + (xhr.responseText ? ' : ' + xhr.responseText.substring(0, 240) : ' (Vérifiez URL / CORS / Clé API)');
          state.messages.push({ role: 'assistant', content: '[ERREUR] ' + errMsg });
          saveAiState();
          renderMessages();
          setStatus('Échec de la requête (HTTP ' + xhr.status + ').');
        }
      };

      xhr.ontimeout = function () {
        requestInFlight = false;
        activeXhr = null;
        setStatus('Délai dépassé (60s).');
      };

      xhr.onerror = function () {
        requestInFlight = false;
        activeXhr = null;
        setStatus('Erreur réseau ou blocage CORS sur ' + state.endpoint);
      };

      xhr.send(JSON.stringify(bodyObj));
    } catch (err) {
      requestInFlight = false;
      activeXhr = null;
      setStatus('Exception XHR : ' + (err && err.message ? err.message : String(err)));
    }
  }

  function initAi(container) {
    loadAiState();

    container.innerHTML =
      '<div>' +
        '<div class="toolbar">' +
          '<button type="button" class="btn" id="ai-btn-toggle-cfg">Configurer API</button>' +
          '<button type="button" class="btn" id="ai-btn-clear">Nouvelle conversation</button>' +
          '<button type="button" class="btn btn-subtle" id="ai-btn-abort">Stop XHR</button>' +
        '</div>' +

        '<div id="ai-config-panel" class="panel" style="display:none;">' +
          '<div class="panel-header">' +
            '<span>Configuration Endpoint OpenAI / Ollama</span>' +
            '<button type="button" class="btn btn-primary" id="ai-btn-save-cfg">Enregistrer</button>' +
          '</div>' +
          '<label class="field-label">URL Endpoint REST (POST JSON) :</label>' +
          '<input type="text" id="ai-cfg-endpoint" value="' + window.KoboOS.escapeHtml(state.endpoint) + '">' +
          '<label class="field-label">Clé API (Bearer — optionnelle pour Ollama local) :</label>' +
          '<input type="password" id="ai-cfg-key" value="' + window.KoboOS.escapeHtml(state.apiKey) + '" placeholder="sk-...">' +
          '<label class="field-label">Modèle :</label>' +
          '<input type="text" id="ai-cfg-model" value="' + window.KoboOS.escapeHtml(state.model) + '" placeholder="gpt-4o-mini ou llama3.2">' +
          '<label class="field-label">Instruction système :</label>' +
          '<textarea id="ai-cfg-sys" rows="2">' + window.KoboOS.escapeHtml(state.systemPrompt) + '</textarea>' +
        '</div>' +

        '<div class="status-strip" id="ai-status">Prêt — Modèle actif : ' + window.KoboOS.escapeHtml(state.model) + '</div>' +
        '<div class="ai-chat-log" id="ai-chat-log"></div>' +

        '<textarea id="ai-prompt-input" rows="3" placeholder="Écrivez votre message ici..."></textarea>' +
        '<button type="button" class="btn btn-primary btn-block" id="ai-btn-send">Envoyer via XMLHttpRequest</button>' +
      '</div>';

    els.cfgPanel = document.getElementById('ai-config-panel');
    els.cfgEndpoint = document.getElementById('ai-cfg-endpoint');
    els.cfgKey = document.getElementById('ai-cfg-key');
    els.cfgModel = document.getElementById('ai-cfg-model');
    els.cfgSys = document.getElementById('ai-cfg-sys');
    els.status = document.getElementById('ai-status');
    els.chatLog = document.getElementById('ai-chat-log');
    els.input = document.getElementById('ai-prompt-input');

    window.KoboOS.bindTap(document.getElementById('ai-btn-toggle-cfg'), function () {
      configVisible = !configVisible;
      els.cfgPanel.style.display = configVisible ? 'block' : 'none';
    });

    window.KoboOS.bindTap(document.getElementById('ai-btn-save-cfg'), function () {
      state.endpoint = els.cfgEndpoint.value.replace(/^\s+|\s+$/g, '') || state.endpoint;
      state.apiKey = els.cfgKey.value.replace(/^\s+|\s+$/g, '');
      state.model = els.cfgModel.value.replace(/^\s+|\s+$/g, '') || 'gpt-4o-mini';
      state.systemPrompt = els.cfgSys.value;
      saveAiState();
      configVisible = false;
      els.cfgPanel.style.display = 'none';
      setStatus('Configuration enregistrée — Modèle : ' + state.model);
      renderMessages();
    });

    window.KoboOS.bindTap(document.getElementById('ai-btn-clear'), function () {
      state.messages = [];
      saveAiState();
      renderMessages();
      setStatus('Historique effacé.');
    });

    window.KoboOS.bindTap(document.getElementById('ai-btn-abort'), function () {
      if (activeXhr) {
        try {
          activeXhr.abort();
        } catch (e) {}
        activeXhr = null;
        requestInFlight = false;
        setStatus('Requête interrompue.');
      }
    });

    window.KoboOS.bindTap(document.getElementById('ai-btn-send'), sendPrompt);

    renderMessages();
  }

  window.KoboOS.registerApp({
    id: 'ai',
    title: 'Assistant IA',
    shortTitle: 'IA',
    icon: '✦',
    init: initAi
  });
})(window, document);
