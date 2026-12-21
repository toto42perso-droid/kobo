/* Clients JSON des Workers connus : XHR ES5, sans relais public ni cookie. */
(function (window) {
  'use strict';
  var origins = {
    uno: 'https://infiniuno.toto42perso.workers.dev',
    vdm: 'https://vdm.toto42perso.workers.dev',
    dashboard: 'https://hey.toto42perso.workers.dev'
  };
  function request(app, method, path, body, callback) {
    var xhr = new window.XMLHttpRequest();
    var ended = false;
    function done(error, data) {
      if (ended) { return; }
      ended = true; callback(error, data);
    }
    var handle = { abort: function () { ended = true; xhr.abort(); } };
    try {
      if (!origins[app] || path.charAt(0) !== '/' || path.indexOf('//') === 0) { throw new Error('endpoint'); }
      xhr.open(method, origins[app] + path, true);
      xhr.timeout = 45000;
      if (body !== null) { xhr.setRequestHeader('Content-Type', 'application/json'); }
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4 || ended || xhr.status === 0) { return; }
        if (xhr.status < 200 || xhr.status >= 300) { done('Service HTTP ' + xhr.status + '. Les dernières données sont conservées.'); return; }
        var data;
        try { data = JSON.parse(xhr.responseText); } catch (ignore) { done('Réponse du Worker illisible.'); return; }
        if (!data || data.error) { done('Le Worker indique une erreur. Réessayez plus tard.'); return; }
        done(null, data);
      };
      xhr.onerror = function () { done('Connexion impossible (réseau, TLS ou CORS). UNO et Dashboard nécessitent l’adaptation du Worker décrite dans le dépôt.'); };
      xhr.ontimeout = function () { done('Délai dépassé. Aucun nouvel essai automatique.'); };
      xhr.send(body === null ? null : JSON.stringify(body));
    } catch (ignoreSend) { window.setTimeout(function () { done('Service indisponible dans ce navigateur.'); }, 0); }
    return handle;
  }
  window.InkWorkers = { request: request, origins: origins };
})(window);
