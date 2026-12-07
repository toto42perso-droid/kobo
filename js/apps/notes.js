/* ==========================================================================
   Application 4 : Bloc-notes rapide — ES5 STRICT
   Sauvegarde instantanée dans localStorage, notes multiples, export .txt.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var state = {
    notes: [],
    activeId: null
  };

  var els = {};

  function generateId() {
    return 'n_' + new Date().getTime() + '_' + Math.floor(Math.random() * 10000);
  }

  function formatStamp() {
    var d = new Date();
    var day = d.getDate() < 10 ? '0' + d.getDate() : '' + d.getDate();
    var mon = (d.getMonth() + 1) < 10 ? '0' + (d.getMonth() + 1) : '' + (d.getMonth() + 1);
    var hh = d.getHours() < 10 ? '0' + d.getHours() : '' + d.getHours();
    var mm = d.getMinutes() < 10 ? '0' + d.getMinutes() : '' + d.getMinutes();
    return day + '/' + mon + ' ' + hh + ':' + mm;
  }

  function loadNotesState() {
    var saved = window.KoboOS.loadJson('notes_state', null);
    if (saved && saved.notes && saved.notes.length > 0) {
      state.notes = saved.notes;
      state.activeId = saved.activeId || state.notes[0].id;
    } else {
      var firstId = generateId();
      state.notes = [{
        id: firstId,
        title: 'Première note',
        body: 'Vos notes sont sauvegardées instantanément dans la mémoire locale de votre Kobo à chaque frappe.',
        updatedAt: formatStamp()
      }];
      state.activeId = firstId;
      saveNotesState();
    }
  }

  function saveNotesState() {
    window.KoboOS.saveJson('notes_state', state);
  }

  function findActiveNote() {
    var i;
    for (i = 0; i < state.notes.length; i++) {
      if (state.notes[i].id === state.activeId) {
        return state.notes[i];
      }
    }
    return state.notes.length > 0 ? state.notes[0] : null;
  }

  function renderNotesList() {
    if (!els.list) {
      return;
    }
    els.list.innerHTML = '';
    var i;
    for (i = 0; i < state.notes.length; i++) {
      (function (note) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = (note.id === state.activeId) ? 'note-item active' : 'note-item';
        var title = note.title || 'Sans titre';
        btn.innerHTML =
          '<strong>' + window.KoboOS.escapeHtml(title) + '</strong><br>' +
          '<span style="font-size:14px;">' + window.KoboOS.escapeHtml(note.updatedAt || '') + '</span>';
        window.KoboOS.bindTap(btn, function () {
          state.activeId = note.id;
          saveNotesState();
          renderAll();
        });
        els.list.appendChild(btn);
      })(state.notes[i]);
    }
  }

  function renderEditor() {
    var note = findActiveNote();
    if (!note) {
      els.titleInput.value = '';
      els.bodyInput.value = '';
      els.meta.innerHTML = 'Aucune note sélectionnée';
      return;
    }
    state.activeId = note.id;
    els.titleInput.value = note.title || '';
    els.bodyInput.value = note.body || '';
    els.meta.innerHTML = 'Sauvegardé automatiquement (' + (note.body ? note.body.length : 0) + ' car.) — ' + (note.updatedAt || '');
  }

  function renderAll() {
    renderNotesList();
    renderEditor();
  }

  function createNewNote() {
    var n = {
      id: generateId(),
      title: 'Note ' + (state.notes.length + 1),
      body: '',
      updatedAt: formatStamp()
    };
    state.notes.unshift(n);
    state.activeId = n.id;
    saveNotesState();
    renderAll();
    els.titleInput.focus();
  }

  function deleteCurrentNote() {
    if (state.notes.length === 0) {
      return;
    }
    var filtered = [];
    var i;
    for (i = 0; i < state.notes.length; i++) {
      if (state.notes[i].id !== state.activeId) {
        filtered.push(state.notes[i]);
      }
    }
    state.notes = filtered;
    if (state.notes.length === 0) {
      createNewNote();
      return;
    }
    state.activeId = state.notes[0].id;
    saveNotesState();
    renderAll();
  }

  function onEditorInput() {
    var note = findActiveNote();
    if (!note) {
      return;
    }
    note.title = els.titleInput.value || 'Sans titre';
    note.body = els.bodyInput.value || '';
    note.updatedAt = formatStamp();
    saveNotesState();
    els.meta.innerHTML = 'Sauvegardé (' + note.body.length + ' car.) — ' + note.updatedAt;
    renderNotesList();
  }

  function initNotes(container) {
    loadNotesState();

    container.innerHTML =
      '<div>' +
        '<div class="toolbar">' +
          '<button type="button" class="btn btn-primary" id="notes-btn-new">+ Nouvelle note</button>' +
          '<button type="button" class="btn" id="notes-btn-delete">Supprimer la note</button>' +
          '<span id="notes-meta" class="muted" style="margin-left:10px;font-size:17px;"></span>' +
        '</div>' +
        '<div class="notes-layout">' +
          '<div class="notes-sidebar" id="notes-list"></div>' +
          '<div class="notes-editor">' +
            '<input type="text" id="notes-title-input" placeholder="Titre de la note...">' +
            '<textarea id="notes-body-input" class="notes-textarea" placeholder="Écrivez votre note ici..."></textarea>' +
          '</div>' +
        '</div>' +
      '</div>';

    els.list = document.getElementById('notes-list');
    els.titleInput = document.getElementById('notes-title-input');
    els.bodyInput = document.getElementById('notes-body-input');
    els.meta = document.getElementById('notes-meta');

    window.KoboOS.bindTap(document.getElementById('notes-btn-new'), createNewNote);
    window.KoboOS.bindTap(document.getElementById('notes-btn-delete'), deleteCurrentNote);

    els.titleInput.addEventListener('input', onEditorInput, false);
    els.titleInput.addEventListener('keyup', onEditorInput, false);
    els.bodyInput.addEventListener('input', onEditorInput, false);
    els.bodyInput.addEventListener('keyup', onEditorInput, false);

    renderAll();
  }

  window.KoboOS.registerApp({
    id: 'notes',
    title: 'Bloc-notes Rapide',
    shortTitle: 'Notes',
    icon: '✎',
    init: initNotes
  });
})(window, document);
