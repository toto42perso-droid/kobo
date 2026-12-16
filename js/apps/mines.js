/* ==========================================================================
   Application : Démineur E-Ink (Grille 9x9, mode Creuser / Drapeau) — ES5 STRICT
   Parfaitement utilisable sans clic droit grâce au sélecteur de mode tactile.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var SIZE = 9;
  var TOTAL_MINES = 10;
  var mines = [];
  var revealed = [];
  var flagged = [];
  var counts = [];
  var flagMode = false;
  var gameOver = false;
  var won = false;
  var els = {};

  function saveMines() {
    if (mines.length === 81) { window.InkOS.saveJson('mines_state', { mines: mines, revealed: revealed, flagged: flagged,
      counts: counts, flagMode: flagMode, gameOver: gameOver, won: won }); }
  }
  function loadMines() {
    var saved = window.InkOS.loadJson('mines_state', null);
    if (saved && saved.mines instanceof Array && saved.mines.length === 81 && saved.revealed instanceof Array &&
        saved.revealed.length === 81 && saved.flagged instanceof Array && saved.flagged.length === 81 &&
        saved.counts instanceof Array && saved.counts.length === 81) {
      mines = saved.mines; revealed = saved.revealed; flagged = saved.flagged; counts = saved.counts;
      flagMode = !!saved.flagMode; gameOver = !!saved.gameOver; won = !!saved.won; renderMines();
    } else { newGame(); }
  }
  function newGame() {
    mines = [];
    revealed = [];
    flagged = [];
    counts = [];
    gameOver = false;
    won = false;
    var i;
    for (i = 0; i < SIZE * SIZE; i++) {
      mines.push(false);
      revealed.push(false);
      flagged.push(false);
      counts.push(0);
    }

    var placed = 0;
    while (placed < TOTAL_MINES) {
      var pos = Math.floor(Math.random() * SIZE * SIZE);
      if (!mines[pos]) {
        mines[pos] = true;
        placed++;
      }
    }

    var r;
    var c;
    var dr;
    var dc;
    for (r = 0; r < SIZE; r++) {
      for (c = 0; c < SIZE; c++) {
        var cnt = 0;
        for (dr = -1; dr <= 1; dr++) {
          for (dc = -1; dc <= 1; dc++) {
            var nr = r + dr;
            var nc = c + dc;
            if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && mines[nr * SIZE + nc]) {
              cnt++;
            }
          }
        }
        counts[r * SIZE + c] = cnt;
      }
    }
    renderMines();
  }

  function floodReveal(idx) {
    var stack = [idx];
    while (stack.length > 0) {
      var cur = stack.pop();
      if (revealed[cur] || flagged[cur]) { continue; }
      revealed[cur] = true;
      if (counts[cur] === 0 && !mines[cur]) {
        var r = Math.floor(cur / SIZE);
        var c = cur % SIZE;
        var dr;
        var dc;
        for (dr = -1; dr <= 1; dr++) {
          for (dc = -1; dc <= 1; dc++) {
            var nr = r + dr;
            var nc = c + dc;
            if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE) {
              var nIdx = nr * SIZE + nc;
              if (!revealed[nIdx]) { stack.push(nIdx); }
            }
          }
        }
      }
    }
  }

  function checkVictory() {
    var openCount = 0;
    var i;
    for (i = 0; i < SIZE * SIZE; i++) {
      if (revealed[i] && !mines[i]) { openCount++; }
    }
    if (openCount === SIZE * SIZE - TOTAL_MINES) {
      won = true;
      gameOver = true;
    }
  }

  function onCellTap(idx) {
    if (gameOver) { return; }
    if (flagMode) {
      if (!revealed[idx]) {
        flagged[idx] = !flagged[idx];
      }
      renderMines();
      return;
    }
    if (flagged[idx] || revealed[idx]) { return; }

    if (mines[idx]) {
      gameOver = true;
      var i;
      for (i = 0; i < SIZE * SIZE; i++) {
        if (mines[i]) { revealed[i] = true; }
      }
    } else {
      floodReveal(idx);
      checkVictory();
    }
    renderMines();
  }

  function renderMines() {
    saveMines();
    if (!els.cells) { return; }
    var flagsCount = 0;
    var i;
    for (i = 0; i < SIZE * SIZE; i++) {
      if (flagged[i]) { flagsCount++; }
      var cell = els.cells[i];
      if (revealed[i]) {
        cell.className = 'mines-cell mines-open';
        if (mines[i]) {
          cell.innerHTML = '✹';
        } else {
          cell.innerHTML = counts[i] > 0 ? String(counts[i]) : '';
        }
      } else {
        cell.className = 'mines-cell';
        cell.innerHTML = flagged[i] ? '⚑' : '';
      }
    }

    els.modeBtn.innerHTML = flagMode ? 'Mode actuel : ⚑ POSER DRAPEAU' : 'Mode actuel : ⛏ CREUSER';
    els.modeBtn.className = flagMode ? 'btn btn-active' : 'btn';

    if (won) {
      els.status.innerHTML = 'VICTOIRE ! Toutes les cases sûres ont été dégagées !';
    } else if (gameOver) {
      els.status.innerHTML = 'BOUM ! Mine touchée — Appuyez sur Nouvelle grille.';
    } else {
      els.status.innerHTML = 'Mines : ' + TOTAL_MINES + ' · Drapeaux posés : ' + flagsCount;
    }
  }

  function initMines(container) {
    container.innerHTML =
      '<div style="text-align:center;">' +
        '<div class="toolbar" style="-webkit-justify-content:center;justify-content:center;">' +
          '<button type="button" class="btn" id="mns-btn-mode">Mode actuel : ⛏ CREUSER</button>' +
          '<button type="button" class="btn btn-primary" id="mns-btn-new">Nouvelle grille 9×9</button>' +
        '</div>' +
        '<div class="status-strip" id="mns-status"></div>' +
        '<div class="mines-board" id="mns-board"></div>' +
      '</div>';

    els.modeBtn = document.getElementById('mns-btn-mode');
    els.status = document.getElementById('mns-status');
    els.board = document.getElementById('mns-board');
    els.cells = [];

    var r;
    var c;
    for (r = 0; r < SIZE; r++) {
      var rowEl = document.createElement('div');
      rowEl.className = 'mines-row';
      for (c = 0; c < SIZE; c++) {
        (function (idx) {
          var cell = document.createElement('div');
          cell.className = 'mines-cell';
          window.InkOS.bindTap(cell, function () {
            onCellTap(idx);
          });
          rowEl.appendChild(cell);
          els.cells.push(cell);
        })(r * SIZE + c);
      }
      els.board.appendChild(rowEl);
    }

    window.InkOS.bindTap(els.modeBtn, function () {
      flagMode = !flagMode;
      renderMines();
    });
    window.InkOS.bindTap(document.getElementById('mns-btn-new'), newGame);

    loadMines();
  }

  window.InkOS.registerApp({
    id: 'mines',
    title: 'Démineur E-Ink',
    shortTitle: 'Démineur',
    icon: '✹',
    inDock: false,
    init: initMines,
    onSave: saveMines
  });
})(window, document);
