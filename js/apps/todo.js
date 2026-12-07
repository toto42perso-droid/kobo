/* ==========================================================================
   Application : Liste de Tâches (To-Do) — ES5 STRICT
   Cases à cocher grand format E-Ink, filtre Actives/Terminées, persistance.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var state = {
    tasks: [],
    filter: 'all'
  };

  var els = {};

  function loadTodoState() {
    var saved = window.KoboOS.loadJson('todo_state', null);
    if (saved && saved.tasks) {
      state.tasks = saved.tasks;
      state.filter = saved.filter || 'all';
    } else {
      state.tasks = [
        { id: 1, text: 'Importer un livre .txt ou .md dans le Lecteur E-Book', done: false },
        { id: 2, text: 'Tester le Navigateur Web Texte E-Ink', done: false },
        { id: 3, text: 'Faire une partie d\'Échecs ou de Sudoku', done: false }
      ];
      saveTodoState();
    }
  }

  function saveTodoState() {
    window.KoboOS.saveJson('todo_state', state);
  }

  function renderTasks() {
    if (!els.list) { return; }
    els.list.innerHTML = '';
    var remaining = 0;
    var i;
    for (i = 0; i < state.tasks.length; i++) {
      if (!state.tasks[i].done) { remaining++; }
    }
    els.summary.innerHTML = remaining + ' tâche(s) restante(s) sur ' + state.tasks.length;

    for (i = 0; i < state.tasks.length; i++) {
      var t = state.tasks[i];
      if (state.filter === 'active' && t.done) { continue; }
      if (state.filter === 'done' && !t.done) { continue; }

      (function (taskIndex) {
        var item = state.tasks[taskIndex];
        var row = document.createElement('div');
        row.className = 'panel';
        row.style.marginBottom = '8px';
        row.style.padding = '10px 14px';
        row.style.display = '-webkit-flex';
        row.style.display = 'flex';
        row.style.webkitAlignItems = 'center';
        row.style.alignItems = 'center';
        row.style.webkitJustifyContent = 'space-between';
        row.style.justifyContent = 'space-between';

        var toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = item.done ? 'btn btn-active' : 'btn';
        toggleBtn.innerHTML = item.done ? '✓' : '☐';

        var labelSpan = document.createElement('div');
        labelSpan.style.webkitFlex = '1 1 auto';
        labelSpan.style.flex = '1 1 auto';
        labelSpan.style.margin = '0 12px';
        labelSpan.style.fontSize = '22px';
        if (item.done) {
          labelSpan.style.textDecoration = 'line-through';
        }
        labelSpan.appendChild(document.createTextNode(item.text));

        var delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-subtle';
        delBtn.innerHTML = '✕';

        window.KoboOS.bindTap(toggleBtn, function () {
          state.tasks[taskIndex].done = !state.tasks[taskIndex].done;
          saveTodoState();
          renderTasks();
        });

        window.KoboOS.bindTap(delBtn, function () {
          state.tasks.splice(taskIndex, 1);
          saveTodoState();
          renderTasks();
        });

        row.appendChild(toggleBtn);
        row.appendChild(labelSpan);
        row.appendChild(delBtn);
        els.list.appendChild(row);
      })(i);
    }
  }

  function addTask() {
    var txt = els.input.value ? els.input.value.replace(/^\s+|\s+$/g, '') : '';
    if (!txt) { return; }
    state.tasks.unshift({
      id: new Date().getTime(),
      text: txt,
      done: false
    });
    els.input.value = '';
    saveTodoState();
    renderTasks();
  }

  function initTodo(container) {
    loadTodoState();

    container.innerHTML =
      '<div>' +
        '<div class="browser-bar">' +
          '<input type="text" id="todo-input" class="browser-url-input" placeholder="Nouvelle tâche à accomplir...">' +
          '<button type="button" class="btn btn-primary" id="todo-btn-add">+ Ajouter</button>' +
        '</div>' +
        '<div class="toolbar">' +
          '<button type="button" class="btn" id="todo-flt-all">Toutes</button>' +
          '<button type="button" class="btn" id="todo-flt-active">À faire</button>' +
          '<button type="button" class="btn" id="todo-flt-done">Terminées</button>' +
          '<button type="button" class="btn btn-subtle" id="todo-btn-purge">Purger terminées</button>' +
        '</div>' +
        '<div class="status-strip" id="todo-summary"></div>' +
        '<div id="todo-list"></div>' +
      '</div>';

    els.input = document.getElementById('todo-input');
    els.summary = document.getElementById('todo-summary');
    els.list = document.getElementById('todo-list');

    window.KoboOS.bindTap(document.getElementById('todo-btn-add'), addTask);
    els.input.addEventListener('keydown', function (evt) {
      if ((evt.keyCode || evt.which) === 13) {
        evt.preventDefault();
        addTask();
      }
    }, false);

    window.KoboOS.bindTap(document.getElementById('todo-flt-all'), function () {
      state.filter = 'all';
      saveTodoState();
      renderTasks();
    });
    window.KoboOS.bindTap(document.getElementById('todo-flt-active'), function () {
      state.filter = 'active';
      saveTodoState();
      renderTasks();
    });
    window.KoboOS.bindTap(document.getElementById('todo-flt-done'), function () {
      state.filter = 'done';
      saveTodoState();
      renderTasks();
    });
    window.KoboOS.bindTap(document.getElementById('todo-btn-purge'), function () {
      var kept = [];
      var i;
      for (i = 0; i < state.tasks.length; i++) {
        if (!state.tasks[i].done) { kept.push(state.tasks[i]); }
      }
      state.tasks = kept;
      saveTodoState();
      renderTasks();
    });

    renderTasks();
  }

  window.KoboOS.registerApp({
    id: 'todo',
    title: 'Liste de Tâches',
    shortTitle: 'Tâches',
    icon: '☑',
    inDock: false,
    init: initTodo
  });
})(window, document);
