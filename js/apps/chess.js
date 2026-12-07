/* ==========================================================================
   Application 3 : Jeu d'Échecs E-Ink — ES5 STRICT
   Échiquier 8x8 portrait, pièces Unicode nettes, sélection par double-tap,
   validation complète des règles (roque, prise en passant, promotion, échec,
   échec et mat, pat), IA Minimax Alpha-Beta profondeur 2 ou 3 + Mode 2 Joueurs.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var UNICODE_PIECES = {
    wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
    bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟'
  };

  var PIECE_VALUES = {
    P: 100,
    N: 320,
    B: 330,
    R: 500,
    Q: 900,
    K: 20000
  };

  var PAWN_PST = [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
     5,  5, 10, 25, 25, 10,  5,  5,
     0,  0,  0, 20, 20,  0,  0,  0,
     5, -5,-10,  0,  0,-10, -5,  5,
     5, 10, 10,-20,-20, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0
  ];

  var KNIGHT_PST = [
    -50,-40,-30,-30,-30,-30,-40,-50,
    -40,-20,  0,  0,  0,  0,-20,-40,
    -30,  0, 10, 15, 15, 10,  0,-30,
    -30,  5, 15, 20, 20, 15,  5,-30,
    -30,  0, 15, 20, 20, 15,  0,-30,
    -30,  5, 10, 15, 15, 10,  5,-30,
    -40,-20,  0,  5,  5,  0,-20,-40,
    -50,-40,-30,-30,-30,-30,-40,-50
  ];

  var FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  var game = null;
  var selectedSq = -1;
  var legalMovesForSelected = [];
  var pendingPromotionMoves = null;
  var aiThinking = false;
  var els = {};

  function createInitialGame(mode, aiDepth) {
    return {
      board: [
        'bR', 'bN', 'bB', 'bQ', 'bK', 'bB', 'bN', 'bR',
        'bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP',
        null, null, null, null, null, null, null, null,
        null, null, null, null, null, null, null, null,
        null, null, null, null, null, null, null, null,
        null, null, null, null, null, null, null, null,
        'wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP',
        'wR', 'wN', 'wB', 'wQ', 'wK', 'wB', 'wN', 'wR'
      ],
      turn: 'w',
      castling: { wK: true, wQ: true, bK: true, bQ: true },
      epSquare: -1,
      mode: mode || 'ai',
      aiDepth: aiDepth || 2,
      moveHistory: [],
      gameOver: false,
      statusText: 'Trait aux Blancs.'
    };
  }

  function cloneState(st) {
    return {
      board: st.board.slice(0),
      turn: st.turn,
      castling: {
        wK: st.castling.wK,
        wQ: st.castling.wQ,
        bK: st.castling.bK,
        bQ: st.castling.bQ
      },
      epSquare: st.epSquare
    };
  }

  function sqRow(sq) { return (sq / 8) | 0; }
  function sqCol(sq) { return sq % 8; }
  function rcToSq(r, c) { return r * 8 + c; }
  function inBounds(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
  function oppColor(c) { return c === 'w' ? 'b' : 'w'; }

  function findKing(board, color) {
    var target = color + 'K';
    var i;
    for (i = 0; i < 64; i++) {
      if (board[i] === target) {
        return i;
      }
    }
    return -1;
  }

  function isSquareAttacked(board, sq, byColor) {
    var r = sqRow(sq);
    var c = sqCol(sq);
    var i;
    var nr;
    var nc;
    var p;

    /* Attaque de pion */
    var pawnRow = (byColor === 'w') ? (r + 1) : (r - 1);
    if (pawnRow >= 0 && pawnRow < 8) {
      if (c - 1 >= 0 && board[rcToSq(pawnRow, c - 1)] === byColor + 'P') {
        return true;
      }
      if (c + 1 < 8 && board[rcToSq(pawnRow, c + 1)] === byColor + 'P') {
        return true;
      }
    }

    /* Attaque de cavalier */
    var kOffsets = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    for (i = 0; i < 8; i++) {
      nr = r + kOffsets[i][0];
      nc = c + kOffsets[i][1];
      if (inBounds(nr, nc) && board[rcToSq(nr, nc)] === byColor + 'N') {
        return true;
      }
    }

    /* Attaque du roi adverse */
    var kingOffsets = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    for (i = 0; i < 8; i++) {
      nr = r + kingOffsets[i][0];
      nc = c + kingOffsets[i][1];
      if (inBounds(nr, nc) && board[rcToSq(nr, nc)] === byColor + 'K') {
        return true;
      }
    }

    /* Tour / Dame (lignes et colonnes) */
    var orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (i = 0; i < 4; i++) {
      nr = r + orthoDirs[i][0];
      nc = c + orthoDirs[i][1];
      while (inBounds(nr, nc)) {
        p = board[rcToSq(nr, nc)];
        if (p) {
          if (p === byColor + 'R' || p === byColor + 'Q') {
            return true;
          }
          break;
        }
        nr += orthoDirs[i][0];
        nc += orthoDirs[i][1];
      }
    }

    /* Fou / Dame (diagonales) */
    var diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    for (i = 0; i < 4; i++) {
      nr = r + diagDirs[i][0];
      nc = c + diagDirs[i][1];
      while (inBounds(nr, nc)) {
        p = board[rcToSq(nr, nc)];
        if (p) {
          if (p === byColor + 'B' || p === byColor + 'Q') {
            return true;
          }
          break;
        }
        nr += diagDirs[i][0];
        nc += diagDirs[i][1];
      }
    }

    return false;
  }

  function isInCheck(board, color) {
    var kSq = findKing(board, color);
    if (kSq < 0) {
      return true;
    }
    return isSquareAttacked(board, kSq, oppColor(color));
  }

  function applyMoveToState(st, move) {
    var next = cloneState(st);
    var b = next.board;
    var movingPiece = b[move.from];
    var color = movingPiece.charAt(0);
    var pType = movingPiece.charAt(1);
    var captured = b[move.to];

    b[move.from] = null;

    if (move.ep) {
      var capRow = (color === 'w') ? (sqRow(move.to) + 1) : (sqRow(move.to) - 1);
      b[rcToSq(capRow, sqCol(move.to))] = null;
    }

    if (move.promo) {
      b[move.to] = color + move.promo;
    } else {
      b[move.to] = movingPiece;
    }

    if (move.castle === 'K') {
      if (color === 'w') {
        b[61] = 'wR';
        b[63] = null;
      } else {
        b[5] = 'bR';
        b[7] = null;
      }
    } else if (move.castle === 'Q') {
      if (color === 'w') {
        b[59] = 'wR';
        b[56] = null;
      } else {
        b[3] = 'bR';
        b[0] = null;
      }
    }

    /* Mise à jour droits au roque */
    if (movingPiece === 'wK') {
      next.castling.wK = false;
      next.castling.wQ = false;
    } else if (movingPiece === 'bK') {
      next.castling.bK = false;
      next.castling.bQ = false;
    }
    if (move.from === 63 || move.to === 63) { next.castling.wK = false; }
    if (move.from === 56 || move.to === 56) { next.castling.wQ = false; }
    if (move.from === 7 || move.to === 7) { next.castling.bK = false; }
    if (move.from === 0 || move.to === 0) { next.castling.bQ = false; }
    if (captured === 'wR' && move.to === 63) { next.castling.wK = false; }
    if (captured === 'wR' && move.to === 56) { next.castling.wQ = false; }
    if (captured === 'bR' && move.to === 7) { next.castling.bK = false; }
    if (captured === 'bR' && move.to === 0) { next.castling.bQ = false; }

    /* Case de prise en passant */
    next.epSquare = -1;
    if (pType === 'P' && Math.abs(sqRow(move.to) - sqRow(move.from)) === 2) {
      next.epSquare = rcToSq((sqRow(move.from) + sqRow(move.to)) / 2, sqCol(move.from));
    }

    next.turn = oppColor(color);
    return next;
  }

  function generatePseudoMoves(st) {
    var moves = [];
    var b = st.board;
    var color = st.turn;
    var enemy = oppColor(color);
    var sq;
    var p;
    var r;
    var c;
    var i;
    var d;
    var nr;
    var nc;
    var targetSq;
    var targetPiece;

    for (sq = 0; sq < 64; sq++) {
      p = b[sq];
      if (!p || p.charAt(0) !== color) {
        continue;
      }
      r = sqRow(sq);
      c = sqCol(sq);
      var type = p.charAt(1);

      if (type === 'P') {
        var dir = (color === 'w') ? -1 : 1;
        var startRow = (color === 'w') ? 6 : 1;
        var promoRow = (color === 'w') ? 0 : 7;
        nr = r + dir;

        if (inBounds(nr, c) && !b[rcToSq(nr, c)]) {
          targetSq = rcToSq(nr, c);
          if (nr === promoRow) {
            moves.push({ from: sq, to: targetSq, promo: 'Q' });
            moves.push({ from: sq, to: targetSq, promo: 'R' });
            moves.push({ from: sq, to: targetSq, promo: 'B' });
            moves.push({ from: sq, to: targetSq, promo: 'N' });
          } else {
            moves.push({ from: sq, to: targetSq });
            if (r === startRow && !b[rcToSq(r + dir * 2, c)]) {
              moves.push({ from: sq, to: rcToSq(r + dir * 2, c) });
            }
          }
        }

        var dcList = [-1, 1];
        for (i = 0; i < 2; i++) {
          nc = c + dcList[i];
          if (inBounds(nr, nc)) {
            targetSq = rcToSq(nr, nc);
            targetPiece = b[targetSq];
            if (targetPiece && targetPiece.charAt(0) === enemy) {
              if (nr === promoRow) {
                moves.push({ from: sq, to: targetSq, promo: 'Q' });
                moves.push({ from: sq, to: targetSq, promo: 'R' });
                moves.push({ from: sq, to: targetSq, promo: 'B' });
                moves.push({ from: sq, to: targetSq, promo: 'N' });
              } else {
                moves.push({ from: sq, to: targetSq });
              }
            } else if (targetSq === st.epSquare) {
              moves.push({ from: sq, to: targetSq, ep: true });
            }
          }
        }
      } else if (type === 'N') {
        var jumps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
        for (i = 0; i < 8; i++) {
          nr = r + jumps[i][0];
          nc = c + jumps[i][1];
          if (inBounds(nr, nc)) {
            targetSq = rcToSq(nr, nc);
            targetPiece = b[targetSq];
            if (!targetPiece || targetPiece.charAt(0) === enemy) {
              moves.push({ from: sq, to: targetSq });
            }
          }
        }
      } else if (type === 'B' || type === 'R' || type === 'Q') {
        var dirs = [];
        if (type === 'B' || type === 'Q') {
          dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
        }
        if (type === 'R' || type === 'Q') {
          dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
        }
        for (d = 0; d < dirs.length; d++) {
          nr = r + dirs[d][0];
          nc = c + dirs[d][1];
          while (inBounds(nr, nc)) {
            targetSq = rcToSq(nr, nc);
            targetPiece = b[targetSq];
            if (!targetPiece) {
              moves.push({ from: sq, to: targetSq });
            } else {
              if (targetPiece.charAt(0) === enemy) {
                moves.push({ from: sq, to: targetSq });
              }
              break;
            }
            nr += dirs[d][0];
            nc += dirs[d][1];
          }
        }
      } else if (type === 'K') {
        var kSteps = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
        for (i = 0; i < 8; i++) {
          nr = r + kSteps[i][0];
          nc = c + kSteps[i][1];
          if (inBounds(nr, nc)) {
            targetSq = rcToSq(nr, nc);
            targetPiece = b[targetSq];
            if (!targetPiece || targetPiece.charAt(0) === enemy) {
              moves.push({ from: sq, to: targetSq });
            }
          }
        }

        /* Roque Roi et Dame */
        if (color === 'w' && sq === 60 && !isSquareAttacked(b, 60, 'b')) {
          if (st.castling.wK && !b[61] && !b[62] && b[63] === 'wR' &&
              !isSquareAttacked(b, 61, 'b') && !isSquareAttacked(b, 62, 'b')) {
            moves.push({ from: 60, to: 62, castle: 'K' });
          }
          if (st.castling.wQ && !b[59] && !b[58] && !b[57] && b[56] === 'wR' &&
              !isSquareAttacked(b, 59, 'b') && !isSquareAttacked(b, 58, 'b')) {
            moves.push({ from: 60, to: 58, castle: 'Q' });
          }
        } else if (color === 'b' && sq === 4 && !isSquareAttacked(b, 4, 'w')) {
          if (st.castling.bK && !b[5] && !b[6] && b[7] === 'bR' &&
              !isSquareAttacked(b, 5, 'w') && !isSquareAttacked(b, 6, 'w')) {
            moves.push({ from: 4, to: 6, castle: 'K' });
          }
          if (st.castling.bQ && !b[3] && !b[2] && !b[1] && b[0] === 'bR' &&
              !isSquareAttacked(b, 3, 'w') && !isSquareAttacked(b, 2, 'w')) {
            moves.push({ from: 4, to: 2, castle: 'Q' });
          }
        }
      }
    }
    return moves;
  }

  function generateLegalMoves(st) {
    var pseudo = generatePseudoMoves(st);
    var legal = [];
    var i;
    var next;
    for (i = 0; i < pseudo.length; i++) {
      next = applyMoveToState(st, pseudo[i]);
      if (!isInCheck(next.board, st.turn)) {
        legal.push(pseudo[i]);
      }
    }
    return legal;
  }

  function evaluateBoard(st) {
    var score = 0;
    var b = st.board;
    var sq;
    var p;
    var val;
    var pstIdx;
    for (sq = 0; sq < 64; sq++) {
      p = b[sq];
      if (!p) {
        continue;
      }
      var col = p.charAt(0);
      var type = p.charAt(1);
      val = PIECE_VALUES[type] || 0;
      pstIdx = (col === 'w') ? sq : ((7 - sqRow(sq)) * 8 + sqCol(sq));
      if (type === 'P') {
        val += PAWN_PST[pstIdx];
      } else if (type === 'N') {
        val += KNIGHT_PST[pstIdx];
      } else if (type === 'B' || type === 'R' || type === 'Q') {
        /* Léger bonus de contrôle central */
        var cr = sqRow(sq);
        var cc = sqCol(sq);
        if (cr >= 2 && cr <= 5 && cc >= 2 && cc <= 5) {
          val += 12;
        }
      }
      score += (col === 'w') ? val : -val;
    }
    return score;
  }

  function orderMoves(st, moves) {
    var scored = [];
    var i;
    var m;
    var s;
    for (i = 0; i < moves.length; i++) {
      m = moves[i];
      s = 0;
      if (st.board[m.to]) {
        s += 10 * (PIECE_VALUES[st.board[m.to].charAt(1)] || 100);
      }
      if (m.promo) {
        s += 800;
      }
      scored.push({ move: m, score: s });
    }
    scored.sort(function (a, b) { return b.score - a.score; });
    var out = [];
    for (i = 0; i < scored.length; i++) {
      out.push(scored[i].move);
    }
    return out;
  }

  function minimax(st, depth, alpha, beta, maximizingWhite) {
    if (depth === 0) {
      return evaluateBoard(st);
    }
    var legal = generateLegalMoves(st);
    if (legal.length === 0) {
      if (isInCheck(st.board, st.turn)) {
        return maximizingWhite ? (-19000 - depth * 50) : (19000 + depth * 50);
      }
      return 0;
    }

    legal = orderMoves(st, legal);
    var i;
    var val;
    if (maximizingWhite) {
      var maxEval = -999999;
      for (i = 0; i < legal.length; i++) {
        val = minimax(applyMoveToState(st, legal[i]), depth - 1, alpha, beta, false);
        if (val > maxEval) { maxEval = val; }
        if (val > alpha) { alpha = val; }
        if (beta <= alpha) { break; }
      }
      return maxEval;
    } else {
      var minEval = 999999;
      for (i = 0; i < legal.length; i++) {
        val = minimax(applyMoveToState(st, legal[i]), depth - 1, alpha, beta, true);
        if (val < minEval) { minEval = val; }
        if (val < beta) { beta = val; }
        if (beta <= alpha) { break; }
      }
      return minEval;
    }
  }

  function chooseBestAiMove(st, depth) {
    var legal = generateLegalMoves(st);
    if (legal.length === 0) {
      return null;
    }
    legal = orderMoves(st, legal);
    var bestMove = legal[0];
    var bestVal = 999999;
    var alpha = -999999;
    var beta = 999999;
    var i;
    var val;
    for (i = 0; i < legal.length; i++) {
      val = minimax(applyMoveToState(st, legal[i]), depth - 1, alpha, beta, true);
      if (val < bestVal) {
        bestVal = val;
        bestMove = legal[i];
      }
      if (val < beta) {
        beta = val;
      }
    }
    return bestMove;
  }

  function sqName(sq) {
    return FILES[sqCol(sq)] + (8 - sqRow(sq));
  }

  function formatMoveNotation(boardBefore, move) {
    if (move.castle === 'K') { return 'O-O'; }
    if (move.castle === 'Q') { return 'O-O-O'; }
    var piece = boardBefore[move.from] || '';
    var sym = UNICODE_PIECES[piece] || '';
    var cap = (boardBefore[move.to] || move.ep) ? 'x' : '-';
    var pr = move.promo ? ('=' + move.promo) : '';
    return sym + sqName(move.from) + cap + sqName(move.to) + pr;
  }

  function saveChessState() {
    window.KoboOS.saveJson('chess_state', game);
  }

  function loadChessState() {
    var saved = window.KoboOS.loadJson('chess_state', null);
    if (saved && saved.board && saved.board.length === 64) {
      game = saved;
    } else {
      game = createInitialGame('ai', 2);
    }
  }

  function updateGameStatus() {
    var legal = generateLegalMoves(game);
    var inChk = isInCheck(game.board, game.turn);
    var sideName = (game.turn === 'w') ? 'Blancs' : 'Noirs';
    var winnerName = (game.turn === 'w') ? 'Noirs' : 'Blancs';

    if (legal.length === 0) {
      game.gameOver = true;
      if (inChk) {
        game.statusText = 'ÉCHEC ET MAT ! Victoire des ' + winnerName + '.';
      } else {
        game.statusText = 'PAT — Partie nulle.';
      }
    } else {
      game.gameOver = false;
      game.statusText = 'Trait aux ' + sideName + (inChk ? ' — ÉCHEC AU ROI !' : '.');
    }
  }

  function executeMove(move) {
    var notation = formatMoveNotation(game.board, move);
    var next = applyMoveToState(game, move);
    game.board = next.board;
    game.turn = next.turn;
    game.castling = next.castling;
    game.epSquare = next.epSquare;
    game.moveHistory.push(notation);
    selectedSq = -1;
    legalMovesForSelected = [];
    pendingPromotionMoves = null;
    if (els.promoBox) {
      els.promoBox.style.display = 'none';
    }
    updateGameStatus();
    saveChessState();
    renderBoard();

    if (!game.gameOver && game.mode === 'ai' && game.turn === 'b') {
      aiThinking = true;
      els.status.innerHTML = 'IA E-Ink réfléchit (Minimax prof. ' + game.aiDepth + ')...';
      window.setTimeout(function () {
        var aiMove = chooseBestAiMove(game, game.aiDepth);
        aiThinking = false;
        if (aiMove) {
          executeMove(aiMove);
        }
      }, 60);
    }
  }

  function onSquareTap(sq) {
    if (aiThinking || game.gameOver || pendingPromotionMoves) {
      return;
    }
    if (game.mode === 'ai' && game.turn === 'b') {
      return;
    }

    var i;
    var matchingMoves = [];
    if (selectedSq >= 0) {
      for (i = 0; i < legalMovesForSelected.length; i++) {
        if (legalMovesForSelected[i].to === sq) {
          matchingMoves.push(legalMovesForSelected[i]);
        }
      }
    }

    if (matchingMoves.length === 1) {
      executeMove(matchingMoves[0]);
      return;
    }

    if (matchingMoves.length > 1) {
      /* Choix de promotion */
      pendingPromotionMoves = matchingMoves;
      els.promoBox.style.display = 'block';
      return;
    }

    var tappedPiece = game.board[sq];
    if (tappedPiece && tappedPiece.charAt(0) === game.turn) {
      if (selectedSq === sq) {
        selectedSq = -1;
        legalMovesForSelected = [];
      } else {
        selectedSq = sq;
        var allLegal = generateLegalMoves(game);
        legalMovesForSelected = [];
        for (i = 0; i < allLegal.length; i++) {
          if (allLegal[i].from === sq) {
            legalMovesForSelected.push(allLegal[i]);
          }
        }
      }
      renderBoard();
    } else {
      selectedSq = -1;
      legalMovesForSelected = [];
      renderBoard();
    }
  }

  function isTargetSquare(sq) {
    var i;
    for (i = 0; i < legalMovesForSelected.length; i++) {
      if (legalMovesForSelected[i].to === sq) {
        return true;
      }
    }
    return false;
  }

  function renderBoard() {
    if (!els.board) {
      return;
    }
    var r;
    var c;
    var sq;
    var cell;
    var piece;
    var cls;
    for (r = 0; r < 8; r++) {
      for (c = 0; c < 8; c++) {
        sq = rcToSq(r, c);
        cell = els.cells[sq];
        piece = game.board[sq];
        cls = ((r + c) % 2 === 0) ? 'chess-cell chess-light' : 'chess-cell chess-dark';
        if (sq === selectedSq) {
          cls += ' chess-selected';
        } else if (isTargetSquare(sq)) {
          cls += ' chess-target';
        }
        cell.className = cls;

        var coordHtml = '';
        if (c === 0) {
          coordHtml = '<span class="chess-coord">' + (8 - r) + '</span>';
        } else if (r === 7) {
          coordHtml = '<span class="chess-coord">' + FILES[c] + '</span>';
        }
        cell.innerHTML = (piece ? UNICODE_PIECES[piece] : '') + coordHtml;
      }
    }

    els.status.innerHTML = window.KoboOS.escapeHtml(game.statusText);
    var modeDesc = (game.mode === 'ai')
      ? ('Contre IA (Minimax prof. ' + game.aiDepth + ')')
      : '2 Joueurs sur cet écran';
    els.modeInfo.innerHTML = modeDesc + ' · Coups joués : ' + game.moveHistory.length;

    var tail = game.moveHistory.slice(Math.max(0, game.moveHistory.length - 14)).join('  ');
    els.history.innerHTML = tail ? window.KoboOS.escapeHtml(tail) : '(Aucun coup joué)';
  }

  function initChess(container) {
    loadChessState();

    var html =
      '<div class="chess-wrapper">' +
        '<div class="toolbar" style="-webkit-justify-content:center;justify-content:center;">' +
          '<button type="button" class="btn" id="chess-btn-new-ai2">IA Rapide (Niv 2)</button>' +
          '<button type="button" class="btn" id="chess-btn-new-ai3">IA Forte (Niv 3)</button>' +
          '<button type="button" class="btn" id="chess-btn-new-2p">Mode 2 Joueurs</button>' +
        '</div>' +
        '<div class="status-strip" id="chess-status"></div>' +
        '<div id="chess-promo-box" class="panel" style="display:none;">' +
          '<strong>Promotion du pion — Choisissez une pièce :</strong><br>' +
          '<button type="button" class="btn" data-promo="Q">♕ Dame</button>' +
          '<button type="button" class="btn" data-promo="R">♖ Tour</button>' +
          '<button type="button" class="btn" data-promo="B">♗ Fou</button>' +
          '<button type="button" class="btn" data-promo="N">♘ Cavalier</button>' +
        '</div>' +
        '<div class="chess-board" id="chess-board"></div>' +
        '<div id="chess-mode-info" class="muted" style="font-weight:bold;margin-bottom:6px;"></div>' +
        '<div class="panel" style="text-align:left;padding:10px;">' +
          '<strong>Derniers coups :</strong> <span id="chess-history" style="font-family:monospace;"></span>' +
        '</div>' +
      '</div>';

    container.innerHTML = html;

    els.board = document.getElementById('chess-board');
    els.status = document.getElementById('chess-status');
    els.modeInfo = document.getElementById('chess-mode-info');
    els.history = document.getElementById('chess-history');
    els.promoBox = document.getElementById('chess-promo-box');
    els.cells = [];

    var r;
    var c;
    for (r = 0; r < 8; r++) {
      var rowEl = document.createElement('div');
      rowEl.className = 'chess-row';
      for (c = 0; c < 8; c++) {
        (function (sqIndex) {
          var cellEl = document.createElement('div');
          cellEl.className = 'chess-cell';
          window.KoboOS.bindTap(cellEl, function () {
            onSquareTap(sqIndex);
          });
          rowEl.appendChild(cellEl);
          els.cells.push(cellEl);
        })(rcToSq(r, c));
      }
      els.board.appendChild(rowEl);
    }

    var promoBtns = els.promoBox.getElementsByTagName('button');
    var i;
    for (i = 0; i < promoBtns.length; i++) {
      (function (btn) {
        window.KoboOS.bindTap(btn, function () {
          var wanted = btn.getAttribute('data-promo');
          if (!pendingPromotionMoves) {
            return;
          }
          var j;
          for (j = 0; j < pendingPromotionMoves.length; j++) {
            if (pendingPromotionMoves[j].promo === wanted) {
              executeMove(pendingPromotionMoves[j]);
              return;
            }
          }
        });
      })(promoBtns[i]);
    }

    window.KoboOS.bindTap(document.getElementById('chess-btn-new-ai2'), function () {
      game = createInitialGame('ai', 2);
      selectedSq = -1;
      legalMovesForSelected = [];
      saveChessState();
      renderBoard();
    });

    window.KoboOS.bindTap(document.getElementById('chess-btn-new-ai3'), function () {
      game = createInitialGame('ai', 3);
      selectedSq = -1;
      legalMovesForSelected = [];
      saveChessState();
      renderBoard();
    });

    window.KoboOS.bindTap(document.getElementById('chess-btn-new-2p'), function () {
      game = createInitialGame('2p', 2);
      selectedSq = -1;
      legalMovesForSelected = [];
      saveChessState();
      renderBoard();
    });

    updateGameStatus();
    renderBoard();
  }

  window.KoboOS.registerApp({
    id: 'chess',
    title: 'Échecs E-Ink',
    shortTitle: 'Échecs',
    icon: '♞',
    init: initChess
  });
})(window, document);
