'use strict';

/* Interactions : pointeur (sélection, dessin, déplacement, redimensionnement,
   panoramique, zoom), clavier, édition de texte. */

FC.initInteractions = function () {
  const canvas = FC.canvas;
  const wrap = document.getElementById('canvas-wrap');

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('dblclick', onDblClick);
  canvas.addEventListener('contextmenu', onContextMenu);
  wrap.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { FC.spaceHeld = false; updateCursorClass(); });

  FC.setTool('move');
};

FC.setTool = function (tool) {
  FC.state.tool = tool;
  document.querySelectorAll('.tool-btn').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
  });
  updateCursorClass();
};

function updateCursorClass() {
  const wrap = document.getElementById('canvas-wrap');
  wrap.className = 'canvas-wrap tool-' + FC.state.tool;
  if (FC.spaceHeld || (FC.drag && FC.drag.mode === 'pan')) wrap.classList.add('panning');
}

function mousePos(e) {
  const r = FC.canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function handleAt(s) {
  const PAD = 3;
  for (const h of FC.handleRects) {
    if (s.x >= h.x - PAD && s.x <= h.x + h.w + PAD && s.y >= h.y - PAD && s.y <= h.y + h.h + PAD) return h.name;
  }
  return null;
}

function labelAt(s) {
  for (const l of FC.labelRects) {
    if (s.x >= l.x && s.x <= l.x + l.w && s.y >= l.y && s.y <= l.y + l.h) return l.id;
  }
  return null;
}

const HANDLE_CURSORS = {
  nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize',
  n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize',
};

/* ── Pointeur ── */

function onPointerDown(e) {
  if (e.button === 2) return;
  FC.closeMenu && FC.closeMenu();
  if (FC.state.editingId) FC.finishTextEdit();
  canvasFocus();
  FC.canvas.setPointerCapture(e.pointerId);

  const s = mousePos(e);
  const w = FC.screenToWorld(s.x, s.y);
  const tool = FC.state.tool;

  if (e.button === 1 || FC.spaceHeld || tool === 'hand') {
    FC.drag = { mode: 'pan', startScreen: s, vStart: { ...FC.state.viewport } };
    updateCursorClass();
    return;
  }

  if (tool === 'text') {
    const node = FC.createNode('text', { x: w.x, y: w.y, fill: smartTextColor(w) });
    FC.page().children.push(node);
    FC.reparent(node);
    FC.autosizeText(node);
    FC.setSelection([node.id]);
    FC.setTool('move');
    FC.editText(node, true);
    return;
  }

  if (tool === 'frame' || tool === 'rect' || tool === 'ellipse' || tool === 'line') {
    FC.drag = { mode: 'draw', type: tool, start: w, node: null };
    return;
  }

  /* Outil de déplacement */
  const handle = FC.state.selection.length ? handleAt(s) : null;
  if (handle) {
    const bbox = FC.selectionBBox();
    FC.drag = {
      mode: 'resize', handle, start: bbox, startWorld: w,
      items: FC.selectedNodes().map((n) => ({ n, x: n.x, y: n.y, w: n.w, h: n.h })),
    };
    return;
  }

  const labelId = labelAt(s);
  const hit = labelId ? FC.node(labelId) : FC.hitTest(w.x, w.y);

  if (hit) {
    if (e.shiftKey) {
      const sel = FC.state.selection;
      FC.setSelection(sel.includes(hit.id) ? sel.filter((id) => id !== hit.id) : [...sel, hit.id]);
    } else if (!FC.state.selection.includes(hit.id)) {
      FC.setSelection([hit.id]);
    }
    if (!FC.state.selection.includes(hit.id)) return;

    if (e.altKey) FC.duplicateSelection(0);

    FC.drag = {
      mode: 'move', start: w, moved: false,
      startBBox: FC.selectionBBox(),
      items: FC.selectedNodes().map((n) => ({ n, x: n.x, y: n.y })),
    };
  } else {
    FC.drag = { mode: 'marquee', start: w, rect: null, base: e.shiftKey ? [...FC.state.selection] : [] };
    if (!e.shiftKey) FC.setSelection([]);
  }
}

function onPointerMove(e) {
  const s = mousePos(e);
  const w = FC.screenToWorld(s.x, s.y);
  const d = FC.drag;

  if (!d) {
    /* Survol + curseur */
    if (FC.state.tool === 'move') {
      const handle = FC.state.selection.length ? handleAt(s) : null;
      FC.canvas.style.cursor = handle ? HANDLE_CURSORS[handle] : '';
      const hit = labelAt(s) || (FC.hitTest(w.x, w.y) || {}).id || null;
      if (hit !== FC.state.hoverId) {
        FC.state.hoverId = hit;
        FC.requestRender();
      }
    }
    return;
  }

  switch (d.mode) {
    case 'pan': {
      const v = FC.state.viewport;
      v.x = d.vStart.x - (s.x - d.startScreen.x) / v.zoom;
      v.y = d.vStart.y - (s.y - d.startScreen.y) / v.zoom;
      FC.requestRender();
      FC.saveSoon();
      break;
    }
    case 'draw': {
      const dist = Math.hypot(w.x - d.start.x, w.y - d.start.y);
      if (!d.node && dist < 3 / FC.state.viewport.zoom) return;
      if (!d.node) {
        d.node = FC.createNode(d.type, { x: d.start.x, y: d.start.y, w: 0, h: 0 });
        if (d.type === 'line') d.node.stroke = smartLineColor(d.start);
        FC.page().children.push(d.node);
        FC.setSelection([d.node.id]);
      }
      let dx = w.x - d.start.x, dy = w.y - d.start.y;
      if (d.type === 'line') {
        if (e.shiftKey) {
          const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
          const len = Math.hypot(dx, dy);
          dx = Math.cos(ang) * len;
          dy = Math.sin(ang) * len;
        }
        d.node.x = d.start.x; d.node.y = d.start.y;
        d.node.w = dx; d.node.h = dy;
      } else {
        if (e.shiftKey) {
          const m = Math.max(Math.abs(dx), Math.abs(dy));
          dx = Math.sign(dx || 1) * m;
          dy = Math.sign(dy || 1) * m;
        }
        if (e.altKey) {
          d.node.x = d.start.x - Math.abs(dx); d.node.y = d.start.y - Math.abs(dy);
          d.node.w = Math.abs(dx) * 2; d.node.h = Math.abs(dy) * 2;
        } else {
          d.node.x = Math.min(d.start.x, d.start.x + dx);
          d.node.y = Math.min(d.start.y, d.start.y + dy);
          d.node.w = Math.abs(dx); d.node.h = Math.abs(dy);
        }
      }
      FC.requestRender();
      FC.refreshProps && FC.refreshProps();
      break;
    }
    case 'move': {
      let dx = w.x - d.start.x, dy = w.y - d.start.y;
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const snapped = applySnap(dx, dy, d.startBBox);
      dx = snapped.dx; dy = snapped.dy;
      for (const it of d.items) { it.n.x = it.x + dx; it.n.y = it.y + dy; }
      d.moved = true;
      FC.requestRender();
      FC.refreshProps && FC.refreshProps();
      break;
    }
    case 'resize': {
      resizeTo(d, w, e.shiftKey, e.altKey);
      FC.requestRender();
      FC.refreshProps && FC.refreshProps();
      break;
    }
    case 'marquee': {
      d.rect = {
        x: Math.min(d.start.x, w.x), y: Math.min(d.start.y, w.y),
        w: Math.abs(w.x - d.start.x), h: Math.abs(w.y - d.start.y),
      };
      marqueeSelect(d.rect, d.base);
      FC.requestRender();
      break;
    }
  }
}

function onPointerUp(e) {
  const d = FC.drag;
  if (!d) return;
  FC.drag = null;
  FC.snapGuides = [];
  updateCursorClass();

  if (d.mode === 'draw') {
    const s = mousePos(e);
    const w = FC.screenToWorld(s.x, s.y);
    let node = d.node;
    if (!node) {
      /* Simple clic : taille par défaut */
      node = FC.createNode(d.type, { x: d.start.x, y: d.start.y, w: 100, h: d.type === 'line' ? 0 : 100 });
      if (d.type === 'line') node.stroke = smartLineColor(d.start);
      FC.page().children.push(node);
      FC.setSelection([node.id]);
    }
    if (node.type !== 'line') {
      if (node.w < 1) node.w = 1;
      if (node.h < 1) node.h = 1;
    }
    FC.reparent(node);
    FC.commit();
    FC.setTool('move');
    FC.refreshUI();
  } else if (d.mode === 'move' && d.moved) {
    for (const it of d.items) FC.reparent(it.n);
    FC.commit();
    FC.refreshUI();
  } else if (d.mode === 'resize') {
    for (const it of d.items) {
      const n = it.n;
      if (n.type !== 'line') {
        if (n.w < 0) { n.x += n.w; n.w = -n.w; }
        if (n.h < 0) { n.y += n.h; n.h = -n.h; }
      }
    }
    FC.commit();
    FC.refreshUI();
  } else if (d.mode === 'marquee') {
    FC.refreshUI();
  }
  FC.requestRender();
}

function onDblClick(e) {
  const s = mousePos(e);
  const w = FC.screenToWorld(s.x, s.y);
  const hit = FC.hitTest(w.x, w.y);
  if (hit && hit.type === 'text') {
    FC.setSelection([hit.id]);
    FC.editText(hit);
  }
}

function onContextMenu(e) {
  e.preventDefault();
  const s = mousePos(e);
  const w = FC.screenToWorld(s.x, s.y);
  const hit = FC.hitTest(w.x, w.y);
  if (hit && !FC.state.selection.includes(hit.id)) FC.setSelection([hit.id]);
  if (!hit) FC.setSelection([]);
  FC.openContextMenu(e.clientX, e.clientY, w);
}

function onWheel(e) {
  e.preventDefault();
  const s = mousePos(e);
  const v = FC.state.viewport;
  if (e.ctrlKey || e.metaKey) {
    FC.setZoom(v.zoom * Math.exp(-e.deltaY * 0.01), s);
  } else if (e.shiftKey) {
    v.x += (e.deltaY + e.deltaX) / v.zoom;
    FC.requestRender();
    FC.saveSoon();
  } else {
    v.x += e.deltaX / v.zoom;
    v.y += e.deltaY / v.zoom;
    FC.requestRender();
    FC.saveSoon();
  }
}

/* ── Redimensionnement ── */

function resizeTo(d, w, keepRatio, fromCenter) {
  const h = d.handle;
  const s0 = d.start;
  let x1 = s0.x, y1 = s0.y, x2 = s0.x + s0.w, y2 = s0.y + s0.h;
  const dx = w.x - d.startWorld.x, dy = w.y - d.startWorld.y;

  if (h.includes('w')) x1 += dx;
  if (h.includes('e')) x2 += dx;
  if (h.includes('n')) y1 += dy;
  if (h.includes('s')) y2 += dy;

  if (keepRatio && h.length === 2 && s0.w && s0.h) {
    const sx0 = (x2 - x1) / s0.w, sy0 = (y2 - y1) / s0.h;
    const sc = Math.max(Math.abs(sx0), Math.abs(sy0));
    const nw = s0.w * sc * (Math.sign(sx0) || 1);
    const nh = s0.h * sc * (Math.sign(sy0) || 1);
    if (h.includes('w')) x1 = s0.x + s0.w - nw; else x2 = x1 + nw;
    if (h.includes('n')) y1 = s0.y + s0.h - nh; else y2 = y1 + nh;
  }

  if (fromCenter) {
    const cx = s0.x + s0.w / 2, cy = s0.y + s0.h / 2;
    const hw = (x2 - x1) / 2, hh = (y2 - y1) / 2;
    x1 = cx - hw; x2 = cx + hw;
    y1 = cy - hh; y2 = cy + hh;
  }

  const sx = s0.w ? (x2 - x1) / s0.w : 1;
  const sy = s0.h ? (y2 - y1) / s0.h : 1;

  for (const it of d.items) {
    it.n.x = x1 + (it.x - s0.x) * sx;
    it.n.y = y1 + (it.y - s0.y) * sy;
    it.n.w = it.w * sx;
    it.n.h = it.h * sy;
  }
}

/* ── Sélection au lasso ── */

function marqueeSelect(rect, base) {
  const ids = new Set(base);
  for (const n of FC.page().children) {
    if (!n.visible || n.locked) continue;
    const b = FC.nodeBBox(n);
    if (n.type === 'frame') {
      if (FC.rectContains(rect, b)) ids.add(n.id);
      else if (FC.rectsIntersect(rect, b)) {
        for (const c of n.children) {
          if (c.visible && !c.locked && FC.rectsIntersect(rect, FC.nodeBBox(c))) ids.add(c.id);
        }
      }
    } else if (FC.rectsIntersect(rect, b)) {
      ids.add(n.id);
    }
  }
  FC.state.selection = [...ids];
  FC.renderLayers && FC.renderLayers();
  FC.refreshProps && FC.refreshProps();
}

/* ── Magnétisme ── */

function applySnap(dx, dy, startBBox) {
  FC.snapGuides = [];
  if (!startBBox) return { dx, dy };
  const T = 6 / FC.state.viewport.zoom;
  const selIds = new Set(FC.state.selection);
  const xs = [], ys = [];
  FC.walk((n) => {
    if (selIds.has(n.id) || !n.visible) return;
    const b = FC.nodeBBox(n);
    xs.push(b.x, b.x + b.w / 2, b.x + b.w);
    ys.push(b.y, b.y + b.h / 2, b.y + b.h);
  });
  const moving = { x: startBBox.x + dx, y: startBBox.y + dy, w: startBBox.w, h: startBBox.h };
  const candX = [moving.x, moving.x + moving.w / 2, moving.x + moving.w];
  const candY = [moving.y, moving.y + moving.h / 2, moving.y + moving.h];

  let bestX = null, bestY = null;
  for (const c of candX) for (const t of xs) {
    const diff = t - c;
    if (Math.abs(diff) < T && (!bestX || Math.abs(diff) < Math.abs(bestX.diff))) bestX = { diff, pos: t };
  }
  for (const c of candY) for (const t of ys) {
    const diff = t - c;
    if (Math.abs(diff) < T && (!bestY || Math.abs(diff) < Math.abs(bestY.diff))) bestY = { diff, pos: t };
  }
  if (bestX) { dx += bestX.diff; FC.snapGuides.push({ axis: 'v', pos: bestX.pos }); }
  if (bestY) { dy += bestY.diff; FC.snapGuides.push({ axis: 'h', pos: bestY.pos }); }
  return { dx, dy };
}

/* ── Couleurs intelligentes (lisibles sur le fond visé) ── */

function bgIsLight(w) {
  const f = FC.frameAt(w.x, w.y, []);
  const hex = (f && f.fill) || FC.page().background || '#1e1e1e';
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return true;
  const v = parseInt(m[1], 16);
  const lum = 0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255);
  return lum > 128;
}
function smartTextColor(w) { return bgIsLight(w) ? '#000000' : '#ffffff'; }
function smartLineColor(w) { return bgIsLight(w) ? '#000000' : '#ffffff'; }

/* ── Édition de texte ── */

FC.editText = function (node, isNew) {
  FC.state.editingId = node.id;
  FC.requestRender();

  const layer = document.getElementById('text-edit-layer');
  layer.innerHTML = '';
  const ta = document.createElement('textarea');
  ta.value = node.text || '';
  ta.setAttribute('aria-label', 'Édition du texte');
  layer.appendChild(ta);

  const z = () => FC.state.viewport.zoom;
  const place = () => {
    const p = FC.worldToScreen(node.x, node.y);
    const m = FC.measureTextNode(node);
    ta.style.left = p.x + 'px';
    ta.style.top = p.y + 'px';
    ta.style.width = Math.max(m.w * z() + 8, 24) + 'px';
    ta.style.height = Math.max(m.h * z() + 4, 18) + 'px';
    ta.style.fontSize = node.fontSize * z() + 'px';
    ta.style.lineHeight = 1.25 * node.fontSize * z() + 'px';
    ta.style.fontWeight = node.fontWeight || 400;
    ta.style.color = node.fill || '#000';
    ta.style.textAlign = node.textAlign || 'left';
  };
  place();
  ta.focus();
  if (!isNew) ta.select();

  ta.addEventListener('input', () => {
    node.text = ta.value;
    FC.autosizeText(node);
    place();
    FC.requestRender();
  });
  ta.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); FC.finishTextEdit(); }
  });
  ta.addEventListener('blur', () => FC.finishTextEdit());
  FC._textArea = ta;
};

FC.finishTextEdit = function () {
  const id = FC.state.editingId;
  if (!id) return;
  FC.state.editingId = null;
  const node = FC.node(id);
  const layer = document.getElementById('text-edit-layer');
  if (FC._textArea) {
    FC._textArea.onblur = null;
    FC._textArea = null;
  }
  layer.innerHTML = '';
  if (node) {
    if (!String(node.text || '').trim()) {
      const f = FC.find(id);
      if (f) f.parentArr.splice(f.index, 1);
      FC.state.selection = FC.state.selection.filter((x) => x !== id);
    } else {
      FC.autosizeText(node);
    }
  }
  FC.commit();
  FC.requestRender();
  FC.refreshUI();
};

/* ── Clavier ── */

FC.nudge = function (dx, dy) {
  const nodes = FC.selectedNodes();
  if (!nodes.length) return;
  for (const n of nodes) { n.x += dx; n.y += dy; }
  FC.commit();
  FC.requestRender();
  FC.refreshProps && FC.refreshProps();
};

function canvasFocus() {
  if (document.activeElement && document.activeElement.blur && document.activeElement !== document.body) {
    if (document.activeElement.matches('input, [contenteditable], select')) document.activeElement.blur();
  }
}

function onKeyDown(e) {
  const typing = e.target.matches('input, textarea, select, [contenteditable]');
  if (typing) return;

  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();

  if (e.code === 'Space') {
    if (!FC.spaceHeld) { FC.spaceHeld = true; updateCursorClass(); }
    e.preventDefault();
    return;
  }

  if (mod) {
    switch (k) {
      case 'z': e.preventDefault(); e.shiftKey ? FC.redo() : FC.undo(); return;
      case 'y': e.preventDefault(); FC.redo(); return;
      case 'd': e.preventDefault(); FC.duplicateSelection(10); FC.commit(); FC.requestRender(); FC.refreshUI(); return;
      case 'c': FC.copySelection(); return;
      case 'x': FC.copySelection(); FC.deleteSelection(); return;
      case 'v': FC.paste(); return;
      case 'a': e.preventDefault(); FC.setSelection(FC.page().children.filter((n) => n.visible && !n.locked).map((n) => n.id)); return;
      case '=': case '+': e.preventDefault(); FC.zoomBy(1.25); return;
      case '-': e.preventDefault(); FC.zoomBy(0.8); return;
      case '0': e.preventDefault(); FC.setZoom(1); return;
      case ']': e.preventDefault(); FC.reorder(e.altKey ? 'front' : 'fwd'); return;
      case '[': e.preventDefault(); FC.reorder(e.altKey ? 'back' : 'bwd'); return;
    }
    return;
  }

  if (e.shiftKey) {
    switch (e.code) {
      case 'Digit1': FC.zoomToFit(FC.contentBBox()); return;
      case 'Digit2': FC.zoomToSelection(); return;
      case 'Digit0': FC.setZoom(1); return;
    }
  }

  switch (k) {
    case 'v': FC.setTool('move'); return;
    case 'h': FC.setTool('hand'); return;
    case 'f': FC.setTool('frame'); return;
    case 'r': FC.setTool('rect'); return;
    case 'o': FC.setTool('ellipse'); return;
    case 'l': FC.setTool('line'); return;
    case 't': FC.setTool('text'); return;
    case '+': case '=': FC.zoomBy(1.25); return;
    case '-': FC.zoomBy(0.8); return;
    case 'delete': case 'backspace': e.preventDefault(); FC.deleteSelection(); return;
    case 'escape':
      if (FC.drag) { FC.drag = null; FC.snapGuides = []; }
      else FC.setSelection([]);
      FC.closeMenu && FC.closeMenu();
      FC.requestRender();
      return;
    case 'enter': {
      const nodes = FC.selectedNodes();
      if (nodes.length === 1 && nodes[0].type === 'text') { e.preventDefault(); FC.editText(nodes[0]); }
      return;
    }
    case 'arrowleft': e.preventDefault(); FC.nudge(e.shiftKey ? -10 : -1, 0); return;
    case 'arrowright': e.preventDefault(); FC.nudge(e.shiftKey ? 10 : 1, 0); return;
    case 'arrowup': e.preventDefault(); FC.nudge(0, e.shiftKey ? -10 : -1); return;
    case 'arrowdown': e.preventDefault(); FC.nudge(0, e.shiftKey ? 10 : 1); return;
  }
}

function onKeyUp(e) {
  if (e.code === 'Space') {
    FC.spaceHeld = false;
    updateCursorClass();
  }
}
