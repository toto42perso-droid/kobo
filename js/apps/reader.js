/* ==========================================================================
   Application 1 : Lecteur d'E-books (TXT / HTML / Markdown) — ES5 STRICT
   Découpage en pages plein écran sans barre de défilement, tap gauche/droite,
   marque-page auto dans localStorage, réglage taille de police et marges.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var EMPTY_BOOK_TITLE = 'Aucun document';
  /* Ancien document intégré : comparaison exacte pour ne pas effacer un livre personnel. */
  var LEGACY_BOOK_CONTENT =
    '# Bienvenue sur Ink OS\n\n' +
    'Ce WebOS ultra-léger est conçu spécifiquement pour votre **liseuse** équipée d\'un écran à encre électronique **1080 × 1440 px** et du moteur **AppleWebKit/538.1**.\n\n' +
    '## Navigation sans défilement\n\n' +
    'Pour préserver la lisibilité E-Ink et éviter tout effet de rémanence (ghosting), ce lecteur découpe automatiquement vos textes en pages fixes adaptées à la hauteur exacte de l\'écran.\n\n' +
    '- **Tapotez à droite** de la page (ou sur le bouton Suivant) pour avancer.\n' +
    '- **Tapotez à gauche** de la page (ou sur le bouton Précédent) pour reculer.\n' +
    '- Votre **marque-page** est enregistré automatiquement dans la mémoire locale à chaque changement de page.\n\n' +
    '## Formats pris en charge\n\n' +
    '1. **Fichiers Texte (.txt)** : paragraphes propres et mise en page typographique.\n' +
    '2. **Markdown (.md)** : titres, listes, citations, gras et italique convertis à la volée.\n' +
    '3. **HTML (.html / .htm)** : nettoyage sécurisé des scripts et styles lourds pour ne conserver que la structure de lecture.\n\n' +
    '## Réglages typographiques\n\n' +
    'Utilisez le bouton **Réglages / Importer** en haut du lecteur pour ajuster la taille des caractères de lecture, l\'épaisseur des marges latérales, importer un fichier local ou coller directement un article complet.';

  var state = {
    title: EMPTY_BOOK_TITLE,
    format: 'txt',
    rawText: '',
    fontSizePx: 26,
    marginPx: 32,
    currentPage: 0,
    bookmarks: {}
  };

  var libraryId = '';
  function libraryItems() { var data = window.InkOS.loadJson('library_state', {}) || {}; return data.items instanceof Array ? data.items : []; }
  function saveLibrary() {
    if (!state.rawText) { return; }
    var list = libraryItems(); var record = null;
    list.forEach(function (row) { if (row && (row.id === libraryId || (!libraryId && row.title === state.title && row.rawText === state.rawText))) { record = row; } });
    if (!record) { record = { id: 'book_' + new Date().getTime() + '_' + Math.floor(Math.random() * 1000000), annotations: [] }; list.push(record); }
    libraryId = record.id; record.title = state.title; record.rawText = state.rawText; record.format = state.format; record.currentPage = state.currentPage;
    window.InkOS.saveJson('library_state', { items: list });
  }
  function libraryTools() {
    var select = document.getElementById('reader-library'); if (!select) { return; }
    select.innerHTML = '';
    libraryItems().forEach(function (book) { if (!book || typeof book.id !== 'string') { return; } var option = document.createElement('option'); option.value = book.id; option.textContent = book.title || 'Document'; option.selected = book.id === libraryId; select.appendChild(option); });
    var toc = document.getElementById('reader-toc'); toc.innerHTML = '';
    var headings = []; var match;
    var regex = state.format === 'md' ? /^#{1,6}\s+(.+)$/gm : /<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi;
    if (state.format !== 'txt') { while ((match = regex.exec(state.rawText))) { headings.push(match[1].replace(/<[^>]*>/g, '')); } }
    headings.forEach(function (text) { var option = document.createElement('option'); option.value = text; option.textContent = text; toc.appendChild(option); });
  }
  function findPage(text, from) {
    if (!text) { return; }
    var i;
    for (i = 0; i < pages.length; i++) { var index = (from + i) % pages.length; var probe = document.createElement('div'); probe.innerHTML = pages[index]; if (probe.textContent.toLowerCase().indexOf(text.toLowerCase()) !== -1) { state.currentPage = index; toggleDrawer(false); renderCurrentPage(); return; } }
    document.getElementById('reader-tool-status').textContent = 'Aucun résultat dans le document.';
  }
  var pages = [];
  var drawerOpen = false;
  var els = {};

  function loadReaderState() {
    var saved = window.InkOS.loadJson('reader_state', null);
    if (saved && typeof saved === 'object') {
      state.title = saved.title || EMPTY_BOOK_TITLE;
      state.format = saved.format || 'txt';
      state.rawText = typeof saved.rawText === 'string' ? saved.rawText : '';
      state.fontSizePx = saved.fontSizePx || 26;
      state.marginPx = (typeof saved.marginPx === 'number') ? saved.marginPx : 32;
      state.currentPage = saved.currentPage || 0;
      state.bookmarks = saved.bookmarks || {};
      if (state.title === 'Guide de bienvenue — Ink OS' && state.rawText === LEGACY_BOOK_CONTENT) {
        state.title = EMPTY_BOOK_TITLE; state.format = 'txt'; state.rawText = ''; state.currentPage = 0;
      }
    }
  }

  function saveReaderState() {
    state.bookmarks[state.title] = state.currentPage;
    window.InkOS.saveJson('reader_state', state);
    saveLibrary();
  }

  function stripHtmlToBlocks(html) {
    var cleaned = String(html || '');
    cleaned = cleaned.replace(/<script[\s\S]*?<\/script>/gi, '');
    cleaned = cleaned.replace(/<style[\s\S]*?<\/style>/gi, '');
    cleaned = cleaned.replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|blockquote|tr)>/gi, '\n\n');
    cleaned = cleaned.replace(/<br\s*\/?>/gi, '\n');
    cleaned = cleaned.replace(/<li[^>]*>/gi, '• ');
    cleaned = cleaned.replace(/<[^>]+>/g, '');
    cleaned = cleaned.replace(/&nbsp;/gi, ' ');
    cleaned = cleaned.replace(/&amp;/gi, '&');
    cleaned = cleaned.replace(/&lt;/gi, '<');
    cleaned = cleaned.replace(/&gt;/gi, '>');
    cleaned = cleaned.replace(/&quot;/gi, '"');
    cleaned = cleaned.replace(/&#39;/gi, '\'');
    return plainTextToBlocks(cleaned);
  }

  function formatInlineMarkdown(escaped) {
    var out = escaped;
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    out = out.replace(/\x60([^\x60]+)\x60/g, '<code>$1</code>');
    return out;
  }

  function markdownToBlocks(md) {
    var lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
    var blocks = [];
    var buffer = [];
    var i;
    var line;
    var trimmed;

    function flushParagraph() {
      if (buffer.length > 0) {
        var joined = window.InkOS.escapeHtml(buffer.join(' '));
        blocks.push('<p style="margin:0 0 0.75em 0;">' + formatInlineMarkdown(joined) + '</p>');
        buffer = [];
      }
    }

    for (i = 0; i < lines.length; i++) {
      line = lines[i];
      trimmed = line.replace(/^\s+|\s+$/g, '');
      if (!trimmed) {
        flushParagraph();
      } else if (trimmed.indexOf('### ') === 0) {
        flushParagraph();
        blocks.push('<h3 style="margin:0.4em 0 0.4em 0;">' + formatInlineMarkdown(window.InkOS.escapeHtml(trimmed.substring(4))) + '</h3>');
      } else if (trimmed.indexOf('## ') === 0) {
        flushParagraph();
        blocks.push('<h2 style="margin:0.45em 0 0.45em 0;border-bottom:2px solid #000000;padding-bottom:4px;">' + formatInlineMarkdown(window.InkOS.escapeHtml(trimmed.substring(3))) + '</h2>');
      } else if (trimmed.indexOf('# ') === 0) {
        flushParagraph();
        blocks.push('<h1 style="margin:0.3em 0 0.5em 0;">' + formatInlineMarkdown(window.InkOS.escapeHtml(trimmed.substring(2))) + '</h1>');
      } else if (trimmed.indexOf('- ') === 0 || trimmed.indexOf('* ') === 0) {
        flushParagraph();
        blocks.push('<p style="margin:0 0 0.45em 0.8em;">• ' + formatInlineMarkdown(window.InkOS.escapeHtml(trimmed.substring(2))) + '</p>');
      } else if (/^\d+\.\s+/.test(trimmed)) {
        flushParagraph();
        blocks.push('<p style="margin:0 0 0.45em 0.8em;">' + formatInlineMarkdown(window.InkOS.escapeHtml(trimmed)) + '</p>');
      } else if (trimmed.indexOf('> ') === 0) {
        flushParagraph();
        blocks.push('<blockquote style="margin:0 0 0.75em 0;padding-left:14px;border-left:4px solid #000000;">' + formatInlineMarkdown(window.InkOS.escapeHtml(trimmed.substring(2))) + '</blockquote>');
      } else {
        buffer.push(trimmed);
      }
    }
    flushParagraph();
    return blocks;
  }

  function plainTextToBlocks(txt) {
    var normalized = String(txt || '').replace(/\r\n/g, '\n');
    var rawParas = normalized.split(/\n\s*\n/);
    var blocks = [];
    var i;
    var p;
    for (i = 0; i < rawParas.length; i++) {
      p = rawParas[i].replace(/^\s+|\s+$/g, '');
      if (p) {
        blocks.push('<p style="margin:0 0 0.75em 0;">' + window.InkOS.escapeHtml(p).replace(/\n/g, '<br>') + '</p>');
      }
    }
    return blocks;
  }

  function splitOversizedBlock(blockHtml, maxChars) {
    var plain = blockHtml.replace(/<[^>]+>/g, '');
    if (plain.length <= maxChars) {
      return [blockHtml];
    }
    var words = plain.split(/\s+/);
    var chunks = [];
    var cur = '';
    var i;
    for (i = 0; i < words.length; i++) {
      if ((cur.length + words[i].length + 1) > maxChars && cur.length > 0) {
        chunks.push('<p style="margin:0 0 0.75em 0;">' + window.InkOS.escapeHtml(cur) + '</p>');
        cur = words[i];
      } else {
        cur = cur ? (cur + ' ' + words[i]) : words[i];
      }
    }
    if (cur) {
      chunks.push('<p style="margin:0 0 0.75em 0;">' + window.InkOS.escapeHtml(cur) + '</p>');
    }
    return chunks;
  }

  function paginateBook() {
    if (!els.pageContent || !els.stage) {
      return;
    }

    var stageW = els.stage.clientWidth || 980;
    var availViewportH = (window.innerHeight || 1360) - 270;
    if (availViewportH < 360) {
      availViewportH = 620;
    }
    els.stage.style.height = availViewportH + 'px';
    var stageH = els.stage.clientHeight || availViewportH;
    var pad = state.marginPx;
    var usableW = Math.max(240, stageW - pad * 2);
    var usableH = Math.max(220, stageH - pad * 2);

    els.pageContent.style.fontSize = state.fontSizePx + 'px';
    els.pageContent.style.lineHeight = '1.5';
    els.pageContent.style.padding = pad + 'px';

    var lineHeightPx = Math.round(state.fontSizePx * 1.5);
    var approxCharsPerLine = Math.max(20, Math.floor(usableW / (state.fontSizePx * 0.56)));
    var approxLinesPerPage = Math.max(6, Math.floor(usableH / lineHeightPx) - 1);
    var maxCharsPerBlock = Math.max(200, approxCharsPerLine * approxLinesPerPage);

    var rawBlocks;
    if (state.format === 'html') {
      rawBlocks = stripHtmlToBlocks(state.rawText);
    } else if (state.format === 'md') {
      rawBlocks = markdownToBlocks(state.rawText);
    } else {
      rawBlocks = plainTextToBlocks(state.rawText);
    }

    var normalizedBlocks = [];
    var i;
    var j;
    var sub;
    for (i = 0; i < rawBlocks.length; i++) {
      sub = splitOversizedBlock(rawBlocks[i], maxCharsPerBlock);
      for (j = 0; j < sub.length; j++) {
        normalizedBlocks.push(sub[j]);
      }
    }

    if (normalizedBlocks.length === 0) {
      pages = ['<p>(Document vide)</p>'];
      state.currentPage = 0;
      renderCurrentPage();
      return;
    }

    /* Mesure réelle dans le DOM pour garantir zéro débordement vertical */
    var measureBox = document.createElement('div');
    measureBox.style.position = 'absolute';
    measureBox.style.visibility = 'hidden';
    measureBox.style.left = '-9999px';
    measureBox.style.top = '0';
    measureBox.style.width = stageW + 'px';
    measureBox.style.padding = pad + 'px';
    measureBox.style.fontSize = state.fontSizePx + 'px';
    measureBox.style.lineHeight = '1.5';
    measureBox.style.textAlign = 'justify';
    measureBox.style.wordWrap = 'break-word';
    document.body.appendChild(measureBox);

    var builtPages = [];
    var currentHtml = '';
    var candidateHtml = '';

    for (i = 0; i < normalizedBlocks.length; i++) {
      candidateHtml = currentHtml + normalizedBlocks[i];
      measureBox.innerHTML = candidateHtml;
      if (measureBox.scrollHeight > stageH && currentHtml !== '') {
        builtPages.push(currentHtml);
        currentHtml = normalizedBlocks[i];
      } else {
        currentHtml = candidateHtml;
      }
    }
    if (currentHtml !== '') {
      builtPages.push(currentHtml);
    }

    document.body.removeChild(measureBox);

    pages = builtPages.length > 0 ? builtPages : ['<p>(Document vide)</p>'];
    if (state.currentPage >= pages.length) {
      state.currentPage = pages.length - 1;
    }
    if (state.currentPage < 0) {
      state.currentPage = 0;
    }
    renderCurrentPage();
  }

  function renderCurrentPage() {
    if (!els.pageContent) {
      return;
    }
    if (pages.length === 0) {
      els.pageContent.innerHTML = '';
      return;
    }
    els.pageContent.innerHTML = pages[state.currentPage] || '';
    els.titleLabel.innerHTML = window.InkOS.escapeHtml(state.title);
    var total = pages.length;
    var curr = state.currentPage + 1;
    var pct = Math.round((curr / total) * 100);
    els.progressLabel.innerHTML = 'Page ' + curr + ' / ' + total + ' (' + pct + ' %)';
    els.settingsSummary.innerHTML = 'Police ' + state.fontSizePx + 'px · Marge ' + state.marginPx + 'px';
    saveReaderState();
  }

  function goPrevPage() {
    if (state.currentPage > 0) {
      state.currentPage -= 1;
      renderCurrentPage();
    }
  }

  function goNextPage() {
    if (state.currentPage < pages.length - 1) {
      state.currentPage += 1;
      renderCurrentPage();
    }
  }

  function detectFormatFromName(filename) {
    var lower = String(filename || '').toLowerCase();
    if (lower.indexOf('.md') !== -1 || lower.indexOf('.markdown') !== -1) {
      return 'md';
    }
    if (lower.indexOf('.htm') !== -1 || lower.indexOf('.html') !== -1) {
      return 'html';
    }
    return 'txt';
  }

  function loadNewBook(title, rawText, format) {
    saveLibrary(); libraryId = '';
    state.title = title || 'Document sans titre';
    state.rawText = rawText || '';
    state.format = format || 'txt';
    if (typeof state.bookmarks[state.title] === 'number') {
      state.currentPage = state.bookmarks[state.title];
    } else {
      state.currentPage = 0;
    }
    toggleDrawer(false);
    paginateBook();
  }

  function toggleDrawer(forceState) {
    drawerOpen = (typeof forceState === 'boolean') ? forceState : !drawerOpen;
    if (drawerOpen) { libraryTools(); }
    if (els.drawer) {
      els.drawer.style.display = drawerOpen ? 'block' : 'none';
    }
    if (els.stage) {
      els.stage.style.display = drawerOpen ? 'none' : 'block';
    }
    if (els.footer) {
      els.footer.style.display = drawerOpen ? 'none' : '';
    }
    if (!drawerOpen) {
      paginateBook();
    }
  }

  function initReader(container) {
    loadReaderState(); saveLibrary();

    container.innerHTML =
      '<div class="reader-container">' +
        '<div class="reader-bar">' +
          '<div class="reader-book-title" id="reader-book-title"></div>' +
          '<div style="float:right;">' +
            '<span id="reader-settings-summary" class="muted" style="margin-right:8px;font-size:16px;"></span>' +
            '<button type="button" class="btn" id="reader-btn-drawer">Bibliothèque / Réglages</button><button type="button" class="btn" id="reader-focus">Concentration</button>' +
          '</div>' +
        '</div>' +

        '<div id="reader-drawer" class="panel" style="display:none;overflow-y:auto;max-height:1120px;">' +
          '<h2>Bibliothèque</h2><select id="reader-library" aria-label="Livres"></select><button type="button" class="btn" id="reader-open-book">Ouvrir</button><button type="button" class="btn" id="reader-delete-book">Supprimer le livre</button>' +
          '<label for="reader-search">Recherche dans le document</label><input type="text" id="reader-search"><button type="button" class="btn" id="reader-find">Résultat suivant</button>' +
          '<label for="reader-toc">Sommaire</label><select id="reader-toc"></select><button type="button" class="btn" id="reader-chapter">Aller au chapitre</button>' +
          '<label for="reader-annotation">Annotation de la page actuelle</label><textarea id="reader-annotation"></textarea><button type="button" class="btn" id="reader-annotate">Ajouter l’annotation</button><div id="reader-annotations"></div><p role="status" id="reader-tool-status"></p>' +
          '<div class="panel-header">' +
            '<span>Réglages Typographiques &amp; Importation</span>' +
            '<button type="button" class="btn btn-primary" id="reader-btn-close-drawer">Fermer &amp; Lire</button>' +
          '</div>' +
          '<div class="toolbar">' +
            '<button type="button" class="btn" id="reader-font-minus">Police A-</button>' +
            '<button type="button" class="btn" id="reader-font-plus">Police A+</button>' +
            '<button type="button" class="btn" id="reader-margin-minus">Marges -</button>' +
            '<button type="button" class="btn" id="reader-margin-plus">Marges +</button>' +
            '<button type="button" class="btn btn-subtle" id="reader-load-sample">Livre Démo</button>' +
          '</div>' +
          '<label class="field-label">Importer un fichier E-book (.txt, .md, .html) :</label>' +
          '<div class="file-input-wrapper">' +
            '<input type="file" id="reader-file-input" accept=".txt,.md,.markdown,.html,.htm,text/plain,text/markdown,text/html">' +
          '</div>' +
          '<label class="field-label">Ou coller un texte / Markdown / HTML :</label>' +
          '<input type="text" id="reader-paste-title" placeholder="Titre du document collé" style="margin-bottom:8px;">' +
          '<select id="reader-paste-format" style="margin-bottom:8px;">' +
            '<option value="txt">Format : Texte brut (.txt)</option>' +
            '<option value="md">Format : Markdown (.md)</option>' +
            '<option value="html">Format : Page Web (.html)</option>' +
          '</select>' +
          '<textarea id="reader-paste-area" rows="6" placeholder="Collez ici votre texte complet..."></textarea>' +
          '<button type="button" class="btn btn-primary btn-block" id="reader-btn-load-paste">Charger le texte collé</button>' +
        '</div>' +

        '<div class="reader-stage" id="reader-stage">' +
          '<div class="reader-tap-left" id="reader-tap-left" aria-label="Page précédente"></div>' +
          '<div class="reader-tap-right" id="reader-tap-right" aria-label="Page suivante"></div>' +
          '<div class="reader-page-content" id="reader-page-content"></div>' +
        '</div>' +

        '<div class="reader-footer" id="reader-footer">' +
          '<button type="button" class="btn" id="reader-btn-prev">&laquo; Précédent</button>' +
          '<div class="reader-progress" id="reader-progress">Page 1 / 1</div>' +
          '<button type="button" class="btn" id="reader-btn-next">Suivant &raquo;</button>' +
        '</div>' +
      '</div>';

    els.titleLabel = document.getElementById('reader-book-title');
    els.settingsSummary = document.getElementById('reader-settings-summary');
    els.drawer = document.getElementById('reader-drawer');
    els.stage = document.getElementById('reader-stage');
    els.pageContent = document.getElementById('reader-page-content');
    els.footer = document.getElementById('reader-footer');
    els.progressLabel = document.getElementById('reader-progress');
    els.fileInput = document.getElementById('reader-file-input');
    els.pasteTitle = document.getElementById('reader-paste-title');
    els.pasteFormat = document.getElementById('reader-paste-format');
    els.pasteArea = document.getElementById('reader-paste-area');

    window.InkOS.bindTap(document.getElementById('reader-focus'), function () { if (window.InkWorkspace) { window.InkWorkspace.focus(true); } });
    window.InkOS.bindTap(document.getElementById('reader-open-book'), function () {
      var id = document.getElementById('reader-library').value;
      var book = libraryItems().filter(function (row) { return row && row.id === id; })[0];
      if (!book || typeof book.rawText !== 'string') { return; } saveLibrary(); libraryId = book.id;
      state.title = book.title; state.rawText = book.rawText; state.format = book.format; state.currentPage = book.currentPage || 0; toggleDrawer(false); paginateBook();
    });
    window.InkOS.bindTap(document.getElementById('reader-delete-book'), function () {
      var id = document.getElementById('reader-library').value; var list = libraryItems(); var book = list.filter(function (row) { return row && row.id === id; })[0];
      if (!book || !window.InkWorkspace || !window.InkWorkspace.archive('library_state', book)) { return; }
      if (id === libraryId) { libraryId = ''; state.rawText = ''; state.title = EMPTY_BOOK_TITLE; state.currentPage = 0; saveReaderState(); }
      window.InkOS.saveJson('library_state', { items: list.filter(function (row) { return row.id !== id; }) }); libraryTools();
    });
    window.InkOS.bindTap(document.getElementById('reader-find'), function () { findPage(document.getElementById('reader-search').value, (state.currentPage + 1) % Math.max(1, pages.length)); });
    window.InkOS.bindTap(document.getElementById('reader-chapter'), function () { findPage(document.getElementById('reader-toc').value, 0); });
    window.InkOS.bindTap(document.getElementById('reader-annotate'), function () {
      var text = document.getElementById('reader-annotation').value; if (!text.replace(/\s/g, '') || !libraryId) { return; }
      var list = libraryItems(); list.forEach(function (book) { if (book.id === libraryId) { book.annotations = book.annotations instanceof Array ? book.annotations : []; book.annotations.push({ page: state.currentPage, text: text }); } });
      window.InkOS.saveJson('library_state', { items: list }); document.getElementById('reader-annotation').value = ''; showAnnotations();
    });
    function showAnnotations() {
      var box = document.getElementById('reader-annotations'); box.innerHTML = '';
      var book = libraryItems().filter(function (row) { return row && row.id === libraryId; })[0];
      (book && book.annotations instanceof Array ? book.annotations : []).forEach(function (note) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-block'; b.textContent = 'Page ' + (Number(note.page) + 1) + ' · ' + note.text; window.InkOS.bindTap(b, function () { state.currentPage = Math.max(0, Math.min(pages.length - 1, Number(note.page) || 0)); toggleDrawer(false); renderCurrentPage(); }); box.appendChild(b); });
    }
    window.InkOS.bindTap(document.getElementById('reader-btn-drawer'), function () {
      toggleDrawer(); showAnnotations();
    });
    window.InkOS.bindTap(document.getElementById('reader-btn-close-drawer'), function () {
      toggleDrawer(false);
    });
    window.InkOS.bindTap(document.getElementById('reader-tap-left'), goPrevPage);
    window.InkOS.bindTap(document.getElementById('reader-tap-right'), goNextPage);
    window.InkOS.bindTap(document.getElementById('reader-btn-prev'), goPrevPage);
    window.InkOS.bindTap(document.getElementById('reader-btn-next'), goNextPage);

    window.InkOS.bindTap(document.getElementById('reader-font-minus'), function () {
      state.fontSizePx = Math.max(16, state.fontSizePx - 2);
      saveReaderState();
      els.settingsSummary.innerHTML = 'Police ' + state.fontSizePx + 'px · Marge ' + state.marginPx + 'px';
    });
    window.InkOS.bindTap(document.getElementById('reader-font-plus'), function () {
      state.fontSizePx = Math.min(44, state.fontSizePx + 2);
      saveReaderState();
      els.settingsSummary.innerHTML = 'Police ' + state.fontSizePx + 'px · Marge ' + state.marginPx + 'px';
    });
    window.InkOS.bindTap(document.getElementById('reader-margin-minus'), function () {
      state.marginPx = Math.max(12, state.marginPx - 8);
      saveReaderState();
      els.settingsSummary.innerHTML = 'Police ' + state.fontSizePx + 'px · Marge ' + state.marginPx + 'px';
    });
    window.InkOS.bindTap(document.getElementById('reader-margin-plus'), function () {
      state.marginPx = Math.min(96, state.marginPx + 8);
      saveReaderState();
      els.settingsSummary.innerHTML = 'Police ' + state.fontSizePx + 'px · Marge ' + state.marginPx + 'px';
    });
    window.InkOS.bindTap(document.getElementById('reader-load-sample'), function () {
      loadNewBook(SAMPLE_BOOK_TITLE, SAMPLE_BOOK_CONTENT, SAMPLE_BOOK_FORMAT);
    });

    els.fileInput.addEventListener('change', function () {
      var files = els.fileInput.files;
      if (!files || files.length === 0) {
        return;
      }
      var file = files[0];
      if (typeof window.FileReader === 'undefined') {
        return;
      }
      var reader = new window.FileReader();
      reader.onload = function (evt) {
        var content = evt && evt.target ? evt.target.result : '';
        loadNewBook(file.name, content, detectFormatFromName(file.name));
      };
      reader.readAsText(file, 'UTF-8');
    }, false);

    window.InkOS.bindTap(document.getElementById('reader-btn-load-paste'), function () {
      var text = els.pasteArea.value;
      if (!text || !text.replace(/\s+/g, '')) {
        return;
      }
      var title = els.pasteTitle.value || 'Note importée';
      var fmt = els.pasteFormat.value || 'txt';
      loadNewBook(title, text, fmt);
    });
  }

  window.InkOS.registerApp({
    id: 'reader',
    title: 'Lecteur E-Book',
    shortTitle: 'Lire',
    icon: '¶',
    noScroll: true,
    init: initReader,
    onShow: function () {
      window.setTimeout(paginateBook, 20);
    },
    onSave: saveReaderState,
    onHide: function () { if (window.InkWorkspace) { window.InkWorkspace.focus(false); } },
    onResize: function () {
      if (!drawerOpen) {
        paginateBook();
      }
    }
  });
})(window, document);
