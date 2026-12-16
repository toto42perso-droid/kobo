/* ==========================================================================
   Application : Carnet de Croquis E-Ink (Canvas 2D Noir & Blanc) — ES5 STRICT
   Supporte touchstart / touchmove / touchend et souris, gomme, épaisseur de
   trait et sauvegarde automatique dans localStorage.
   ========================================================================== */

(function (window, document) {
  'use strict';

  var canvas = null;
  var ctx = null;
  var drawing = false;
  var lastX = 0;
  var lastY = 0;
  var strokeSize = 4;
  var eraser = false;
  var loadingSketch = false;

  function clearCanvasWhite() {
    if (!ctx || !canvas) { return; }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function saveSketch() {
    window.InkOS.saveJson('sketch_tools', { strokeSize: strokeSize, eraser: eraser });
    if (!canvas || loadingSketch) { return; }
    try {
      window.InkOS.setItem('sketch_png', canvas.toDataURL('image/png'));
    } catch (e) {}
  }

  function loadSketch() {
    if (!ctx || !canvas) { return; }
    clearCanvasWhite();
    var dataUrl = window.InkOS.getItem('sketch_png');
    if (dataUrl) {
      loadingSketch = true;
      var img = new window.Image();
      img.onload = function () {
        ctx.drawImage(img, 0, 0);
        loadingSketch = false;
      };
      img.onerror = function () { loadingSketch = false; };
      img.src = dataUrl;
    }
  }

  function getPoint(evt) {
    var rect = canvas.getBoundingClientRect();
    var clientX = evt.clientX;
    var clientY = evt.clientY;
    if (evt.touches && evt.touches.length > 0) {
      clientX = evt.touches[0].clientX;
      clientY = evt.touches[0].clientY;
    } else if (evt.changedTouches && evt.changedTouches.length > 0) {
      clientX = evt.changedTouches[0].clientX;
      clientY = evt.changedTouches[0].clientY;
    }
    var scaleX = canvas.width / (rect.width || canvas.width);
    var scaleY = canvas.height / (rect.height || canvas.height);
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  }

  function startDraw(evt) {
    evt.preventDefault();
    drawing = true;
    var pt = getPoint(evt);
    lastX = pt.x;
    lastY = pt.y;
    ctx.beginPath();
    ctx.fillStyle = eraser ? '#FFFFFF' : '#000000';
    ctx.arc(lastX, lastY, strokeSize / 2, 0, Math.PI * 2, false);
    ctx.fill();
  }

  function moveDraw(evt) {
    if (!drawing) { return; }
    evt.preventDefault();
    var pt = getPoint(evt);
    ctx.beginPath();
    ctx.strokeStyle = eraser ? '#FFFFFF' : '#000000';
    ctx.lineWidth = strokeSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastX = pt.x;
    lastY = pt.y;
  }

  function endDraw(evt) {
    if (!drawing) { return; }
    if (evt) { evt.preventDefault(); }
    drawing = false;
    saveSketch();
  }

  function initSketch(container) {
    var tools = window.InkOS.loadJson('sketch_tools', null);
    if (tools) { strokeSize = Number(tools.strokeSize) || 4; eraser = !!tools.eraser; }
    container.innerHTML =
      '<div>' +
        '<div class="toolbar">' +
          '<button type="button" class="btn btn-active" id="sk-pen-thin">Plume fine (3px)</button>' +
          '<button type="button" class="btn" id="sk-pen-bold">Feutre épais (9px)</button>' +
          '<button type="button" class="btn" id="sk-eraser">Gomme</button>' +
          '<button type="button" class="btn btn-subtle" id="sk-clear">Page blanche</button>' +
        '</div>' +
        '<div class="sketch-canvas-wrap">' +
          '<canvas id="sketch-canvas" width="960" height="980" style="width:100%;max-width:960px;height:auto;"></canvas>' +
        '</div>' +
      '</div>';

    canvas = document.getElementById('sketch-canvas');
    ctx = canvas.getContext('2d');

    var btnThin = document.getElementById('sk-pen-thin');
    var btnBold = document.getElementById('sk-pen-bold');
    var btnEraser = document.getElementById('sk-eraser');

    function updateToolButtons() {
      window.InkOS.saveJson('sketch_tools', { strokeSize: strokeSize, eraser: eraser });
      btnThin.className = (!eraser && strokeSize <= 4) ? 'btn btn-active' : 'btn';
      btnBold.className = (!eraser && strokeSize > 4) ? 'btn btn-active' : 'btn';
      btnEraser.className = eraser ? 'btn btn-active' : 'btn';
    }

    window.InkOS.bindTap(btnThin, function () {
      eraser = false;
      strokeSize = 3;
      updateToolButtons();
    });
    window.InkOS.bindTap(btnBold, function () {
      eraser = false;
      strokeSize = 9;
      updateToolButtons();
    });
    window.InkOS.bindTap(btnEraser, function () {
      eraser = true;
      strokeSize = 24;
      updateToolButtons();
    });
    window.InkOS.bindTap(document.getElementById('sk-clear'), function () {
      clearCanvasWhite();
      saveSketch();
    });

    canvas.addEventListener('touchstart', startDraw, false);
    canvas.addEventListener('touchmove', moveDraw, false);
    canvas.addEventListener('touchend', endDraw, false);
    canvas.addEventListener('mousedown', startDraw, false);
    canvas.addEventListener('mousemove', moveDraw, false);
    window.addEventListener('mouseup', endDraw, false);

    updateToolButtons();
    loadSketch();
  }

  window.InkOS.registerApp({
    id: 'sketch',
    title: 'Carnet de Croquis E-Ink',
    shortTitle: 'Croquis',
    icon: '✒',
    inDock: false,
    init: initSketch,
    onSave: saveSketch
  });
})(window, document);
