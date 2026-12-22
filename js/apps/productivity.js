/* Applications personnelles : aucun préchargement réseau ni mode hors connexion ajouté. ES5. */
(function (window, document) {
  'use strict';
  var os = window.InkOS;
  var ws = window.InkWorkspace;
  function esc(value) { return os.escapeHtml(String(value === undefined || value === null ? '' : value)); }
  function button(action, label, id) { return '<button type="button" class="btn" data-action="' + action + '" data-id="' + esc(id || '') + '">' + label + '</button>'; }
  function field(id, label, value, multiline) { return '<label for="' + id + '">' + label + '</label>' + (multiline ? '<textarea id="' + id + '">' + esc(value || '') + '</textarea>' : '<input id="' + id + '" type="text" value="' + esc(value || '') + '">'); }
  function val(id) { return document.getElementById(id).value.replace(/^\s+|\s+$/g, ''); }
  function rows(key) { return ws.items(key).filter(function (row) { return row && typeof row === 'object' && typeof row.id === 'string'; }); }
  function mount(id, title, content, action, show, hide) {
    var root;
    os.registerApp({ id: id, title: title, shortTitle: title, icon: title.substring(0, 2), init: function (container) {
      root = container;
      root.innerHTML = '<h1>' + title + '</h1>' + content + '<p id="' + id + '-status" role="status"></p><div id="' + id + '-results"></div>';
      os.bindTap(root, function (event) {
        var node = event.target;
        while (node && node !== root) {
          if (node.getAttribute && node.getAttribute('data-action')) { action(node.getAttribute('data-action'), node.getAttribute('data-id')); return; }
          node = node.parentNode;
        }
      });
    }, onShow: function () { show(root); }, onHide: hide || function () {}, onClose: hide || function () {} });
  }
  function result(id, html) { document.getElementById(id + '-results').innerHTML = html; }
  function status(id, text) { document.getElementById(id + '-status').textContent = text; }
  function remove(key, id) {
    var data = rows(key); var record = data.filter(function (row) { return row.id === id; })[0];
    if (!record || !ws.archive(key, record)) { return false; }
    return ws.put(key, data.filter(function (row) { return row.id !== id; }));
  }

  var agendaMode = 'month'; var agendaMonth = ws.today().slice(0, 7);
  function agenda() {
    var list = rows('agenda_state').sort(function (a, b) { return String(a.date + a.time).localeCompare(String(b.date + b.time)); });
    var chosen = val('agenda-date') || ws.today(); var html = '';
    if (agendaMode === 'month') {
      var first = new Date(Number(agendaMonth.slice(0, 4)), Number(agendaMonth.slice(5)) - 1, 1, 12);
      var offset = (first.getDay() + 6) % 7; var total = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
      html = '<h2>' + esc(agendaMonth) + '</h2><table class="month-table"><thead><tr>';
      ['L', 'M', 'M', 'J', 'V', 'S', 'D'].forEach(function (d) { html += '<th>' + d + '</th>'; });
      html += '</tr></thead><tbody>';
      var cell;
      for (cell = 0; cell < Math.ceil((offset + total) / 7) * 7; cell++) {
        if (cell % 7 === 0) { html += '<tr>'; }
        var day = cell - offset + 1;
        var date = agendaMonth + '-' + ('0' + day).slice(-2);
        html += '<td>' + (day > 0 && day <= total ? button('day', String(day) + (list.some(function (r) { return r.date === date; }) ? ' *' : ''), date) : '') + '</td>';
        if (cell % 7 === 6) { html += '</tr>'; }
      }
      html += '</tbody></table>';
    }
    var begin = new Date(chosen + 'T12:00:00'); begin.setDate(begin.getDate() - (begin.getDay() + 6) % 7);
    var end = new Date(begin.getTime()); end.setDate(end.getDate() + 7);
    list.forEach(function (r) {
      var d = new Date(r.date + 'T12:00:00');
      if ((agendaMode === 'month' && String(r.date).slice(0, 7) !== agendaMonth) || (agendaMode === 'week' && (d < begin || d >= end))) { return; }
      html += '<article class="panel"><strong>' + esc(r.date + ' ' + r.time + ' — ' + r.name) + '</strong>' + button('delete', 'Supprimer', r.id) + '</article>';
    });
    result('agenda', html || 'Aucun rendez-vous.');
    var due = list.filter(function (r) { return r.date === ws.today(); }); status('agenda', due.length + ' rendez-vous aujourd’hui');
  }
  mount('agenda', 'Agenda', field('agenda-name', 'Rendez-vous') + field('agenda-date', 'Date AAAA-MM-JJ', ws.today()) + field('agenda-time', 'Heure HH:MM', '09:00') +
    button('add', 'Ajouter') + button('week', 'Semaine') + button('month', 'Mois') + button('previous', 'Mois précédent') + button('next', 'Mois suivant'), function (action, id) {
    if (action === 'add') {
      if (!val('agenda-name') || !ws.dateValid(val('agenda-date')) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(val('agenda-time'))) { status('agenda', 'Titre, date ou heure invalide.'); return; }
      var list = rows('agenda_state'); list.push({ id: ws.id(), name: val('agenda-name'), date: val('agenda-date'), time: val('agenda-time') }); ws.put('agenda_state', list); document.getElementById('agenda-name').value = ''; agendaMonth = val('agenda-date').slice(0, 7);
    } else if (action === 'delete') { remove('agenda_state', id); }
    else if (action === 'day') { document.getElementById('agenda-date').value = id; }
    else if (action === 'month' || action === 'week') { agendaMode = action; }
    else if (action === 'previous' || action === 'next') {
      var d = new Date(Number(agendaMonth.slice(0, 4)), Number(agendaMonth.slice(5)) - 1 + (action === 'next' ? 1 : -1), 1, 12);
      agendaMonth = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
    }
    agenda();
  }, agenda);

  function shopping() {
    var list = rows('shopping_state').filter(function (r) { return r.list === (val('shopping-list') || 'Courses'); });
    list.sort(function (a, b) { return Number(!!a.done) - Number(!!b.done); });
    var html = ''; list.forEach(function (r) { html += '<article class="panel">' + button('toggle', r.done ? '✓ Acheté' : 'À acheter', r.id) + '<strong>' + esc(r.name) + '</strong> × ' + esc(r.quantity) + button('delete', 'Supprimer', r.id) + '</article>'; });
    var names = []; rows('shopping_state').forEach(function (r) { if (names.indexOf(r.list) < 0) { names.push(r.list); } });
    result('shopping', '<div>' + names.map(function (name) { return button('list', esc(name), name); }).join('') + '</div>' + html);
    status('shopping', list.filter(function (r) { return !r.done; }).length + ' article(s) à acheter');
  }
  mount('shopping', 'Courses', field('shopping-list', 'Liste', 'Courses') + button('show', 'Ouvrir cette liste') + field('shopping-name', 'Article') + field('shopping-quantity', 'Quantité', '1') + button('add', 'Ajouter'), function (action, id) {
    var list = rows('shopping_state');
    if (action === 'add') {
      if (!val('shopping-name') || !val('shopping-quantity')) { status('shopping', 'Article et quantité requis.'); return; }
      list.push({ id: ws.id(), list: val('shopping-list') || 'Courses', name: val('shopping-name'), quantity: val('shopping-quantity'), done: false }); ws.put('shopping_state', list); document.getElementById('shopping-name').value = '';
    } else if (action === 'toggle') { list.forEach(function (r) { if (r.id === id) { r.done = !r.done; } }); ws.put('shopping_state', list); }
    else if (action === 'delete') { remove('shopping_state', id); }
    else if (action === 'list') { document.getElementById('shopping-list').value = id; }
    shopping();
  }, shopping);

  var cardId = ''; var revealed = false;
  function cards() {
    var list = rows('cards_state'); var now = new Date().getTime();
    var card = list.filter(function (r) { return r.id === cardId; })[0] || list.filter(function (r) { return !r.due || r.due <= now; })[0];
    cardId = card ? card.id : '';
    var html = card ? '<article class="panel"><h2>' + esc(card.question) + '</h2>' + (revealed ? '<p class="prewrap">' + esc(card.answer) + '</p>' + button('again', 'À revoir') + button('good', 'Bien') + button('easy', 'Facile') : button('reveal', 'Voir la réponse')) + button('delete', 'Supprimer', card.id) + '</article>' : '<p>Aucune fiche à réviser.</p>';
    html += list.map(function (r) { return button('select', esc(r.question), r.id); }).join('');
    result('cards', html); status('cards', list.filter(function (r) { return !r.due || r.due <= now; }).length + ' fiche(s) à réviser sur ' + list.length);
  }
  mount('cards', 'Flashcards', field('cards-question', 'Question') + field('cards-answer', 'Réponse', '', true) + button('add', 'Créer une fiche') + field('cards-import', 'Import TSV : question puis tabulation puis réponse, une fiche par ligne', '', true) + button('import', 'Importer les fiches') + button('export', 'Exporter'), function (action, id) {
    var list = rows('cards_state');
    if (action === 'add' || action === 'import') {
      var pairs = action === 'add' ? [[val('cards-question'), val('cards-answer')]] : val('cards-import').split(/\r?\n/).map(function (line) { return line.split('\t'); });
      if (!pairs.length || pairs.some(function (p) { return p.length !== 2 || !p[0] || !p[1]; })) { status('cards', 'Question et réponse requises, deux colonnes par ligne.'); return; }
      pairs.forEach(function (p) { list.push({ id: ws.id(), question: p[0], answer: p[1], due: 0, interval: 0 }); }); ws.put('cards_state', list);
      document.getElementById('cards-question').value = ''; document.getElementById('cards-answer').value = ''; document.getElementById('cards-import').value = '';
    } else if (action === 'reveal') { revealed = true; }
    else if (['again', 'good', 'easy'].indexOf(action) !== -1 && revealed) {
      list.forEach(function (r) { if (r.id === cardId) { r.interval = action === 'again' ? 0 : (action === 'easy' ? Math.max(3, (r.interval || 1) * 2) : Math.max(1, (r.interval || 0) * 2)); r.due = new Date().getTime() + (r.interval ? r.interval * 86400000 : 600000); } }); ws.put('cards_state', list); cardId = ''; revealed = false;
    } else if (action === 'select') { cardId = id; revealed = false; }
    else if (action === 'delete') { remove('cards_state', id); cardId = ''; revealed = false; }
    else if (action === 'export') { ws.exportText('flashcards.tsv', list.map(function (r) { return r.question.replace(/[\t\n]/g, ' ') + '\t' + r.answer.replace(/[\t\n]/g, ' '); }).join('\n')); }
    cards();
  }, cards);

  var dictionaryRequest = null;
  function stopDictionary() { if (dictionaryRequest) { dictionaryRequest.abort(); dictionaryRequest = null; } }
  function dictionary() { result('dictionary', rows('dictionary_state').map(function (r) { return button('word', esc(r.word), r.word) + button('delete', 'Retirer', r.id); }).join('')); }
  function lookup() {
    stopDictionary(); var word = val('dictionary-word'); if (!word) { return; }
    status('dictionary', 'Recherche…'); document.getElementById('dictionary-definition').textContent = '';
    dictionaryRequest = ws.json('https://fr.wiktionary.org/w/api.php?action=parse&prop=text&format=json&origin=*&page=' + encodeURIComponent(word), function (error, data) {
      dictionaryRequest = null; if (error) { status('dictionary', error); return; }
      var parsed = data && data.parse && data.parse.text; var html = parsed && parsed['*']; var text = '';
      if (typeof html === 'string') {
        html = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<\/(p|li|h[1-6]|div|tr)>/gi, '\n').replace(/<br[^>]*>/gi, '\n').replace(/<[^>]*>/g, '');
        var decoder = document.createElement('textarea'); decoder.innerHTML = html; text = decoder.value;
      }
      document.getElementById('dictionary-definition').textContent = text || 'Définition introuvable.'; status('dictionary', 'Wiktionnaire');
    });
  }
  mount('dictionary', 'Dictionnaire', field('dictionary-word', 'Mot') + button('lookup', 'Rechercher') + button('save', 'Garder le mot') + '<div id="dictionary-definition" class="panel prewrap"></div>', function (action, id) {
    if (action === 'lookup' || action === 'word') { if (id) { document.getElementById('dictionary-word').value = id; } lookup(); }
    if (action === 'save' && val('dictionary-word')) { var list = rows('dictionary_state'); var word = val('dictionary-word'); if (!list.some(function (r) { return r.word === word; })) { list.push({ id: ws.id(), word: word }); ws.put('dictionary_state', list); } dictionary(); }
    if (action === 'delete') { ws.put('dictionary_state', rows('dictionary_state').filter(function (r) { return r.id !== id; })); dictionary(); }
  }, dictionary, stopDictionary);

  function money(cents) { return (cents / 100).toFixed(2).replace('.', ',') + ' €'; }
  function budget() {
    var month = val('budget-month'); var sums = {}; var total = 0; var html = '';
    rows('budget_state').forEach(function (r) {
      if (String(r.date).slice(0, 7) !== month || typeof r.cents !== 'number' || !isFinite(r.cents)) { return; }
      total += r.cents; var key = 'c:' + r.category; sums[key] = (sums[key] || 0) + r.cents;
      html += '<article class="panel">' + esc(r.date + ' — ' + r.name + ' · ' + r.category) + '<strong> ' + money(r.cents) + '</strong>' + button('delete', 'Supprimer', r.id) + '</article>';
    });
    status('budget', 'Total du mois : ' + money(total));
    result('budget', '<div class="panel">' + Object.keys(sums).map(function (k) { return '<p>' + esc(k.substring(2)) + ' : ' + money(sums[k]) + '</p>'; }).join('') + '</div>' + html);
  }
  mount('budget', 'Budget', field('budget-month', 'Mois AAAA-MM', ws.today().slice(0, 7)) + button('show', 'Afficher') + field('budget-date', 'Date AAAA-MM-JJ', ws.today()) + field('budget-name', 'Dépense') + field('budget-category', 'Catégorie', 'Divers') + field('budget-amount', 'Montant en euros') + button('add', 'Ajouter') + button('export', 'Exporter'), function (action, id) {
    var list = rows('budget_state');
    if (action === 'add') {
      var amount = val('budget-amount').replace(',', '.');
      if (!/^\d{1,9}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0 || !val('budget-name') || !ws.dateValid(val('budget-date'))) { status('budget', 'Montant positif, nom et date valides requis.'); return; }
      list.push({ id: ws.id(), date: val('budget-date'), name: val('budget-name'), category: val('budget-category') || 'Divers', cents: Math.round(Number(amount) * 100) }); ws.put('budget_state', list); document.getElementById('budget-name').value = ''; document.getElementById('budget-amount').value = '';
    } else if (action === 'delete') { remove('budget_state', id); }
    else if (action === 'export') { ws.exportText('budget.json', JSON.stringify(list, null, 2)); }
    budget();
  }, budget);

  var journalId = '';
  function journal() {
    var q = val('journal-query').toLowerCase();
    result('journal', rows('journal_state').filter(function (r) { return String(r.body).toLowerCase().indexOf(q) !== -1; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).map(function (r) { return '<article class="panel">' + button('open', esc(r.date), r.id) + '<p class="prewrap">' + esc(r.body) + '</p>' + button('delete', 'Supprimer', r.id) + '</article>'; }).join(''));
  }
  mount('journal', 'Journal', field('journal-date', 'Date AAAA-MM-JJ', ws.today()) + field('journal-body', 'Texte', '', true) + button('save', 'Enregistrer') + button('new', 'Nouvelle entrée') + button('export', 'Exporter') + field('journal-query', 'Rechercher') + button('search', 'Chercher'), function (action, id) {
    var list = rows('journal_state');
    if (action === 'save') {
      if (!ws.dateValid(val('journal-date')) || !val('journal-body')) { status('journal', 'Date et texte requis.'); return; }
      var conflict = list.filter(function (r) { return r.date === val('journal-date') && r.id !== journalId; })[0];
      if (journalId && conflict) { status('journal', 'Une entrée existe déjà à cette date.'); return; }
      var record = list.filter(function (r) { return journalId ? r.id === journalId : r.date === val('journal-date'); })[0];
      if (!record) { record = { id: ws.id() }; list.push(record); }
      record.date = val('journal-date'); record.body = val('journal-body'); journalId = record.id; ws.put('journal_state', list); status('journal', 'Enregistré.');
    } else if (action === 'open') { var found = list.filter(function (r) { return r.id === id; })[0]; if (found) { journalId = id; document.getElementById('journal-date').value = found.date; document.getElementById('journal-body').value = found.body; } }
    else if (action === 'new') { journalId = ''; document.getElementById('journal-body').value = ''; document.getElementById('journal-date').value = ws.today(); }
    else if (action === 'delete') { remove('journal_state', id); if (journalId === id) { journalId = ''; document.getElementById('journal-body').value = ''; } }
    else if (action === 'export') { ws.exportText('journal.txt', list.map(function (r) { return r.date + '\n' + r.body; }).join('\n\n')); }
    journal();
  }, journal);
})(window, document);
