/* ==========================================================================
   Application : Minuteur Pomodoro, Chronomètre & Horloge Géante — ES5 STRICT
   Rafraîchissement économe en énergie (1 Hz), idéal sur bureau E-Ink liseuse.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var remainingSec = 25 * 60;
  var running = false;
  var timerId = null;
  var sessionsDone = 0;
  var modeLabel = 'Focus 25 min';
  var els = {};

  function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function renderClock() {
    if (!els.display) { return; }
    var m = Math.floor(remainingSec / 60);
    var s = remainingSec % 60;
    els.display.innerHTML = pad2(m) + ':' + pad2(s);

    var now = new Date();
    var days = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
    var months = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    els.dateLine.innerHTML =
      days[now.getDay()] + ' ' + now.getDate() + ' ' + months[now.getMonth()] + ' ' + now.getFullYear() +
      ' — ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes());

    els.status.innerHTML = modeLabel + (running ? ' (EN COURS)' : ' (EN PAUSE)') +
      ' · Sessions terminées : ' + sessionsDone;
  }

  function stopLoop() {
    running = false;
    if (timerId) {
      window.clearInterval(timerId);
      timerId = null;
    }
    renderClock();
  }

  function startLoop() {
    if (running) { return; }
    running = true;
    renderClock();
    timerId = window.setInterval(function () {
      if (remainingSec > 0) {
        remainingSec -= 1;
        renderClock();
      } else {
        sessionsDone += 1;
        stopLoop();
        window.InkOS.refreshEinkScreen();
        els.status.innerHTML = 'SESSION TERMINÉE ! Bravo (' + sessionsDone + ' session(s)).';
      }
    }, 1000);
  }

  function setPreset(minutes, label) {
    stopLoop();
    remainingSec = minutes * 60;
    modeLabel = label;
    renderClock();
  }

  function initPomodoro(container) {
    container.innerHTML =
      '<div>' +
        '<div class="status-strip" id="pomo-status"></div>' +
        '<div class="pomo-giant-clock" id="pomo-display">25:00</div>' +
        '<div class="toolbar" style="-webkit-justify-content:center;justify-content:center;">' +
          '<button type="button" class="btn btn-primary" id="pomo-btn-start">▶ Démarrer</button>' +
          '<button type="button" class="btn" id="pomo-btn-pause">❚❚ Pause</button>' +
          '<button type="button" class="btn" id="pomo-btn-reset">↺ Réinitialiser</button>' +
        '</div>' +
        '<div class="panel">' +
          '<div class="panel-header"><span>Durées prédéfinies</span></div>' +
          '<div class="toolbar">' +
            '<button type="button" class="btn" id="pomo-25">Focus 25 min</button>' +
            '<button type="button" class="btn" id="pomo-50">Lecture profonde 50 min</button>' +
            '<button type="button" class="btn btn-subtle" id="pomo-5">Pause courte 5 min</button>' +
            '<button type="button" class="btn btn-subtle" id="pomo-15">Pause longue 15 min</button>' +
          '</div>' +
        '</div>' +
        '<div class="panel" style="text-align:center;">' +
          '<div style="font-size:26px;font-weight:bold;" id="pomo-date-line"></div>' +
        '</div>' +
      '</div>';

    els.status = document.getElementById('pomo-status');
    els.display = document.getElementById('pomo-display');
    els.dateLine = document.getElementById('pomo-date-line');

    window.InkOS.bindTap(document.getElementById('pomo-btn-start'), startLoop);
    window.InkOS.bindTap(document.getElementById('pomo-btn-pause'), stopLoop);
    window.InkOS.bindTap(document.getElementById('pomo-btn-reset'), function () {
      setPreset(25, 'Focus 25 min');
    });
    window.InkOS.bindTap(document.getElementById('pomo-25'), function () {
      setPreset(25, 'Focus 25 min');
    });
    window.InkOS.bindTap(document.getElementById('pomo-50'), function () {
      setPreset(50, 'Lecture profonde 50 min');
    });
    window.InkOS.bindTap(document.getElementById('pomo-5'), function () {
      setPreset(5, 'Pause courte 5 min');
    });
    window.InkOS.bindTap(document.getElementById('pomo-15'), function () {
      setPreset(15, 'Pause longue 15 min');
    });

    renderClock();
  }

  window.InkOS.registerApp({
    id: 'pomodoro',
    title: 'Horloge & Pomodoro E-Ink',
    shortTitle: 'Pomodoro',
    icon: '⏱',
    inDock: false,
    init: initPomodoro,
    onShow: renderClock,
    onClose: stopLoop
  });
})(window, document);
