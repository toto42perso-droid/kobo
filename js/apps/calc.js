/* ==========================================================================
   Application 5 : Calculatrice & Convertisseur d'unités — ES5 STRICT
   Gros boutons tactiles >= 60px, évaluateur arithmétique sans eval(),
   historique persistant et convertisseur multi-unités.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var state = {
    expr: '',
    history: []
  };

  var els = {};

  function loadCalcState() {
    var saved = window.KoboOS.loadJson('calc_state', null);
    if (saved && typeof saved === 'object') {
      state.expr = saved.expr || '';
      state.history = saved.history || [];
    }
  }

  function saveCalcState() {
    window.KoboOS.saveJson('calc_state', state);
  }

  /* Évaluateur Shunting-Yard sûr en ES5 pur (+, -, *, /, %, parenthèses) */
  function safeEvaluate(expression) {
    var cleaned = String(expression || '').replace(/\s+/g, '').replace(/,/g, '.');
    if (!cleaned) {
      return 0;
    }
    if (!/^[0-9+\-*/%.()]+$/.test(cleaned)) {
      return NaN;
    }

    var tokens = [];
    var i = 0;
    var ch;
    var numStr;
    while (i < cleaned.length) {
      ch = cleaned.charAt(i);
      if ((ch >= '0' && ch <= '9') || ch === '.' ||
          (ch === '-' && (i === 0 || '+-*/%('.indexOf(cleaned.charAt(i - 1)) !== -1))) {
        numStr = ch;
        i++;
        while (i < cleaned.length && ((cleaned.charAt(i) >= '0' && cleaned.charAt(i) <= '9') || cleaned.charAt(i) === '.')) {
          numStr += cleaned.charAt(i);
          i++;
        }
        tokens.push({ type: 'num', val: parseFloat(numStr) });
      } else if ('+-*/%()'.indexOf(ch) !== -1) {
        tokens.push({ type: 'op', val: ch });
        i++;
      } else {
        return NaN;
      }
    }

    var prec = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2 };
    var output = [];
    var ops = [];
    var t;

    for (i = 0; i < tokens.length; i++) {
      t = tokens[i];
      if (t.type === 'num') {
        output.push(t);
      } else if (t.val === '(') {
        ops.push(t.val);
      } else if (t.val === ')') {
        while (ops.length > 0 && ops[ops.length - 1] !== '(') {
          output.push({ type: 'op', val: ops.pop() });
        }
        if (ops.length === 0) { return NaN; }
        ops.pop();
      } else {
        while (ops.length > 0 && ops[ops.length - 1] !== '(' && prec[ops[ops.length - 1]] >= prec[t.val]) {
          output.push({ type: 'op', val: ops.pop() });
        }
        ops.push(t.val);
      }
    }
    while (ops.length > 0) {
      var topOp = ops.pop();
      if (topOp === '(' || topOp === ')') { return NaN; }
      output.push({ type: 'op', val: topOp });
    }

    var stack = [];
    var a;
    var b;
    for (i = 0; i < output.length; i++) {
      t = output[i];
      if (t.type === 'num') {
        stack.push(t.val);
      } else {
        if (stack.length < 2) { return NaN; }
        b = stack.pop();
        a = stack.pop();
        if (t.val === '+') { stack.push(a + b); }
        else if (t.val === '-') { stack.push(a - b); }
        else if (t.val === '*') { stack.push(a * b); }
        else if (t.val === '/') { stack.push(b === 0 ? NaN : a / b); }
        else if (t.val === '%') { stack.push(b === 0 ? NaN : a % b); }
      }
    }
    if (stack.length !== 1) { return NaN; }
    return Math.round(stack[0] * 100000000) / 100000000;
  }

  function renderCalc() {
    els.display.innerHTML = window.KoboOS.escapeHtml(state.expr || '0');
    if (state.history.length === 0) {
      els.history.innerHTML = '<span class="muted">(Aucun calcul dans l\'historique)</span>';
    } else {
      var html = '';
      var i;
      for (i = 0; i < state.history.length; i++) {
        html += '<div style="padding:4px 0;border-bottom:1px solid #CCCCCC;font-family:monospace;">' +
          window.KoboOS.escapeHtml(state.history[i]) + '</div>';
      }
      els.history.innerHTML = html;
    }
  }

  function onKeyPress(key) {
    if (key === 'C') {
      state.expr = '';
    } else if (key === 'DEL') {
      state.expr = state.expr.slice(0, -1);
    } else if (key === '=') {
      if (!state.expr) {
        return;
      }
      var res = safeEvaluate(state.expr);
      if (isNaN(res) || !isFinite(res)) {
        state.expr = 'Erreur';
      } else {
        state.history.unshift(state.expr + ' = ' + res);
        if (state.history.length > 12) {
          state.history = state.history.slice(0, 12);
        }
        state.expr = String(res);
      }
    } else {
      if (state.expr === 'Erreur') {
        state.expr = '';
      }
      state.expr += key;
    }
    saveCalcState();
    renderCalc();
  }

  function runConversion() {
    var val = parseFloat(String(els.convInput.value || '0').replace(',', '.'));
    if (isNaN(val)) {
      els.convResult.innerHTML = 'Valeur numérique invalide';
      return;
    }
    var mode = els.convType.value;
    var out = '';
    if (mode === 'km_mi') {
      out = val + ' km = ' + (Math.round(val * 0.621371 * 1000) / 1000) + ' miles';
    } else if (mode === 'mi_km') {
      out = val + ' miles = ' + (Math.round(val * 1.60934 * 1000) / 1000) + ' km';
    } else if (mode === 'kg_lb') {
      out = val + ' kg = ' + (Math.round(val * 2.20462 * 1000) / 1000) + ' lb';
    } else if (mode === 'lb_kg') {
      out = val + ' lb = ' + (Math.round(val * 0.453592 * 1000) / 1000) + ' kg';
    } else if (mode === 'c_f') {
      out = val + ' °C = ' + (Math.round(((val * 9 / 5) + 32) * 100) / 100) + ' °F';
    } else if (mode === 'f_c') {
      out = val + ' °F = ' + (Math.round(((val - 32) * 5 / 9) * 100) / 100) + ' °C';
    } else if (mode === 'cm_in') {
      out = val + ' cm = ' + (Math.round((val / 2.54) * 1000) / 1000) + ' pouces';
    } else if (mode === 'mo_go') {
      out = val + ' Mo = ' + (Math.round((val / 1024) * 10000) / 10000) + ' Go';
    }
    els.convResult.innerHTML = window.KoboOS.escapeHtml(out);
  }

  function initCalc(container) {
    loadCalcState();

    var rows = [
      ['C', '(', ')', 'DEL'],
      ['7', '8', '9', '/'],
      ['4', '5', '6', '*'],
      ['1', '2', '3', '-'],
      ['0', '.', '%', '+']
    ];

    var padHtml = '';
    var r;
    var c;
    var k;
    var extraCls;
    for (r = 0; r < rows.length; r++) {
      padHtml += '<div class="calc-keypad-row">';
      for (c = 0; c < rows[r].length; c++) {
        k = rows[r][c];
        extraCls = ('/*-+%()CDEL'.indexOf(k) !== -1) ? ' calc-key-op' : '';
        padHtml += '<button type="button" class="calc-key' + extraCls + '" data-key="' + k + '">' + k + '</button>';
      }
      padHtml += '</div>';
    }
    padHtml +=
      '<div class="calc-keypad-row">' +
        '<button type="button" class="calc-key calc-key-eq" data-key="=" style="width:100%;">= Calculer</button>' +
      '</div>';

    container.innerHTML =
      '<div>' +
        '<div class="panel">' +
          '<div class="calc-display" id="calc-display">0</div>' +
          '<div id="calc-keypad">' + padHtml + '</div>' +
        '</div>' +

        '<div class="panel">' +
          '<div class="panel-header">' +
            '<span>Convertisseur rapide d\'unités</span>' +
            '<button type="button" class="btn" id="calc-btn-convert">Convertir</button>' +
          '</div>' +
          '<div class="col-half col-half-left">' +
            '<input type="text" id="calc-conv-input" value="10" placeholder="Valeur">' +
          '</div>' +
          '<div class="col-half">' +
            '<select id="calc-conv-type">' +
              '<option value="km_mi">Kilomètres &rarr; Miles</option>' +
              '<option value="mi_km">Miles &rarr; Kilomètres</option>' +
              '<option value="c_f">Celsius (°C) &rarr; Fahrenheit (°F)</option>' +
              '<option value="f_c">Fahrenheit (°F) &rarr; Celsius (°C)</option>' +
              '<option value="kg_lb">Kilogrammes &rarr; Livres (lb)</option>' +
              '<option value="lb_kg">Livres (lb) &rarr; Kilogrammes</option>' +
              '<option value="cm_in">Centimètres &rarr; Pouces</option>' +
              '<option value="mo_go">Mégaoctets (Mo) &rarr; Gigaoctets (Go)</option>' +
            '</select>' +
          '</div>' +
          '<div class="status-strip" id="calc-conv-result" style="margin-top:10px;">10 km = 6.214 miles</div>' +
        '</div>' +

        '<div class="panel">' +
          '<div class="panel-header">' +
            '<span>Historique des calculs</span>' +
            '<button type="button" class="btn btn-subtle" id="calc-btn-clear-hist">Effacer</button>' +
          '</div>' +
          '<div id="calc-history"></div>' +
        '</div>' +
      '</div>';

    els.display = document.getElementById('calc-display');
    els.history = document.getElementById('calc-history');
    els.convInput = document.getElementById('calc-conv-input');
    els.convType = document.getElementById('calc-conv-type');
    els.convResult = document.getElementById('calc-conv-result');

    var buttons = document.getElementById('calc-keypad').getElementsByTagName('button');
    var i;
    for (i = 0; i < buttons.length; i++) {
      (function (btn) {
        window.KoboOS.bindTap(btn, function () {
          onKeyPress(btn.getAttribute('data-key'));
        });
      })(buttons[i]);
    }

    window.KoboOS.bindTap(document.getElementById('calc-btn-convert'), runConversion);
    els.convInput.addEventListener('keyup', runConversion, false);
    els.convType.addEventListener('change', runConversion, false);

    window.KoboOS.bindTap(document.getElementById('calc-btn-clear-hist'), function () {
      state.history = [];
      saveCalcState();
      renderCalc();
    });

    renderCalc();
    runConversion();
  }

  window.KoboOS.registerApp({
    id: 'calc',
    title: 'Calculatrice & Convertisseur',
    shortTitle: 'Calc',
    icon: '±',
    init: initCalc
  });
})(window, document);
