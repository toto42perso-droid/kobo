/* ==========================================================================
   Application : Sudoku E-Ink 9x9 — ES5 STRICT
   Générateur de grilles valides (Facile / Moyen / Difficile), détection des
   conflits en temps réel, aide par indice et sauvegarde automatique.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var BASE_SOLUTION = [
    5,3,4,6,7,8,9,1,2,
    6,7,2,1,9,5,3,4,8,
    1,9,8,3,4,2,5,6,7,
    8,5,9,7,6,1,4,2,3,
    4,2,6,8,5,3,7,9,1,
    7,1,3,9,2,4,8,5,6,
    9,6,1,5,3,7,2,8,4,
    2,8,7,4,1,9,6,3,5,
    3,4,5,2,8,6,1,7,9
  ];

  var state = null;
  var selectedIdx = -1;
  var els = {};

  function shuffleArray(arr) {
    var a = arr.slice(0);
    var i;
    var j;
    var tmp;
    for (i = a.length - 1; i > 0; i--) {
      j = Math.floor(Math.random() * (i + 1));
      tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  function generateNewSudoku(holesCount, label) {
    var digitMap = shuffleArray([1,2,3,4,5,6,7,8,9]);
    var grid = [];
    var i;
    for (i = 0; i < 81; i++) {
      grid.push(digitMap[BASE_SOLUTION[i] - 1]);
    }

    /* Permuter lignes à l'intérieur de chaque bande de 3 */
    var band;
    for (band = 0; band < 3; band++) {
      var rowsOrder = shuffleArray([0, 1, 2]);
      var copy = grid.slice(0);
      var r;
      var c;
      for (r = 0; r < 3; r++) {
        for (c = 0; c < 9; c++) {
          grid[(band * 3 + r) * 9 + c] = copy[(band * 3 + rowsOrder[r]) * 9 + c];
        }
      }
    }

    var solution = grid.slice(0);
    var puzzle = grid.slice(0);
    var fixed = [];
    for (i = 0; i < 81; i++) { fixed.push(true); }

    var indices = [];
    for (i = 0; i < 81; i++) { indices.push(i); }
    indices = shuffleArray(indices);
    for (i = 0; i < holesCount && i < 81; i++) {
      puzzle[indices[i]] = 0;
      fixed[indices[i]] = false;
    }

    return {
      solution: solution,
      board: puzzle,
      fixed: fixed,
      level: label || 'Moyen'
    };
  }

  function loadSudokuState() {
    var saved = window.KoboOS.loadJson('sudoku_state', null);
    if (saved && saved.board && saved.board.length === 81) {
      state = saved;
    } else {
      state = generateNewSudoku(40, 'Moyen');
      saveSudokuState();
    }
  }

  function saveSudokuState() {
    window.KoboOS.saveJson('sudoku_state', state);
  }

  function hasConflict(idx) {
    var val = state.board[idx];
    if (!val) { return false; }
    var r = Math.floor(idx / 9);
    var c = idx % 9;
    var i;
    for (i = 0; i < 9; i++) {
      if (i !== c && state.board[r * 9 + i] === val) { return true; }
      if (i !== r && state.board[i * 9 + c] === val) { return true; }
    }
    var br = Math.floor(r / 3) * 3;
    var bc = Math.floor(c / 3) * 3;
    var dr;
    var dc;
    for (dr = 0; dr < 3; dr++) {
      for (dc = 0; dc < 3; dc++) {
        var pos = (br + dr) * 9 + (bc + dc);
        if (pos !== idx && state.board[pos] === val) { return true; }
      }
    }
    return false;
  }

  function isSolved() {
    var i;
    for (i = 0; i < 81; i++) {
      if (!state.board[i] || hasConflict(i)) {
        return false;
      }
    }
    return true;
  }

  function renderSudoku() {
    if (!els.cells) { return; }
    var emptyCount = 0;
    var i;
    for (i = 0; i < 81; i++) {
      var v = state.board[i];
      if (!v) { emptyCount++; }
      var cls = 'sudoku-cell';
      if (state.fixed[i]) { cls += ' sudoku-fixed'; }
      if (i === selectedIdx) { cls += ' sudoku-selected'; }
      else if (v && hasConflict(i)) { cls += ' sudoku-conflict'; }
      els.cells[i].className = cls;
      els.cells[i].innerHTML = v ? String(v) : '';
    }

    if (emptyCount === 0 && isSolved()) {
      els.status.innerHTML = 'BRAVO ! Grille Sudoku (' + state.level + ') résolue sans aucune erreur !';
    } else {
      els.status.innerHTML = 'Difficulté : ' + state.level + ' · Cases vides restantes : ' + emptyCount;
    }
  }

  function placeDigit(d) {
    if (selectedIdx < 0 || state.fixed[selectedIdx]) {
      return;
    }
    state.board[selectedIdx] = d;
    saveSudokuState();
    renderSudoku();
  }

  function giveHint() {
    var candidates = [];
    var i;
    for (i = 0; i < 81; i++) {
      if (!state.board[i]) { candidates.push(i); }
    }
    if (candidates.length === 0) { return; }
    var target = (selectedIdx >= 0 && !state.fixed[selectedIdx] && !state.board[selectedIdx])
      ? selectedIdx
      : candidates[Math.floor(Math.random() * candidates.length)];
    state.board[target] = state.solution[target];
    selectedIdx = target;
    saveSudokuState();
    renderSudoku();
  }

  function initSudoku(container) {
    loadSudokuState();

    var numpadHtml = '<div class="calc-keypad-row">';
    var d;
    for (d = 1; d <= 9; d++) {
      numpadHtml += '<button type="button" class="calc-key" style="min-height:68px;font-size:26px;" data-digit="' + d + '">' + d + '</button>';
    }
    numpadHtml += '<button type="button" class="calc-key calc-key-op" style="min-height:68px;font-size:22px;" data-digit="0">✕</button></div>';

    container.innerHTML =
      '<div style="text-align:center;">' +
        '<div class="toolbar" style="-webkit-justify-content:center;justify-content:center;">' +
          '<button type="button" class="btn" id="sdk-easy">Facile</button>' +
          '<button type="button" class="btn" id="sdk-med">Moyen</button>' +
          '<button type="button" class="btn" id="sdk-hard">Difficile</button>' +
          '<button type="button" class="btn btn-subtle" id="sdk-hint">? Indice</button>' +
        '</div>' +
        '<div class="status-strip" id="sdk-status"></div>' +
        '<div class="sudoku-board" id="sdk-board"></div>' +
        '<div id="sdk-numpad">' + numpadHtml + '</div>' +
      '</div>';

    els.status = document.getElementById('sdk-status');
    els.board = document.getElementById('sdk-board');
    els.cells = [];

    var r;
    var c;
    for (r = 0; r < 9; r++) {
      var rowEl = document.createElement('div');
      rowEl.className = 'sudoku-row';
      if (r === 2 || r === 5) {
        rowEl.style.borderBottom = '3px solid #000000';
      }
      for (c = 0; c < 9; c++) {
        (function (idx, col) {
          var cell = document.createElement('div');
          cell.className = 'sudoku-cell';
          if (col === 2 || col === 5) {
            cell.style.borderRight = '3px solid #000000';
          }
          window.KoboOS.bindTap(cell, function () {
            selectedIdx = idx;
            renderSudoku();
          });
          rowEl.appendChild(cell);
          els.cells.push(cell);
        })(r * 9 + c, c);
      }
      els.board.appendChild(rowEl);
    }

    var padBtns = document.getElementById('sdk-numpad').getElementsByTagName('button');
    var i;
    for (i = 0; i < padBtns.length; i++) {
      (function (btn) {
        window.KoboOS.bindTap(btn, function () {
          placeDigit(parseInt(btn.getAttribute('data-digit'), 10));
        });
      })(padBtns[i]);
    }

    window.KoboOS.bindTap(document.getElementById('sdk-easy'), function () {
      state = generateNewSudoku(30, 'Facile');
      selectedIdx = -1;
      saveSudokuState();
      renderSudoku();
    });
    window.KoboOS.bindTap(document.getElementById('sdk-med'), function () {
      state = generateNewSudoku(42, 'Moyen');
      selectedIdx = -1;
      saveSudokuState();
      renderSudoku();
    });
    window.KoboOS.bindTap(document.getElementById('sdk-hard'), function () {
      state = generateNewSudoku(52, 'Difficile');
      selectedIdx = -1;
      saveSudokuState();
      renderSudoku();
    });
    window.KoboOS.bindTap(document.getElementById('sdk-hint'), giveHint);

    renderSudoku();
  }

  window.KoboOS.registerApp({
    id: 'sudoku',
    title: 'Sudoku E-Ink 9×9',
    shortTitle: 'Sudoku',
    icon: '▦',
    inDock: false,
    init: initSudoku
  });
})(window, document);
