'use strict';

/* Modèle de document, sélection, historique et persistance. */

const FC = (window.FC = {
  state: null,
  clipboard: null,
  snapGuides: [],
  drag: null,
  spaceHeld: false,
  handleRects: [],
  labelRects: [],
  STORAGE_KEY: 'figma-clone-doc-v1',
  MIN_ZOOM: 0.02,
  MAX_ZOOM: 64,
});

FC.uid = () => 'n' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
FC.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
FC.fmt = (v) => String(Math.round(v * 100) / 100);

FC.TYPE_NAMES = { frame: 'Frame', rect: 'Rectangle', ellipse: 'Ellipse', line: 'Ligne', text: 'Texte' };

FC.defaultName = function (type) {
  const d = FC.state.doc;
  d.counters = d.counters || {};
  d.counters[type] = (d.counters[type] || 0) + 1;
  return `${FC.TYPE_NAMES[type]} ${d.counters[type]}`;
};

FC.createNode = function (type, props = {}) {
  const node = {
    id: FC.uid(), type, name: FC.defaultName(type),
    x: 0, y: 0, w: 100, h: 100, rotation: 0,
    visible: true, locked: false, opacity: 1,
    fill: '#d9d9d9', stroke: null, strokeWeight: 1, radius: 0,
  };
  if (type === 'frame') Object.assign(node, { fill: '#ffffff', children: [], expanded: true });
  if (type === 'line') Object.assign(node, { fill: null, stroke: '#000000', h: 0 });
  if (type === 'text') Object.assign(node, { fill: '#000000', text: '', fontSize: 16, fontWeight: 400, textAlign: 'left', w: 0, h: 0 });
  return Object.assign(node, props);
};

/* ── Accès aux nœuds ── */

FC.page = () => FC.state.doc.pages.find((p) => p.id === FC.state.pageId) || FC.state.doc.pages[0];

FC.walk = function (cb, nodes, parent) {
  nodes = nodes || FC.page().children;
  for (const n of nodes) {
    cb(n, parent || null);
    if (n.children) FC.walk(cb, n.children, n);
  }
};

FC.find = function (id) {
  let res = null;
  const search = (arr, parent) => {
    for (let i = 0; i < arr.length; i++) {
      const n = arr[i];
      if (n.id === id) { res = { node: n, parentArr: arr, parent, index: i }; return true; }
      if (n.children && search(n.children, n)) return true;
    }
    return false;
  };
  search(FC.page().children, null);
  return res;
};

FC.node = (id) => { const f = FC.find(id); return f ? f.node : null; };
FC.selectedNodes = () => FC.state.selection.map((id) => FC.node(id)).filter(Boolean);

FC.setSelection = function (ids) {
  FC.state.selection = [...new Set(ids)];
  FC.requestRender();
  FC.refreshUI && FC.refreshUI();
};

/* ── Géométrie ── */

FC.nodeBBox = function (n) {
  let x = n.x, y = n.y, w = n.w, h = n.h;
  if (n.type === 'line') {
    x = Math.min(n.x, n.x + n.w); y = Math.min(n.y, n.y + n.h);
    w = Math.abs(n.w); h = Math.abs(n.h);
    return { x, y, w, h };
  }
  if (n.rotation) {
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2, r = (n.rotation * Math.PI) / 180;
    const cos = Math.abs(Math.cos(r)), sin = Math.abs(Math.sin(r));
    const bw = Math.abs(n.w) * cos + Math.abs(n.h) * sin;
    const bh = Math.abs(n.w) * sin + Math.abs(n.h) * cos;
    return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
  }
  return { x, y, w, h };
};

FC.selectionBBox = function (nodes) {
  nodes = nodes || FC.selectedNodes();
  if (!nodes.length) return null;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const n of nodes) {
    const b = FC.nodeBBox(n);
    x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y);
    x2 = Math.max(x2, b.x + b.w); y2 = Math.max(y2, b.y + b.h);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
};

FC.rectsIntersect = (a, b) => a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
FC.rectContains = (a, b) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;

/* ── Test de clic ── */

FC.hitNode = function (n, wx, wy, pad) {
  let px = wx, py = wy;
  if (n.rotation && n.type !== 'line') {
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2, r = (-n.rotation * Math.PI) / 180;
    const dx = wx - cx, dy = wy - cy;
    px = cx + dx * Math.cos(r) - dy * Math.sin(r);
    py = cy + dx * Math.sin(r) + dy * Math.cos(r);
  }
  switch (n.type) {
    case 'rect':
    case 'frame':
      return px >= n.x && px <= n.x + n.w && py >= n.y && py <= n.y + n.h;
    case 'text': {
      const h = Math.max(n.h, n.fontSize || 16);
      return px >= n.x && px <= n.x + Math.max(n.w, 4) && py >= n.y && py <= n.y + h;
    }
    case 'ellipse': {
      const rx = n.w / 2, ry = n.h / 2;
      if (!rx || !ry) return false;
      const nx = (px - n.x - rx) / rx, ny = (py - n.y - ry) / ry;
      return nx * nx + ny * ny <= 1;
    }
    case 'line': {
      const x1 = n.x, y1 = n.y, x2 = n.x + n.w, y2 = n.y + n.h;
      const len2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
      let t = len2 ? ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / len2 : 0;
      t = FC.clamp(t, 0, 1);
      const dx = px - (x1 + t * (x2 - x1)), dy = py - (y1 + t * (y2 - y1));
      const tol = Math.max(pad, (n.strokeWeight || 1) / 2 + pad / 2);
      return dx * dx + dy * dy <= tol * tol;
    }
  }
  return false;
};

FC.hitTest = function (wx, wy) {
  const pad = 4 / FC.state.viewport.zoom;
  const test = (nodes) => {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      if (!n.visible || n.locked) continue;
      if (n.type === 'frame') {
        if (FC.hitNode(n, wx, wy, pad)) {
          const child = test(n.children);
          return child || n;
        }
        continue;
      }
      if (FC.hitNode(n, wx, wy, pad)) return n;
    }
    return null;
  };
  return test(FC.page().children);
};

/* ── Reparentage (un objet déposé sur une frame en devient l'enfant) ── */

FC.frameAt = function (wx, wy, excludeIds) {
  excludeIds = excludeIds || [];
  const frames = FC.page().children.filter((n) => n.type === 'frame' && n.visible && !n.locked && !excludeIds.includes(n.id));
  for (let i = frames.length - 1; i >= 0; i--) {
    const f = frames[i];
    if (wx >= f.x && wx <= f.x + f.w && wy >= f.y && wy <= f.y + f.h) return f;
  }
  return null;
};

FC.reparent = function (node) {
  if (node.type === 'frame') return;
  const b = FC.nodeBBox(node);
  const target = FC.frameAt(b.x + b.w / 2, b.y + b.h / 2, [node.id]);
  const f = FC.find(node.id);
  if (!f) return;
  const targetArr = target ? target.children : FC.page().children;
  if (f.parentArr !== targetArr) {
    f.parentArr.splice(f.index, 1);
    targetArr.push(node);
  }
};

/* ── Opérations sur la sélection ── */

FC.cloneNode = function (n) {
  const c = JSON.parse(JSON.stringify(n));
  const reid = (m) => { m.id = FC.uid(); (m.children || []).forEach(reid); };
  reid(c);
  return c;
};

FC.deleteSelection = function () {
  if (!FC.state.selection.length) return;
  for (const id of FC.state.selection) {
    const f = FC.find(id);
    if (f) f.parentArr.splice(f.index, 1);
  }
  FC.state.selection = [];
  FC.commit();
  FC.requestRender();
  FC.refreshUI();
};

FC.duplicateSelection = function (offset = 10) {
  const clones = [];
  for (const n of FC.selectedNodes()) {
    const c = FC.cloneNode(n);
    c.x += offset; c.y += offset;
    c.name = c.name + ' (copie)';
    const f = FC.find(n.id);
    f.parentArr.splice(f.index + 1, 0, c);
    clones.push(c);
  }
  if (!clones.length) return [];
  FC.setSelection(clones.map((c) => c.id));
  return clones;
};

FC.copySelection = function () {
  const nodes = FC.selectedNodes();
  if (nodes.length) FC.clipboard = nodes.map((n) => JSON.parse(JSON.stringify(n)));
};

FC.paste = function (at) {
  if (!FC.clipboard || !FC.clipboard.length) return;
  const clones = FC.clipboard.map((n) => FC.cloneNode(n));
  if (at) {
    const b = FC.selectionBBox(clones);
    const dx = at.x - b.x, dy = at.y - b.y;
    clones.forEach((c) => { c.x += dx; c.y += dy; });
  } else {
    clones.forEach((c) => { c.x += 16; c.y += 16; });
  }
  for (const c of clones) {
    FC.page().children.push(c);
    FC.reparent(c);
  }
  FC.setSelection(clones.map((c) => c.id));
  FC.commit();
  FC.requestRender();
};

FC.reorder = function (dir) {
  for (const id of [...FC.state.selection]) {
    const f = FC.find(id);
    if (!f) continue;
    const arr = f.parentArr;
    arr.splice(f.index, 1);
    const ni = dir === 'front' ? arr.length
      : dir === 'back' ? 0
      : dir === 'fwd' ? Math.min(arr.length, f.index + 1)
      : Math.max(0, f.index - 1);
    arr.splice(ni, 0, f.node);
  }
  FC.commit();
  FC.requestRender();
  FC.refreshUI();
};

/* ── Historique (annuler / rétablir) ── */

FC.history = { stack: [], index: -1, max: 100 };

FC.snapshot = () => JSON.stringify({
  doc: FC.state.doc,
  pageId: FC.state.pageId,
  selection: FC.state.selection,
});

FC.commit = function () {
  const snap = FC.snapshot();
  const h = FC.history;
  if (h.stack[h.index] === snap) return;
  h.stack = h.stack.slice(0, h.index + 1);
  h.stack.push(snap);
  if (h.stack.length > h.max) h.stack.shift();
  h.index = h.stack.length - 1;
  FC.saveSoon();
};

FC.restore = function (snap) {
  const d = JSON.parse(snap);
  FC.state.doc = d.doc;
  FC.state.pageId = d.pageId;
  FC.state.editingId = null;
  FC.state.hoverId = null;
  FC.state.selection = d.selection.filter((id) => FC.node(id));
  FC.requestRender();
  FC.refreshUI();
  FC.saveSoon();
};

FC.undo = function () {
  const h = FC.history;
  if (h.index <= 0) return;
  h.index--;
  FC.restore(h.stack[h.index]);
};

FC.redo = function () {
  const h = FC.history;
  if (h.index >= h.stack.length - 1) return;
  h.index++;
  FC.restore(h.stack[h.index]);
};

/* ── Persistance ── */

FC.saveSoon = function () {
  clearTimeout(FC._saveTimer);
  FC._saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(FC.STORAGE_KEY, JSON.stringify({
        doc: FC.state.doc,
        pageId: FC.state.pageId,
        viewport: FC.state.viewport,
      }));
    } catch (e) { /* stockage plein ou indisponible */ }
  }, 350);
};

FC.initState = function () {
  FC.state = {
    doc: null,
    pageId: null,
    selection: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    tool: 'move',
    hoverId: null,
    editingId: null,
  };
  FC.loadedViewport = false;
  try {
    const raw = localStorage.getItem(FC.STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data.doc && data.doc.pages && data.doc.pages.length) {
        FC.state.doc = data.doc;
        FC.state.pageId = data.pageId || data.doc.pages[0].id;
        if (data.viewport && isFinite(data.viewport.zoom)) {
          FC.state.viewport = data.viewport;
          FC.loadedViewport = true;
        }
      }
    }
  } catch (e) { /* document corrompu : on repart de zéro */ }
  if (!FC.state.doc) FC.seedDoc();
};

FC.newDoc = function () {
  FC.seedDoc();
  FC.loadedViewport = false;
  FC.history.stack = [];
  FC.history.index = -1;
  FC.commit();
  FC.zoomToFit(FC.contentBBox());
  FC.requestRender();
  FC.refreshUI();
  FC.syncTitle();
};

FC.syncTitle = function () {
  document.title = `${FC.state.doc.name} – Figma`;
  const el = document.getElementById('file-name');
  if (el && el.textContent !== FC.state.doc.name) el.textContent = FC.state.doc.name;
};

/* ── Document d'exemple ── */

FC.seedDoc = function () {
  const pageId = FC.uid();
  FC.state.doc = { name: 'Sans titre', counters: {}, pages: [{ id: pageId, name: 'Page 1', background: '#1e1e1e', children: [] }] };
  FC.state.pageId = pageId;
  FC.state.selection = [];

  const N = FC.createNode;
  const desktop = N('frame', { name: 'Desktop', x: 0, y: 0, w: 1280, h: 800, fill: '#ffffff' });
  desktop.children = [
    N('rect', { name: 'Navigation', x: 0, y: 0, w: 1280, h: 72, fill: '#111318' }),
    N('text', { name: 'Logo', x: 48, y: 24, text: 'Atelier', fontSize: 20, fontWeight: 700, fill: '#ffffff' }),
    N('text', { name: 'Liens', x: 980, y: 29, text: 'Produit      Tarifs      Contact', fontSize: 14, fontWeight: 500, fill: '#b8b8c0' }),
    N('ellipse', { name: 'Halo', x: 880, y: 160, w: 320, h: 320, fill: '#e8f4ff' }),
    N('text', { name: 'Titre', x: 96, y: 220, text: 'Concevez sans limites.', fontSize: 56, fontWeight: 700, fill: '#111318' }),
    N('text', { name: 'Sous-titre', x: 96, y: 310, text: 'Un éditeur de design vectoriel collaboratif,\ndirectement dans votre navigateur.', fontSize: 18, fontWeight: 400, fill: '#5a5a66' }),
    N('rect', { name: 'Bouton', x: 96, y: 400, w: 180, h: 48, radius: 24, fill: '#0d99ff' }),
    N('text', { name: 'Libellé bouton', x: 130, y: 414, text: 'Commencer', fontSize: 16, fontWeight: 600, fill: '#ffffff' }),
    N('line', { name: 'Séparateur', x: 96, y: 540, w: 1088, h: 0, stroke: '#e4e4e8', strokeWeight: 1 }),
    N('rect', { name: 'Carte 1', x: 96, y: 580, w: 340, h: 160, radius: 12, fill: '#f4f4f6' }),
    N('rect', { name: 'Carte 2', x: 470, y: 580, w: 340, h: 160, radius: 12, fill: '#f4f4f6' }),
    N('rect', { name: 'Carte 3', x: 844, y: 580, w: 340, h: 160, radius: 12, fill: '#f4f4f6' }),
  ];

  /* Les coordonnées des enfants sont absolues (la frame Mobile est à x = 1440). */
  const mobile = N('frame', { name: 'Mobile', x: 1440, y: 0, w: 375, h: 812, fill: '#ffffff' });
  mobile.children = [
    N('ellipse', { name: 'Avatar', x: 1595, y: 80, w: 64, h: 64, fill: '#0d99ff' }),
    N('text', { name: 'Salutation', x: 1548, y: 170, text: 'Bonjour Franck', fontSize: 22, fontWeight: 600, fill: '#111318' }),
    N('rect', { name: 'Carte A', x: 1464, y: 240, w: 327, h: 120, radius: 16, fill: '#f0f0f3' }),
    N('rect', { name: 'Carte B', x: 1464, y: 376, w: 327, h: 120, radius: 16, fill: '#f0f0f3' }),
    N('rect', { name: 'Action', x: 1464, y: 712, w: 327, h: 52, radius: 26, fill: '#111318' }),
    N('text', { name: 'Libellé action', x: 1592, y: 727, text: 'Continuer', fontSize: 16, fontWeight: 600, fill: '#ffffff' }),
  ];

  FC.page().children.push(desktop, mobile);
};
