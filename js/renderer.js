'use strict';

/* Rendu du canevas : scène, étiquettes de frame, surlignages, poignées, guides. */

if (!CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    r = Math.min(Math.abs(r) || 0, Math.abs(w) / 2, Math.abs(h) / 2);
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
  };
}

FC.initRenderer = function (canvas) {
  FC.canvas = canvas;
  FC.ctx = canvas.getContext('2d');
  const wrap = canvas.parentElement;
  new ResizeObserver(() => FC.requestRender()).observe(wrap);
};

FC.requestRender = function () {
  if (FC._raf) return;
  FC._raf = requestAnimationFrame(() => { FC._raf = 0; FC.draw(); });
};

FC.worldToScreen = function (x, y) {
  const v = FC.state.viewport;
  return { x: (x - v.x) * v.zoom, y: (y - v.y) * v.zoom };
};

FC.screenToWorld = function (x, y) {
  const v = FC.state.viewport;
  return { x: x / v.zoom + v.x, y: y / v.zoom + v.y };
};

FC.setZoom = function (zoom, centerScreen) {
  const v = FC.state.viewport;
  zoom = FC.clamp(zoom, FC.MIN_ZOOM, FC.MAX_ZOOM);
  const c = centerScreen || { x: FC.canvas.clientWidth / 2, y: FC.canvas.clientHeight / 2 };
  const before = FC.screenToWorld(c.x, c.y);
  v.zoom = zoom;
  const after = FC.screenToWorld(c.x, c.y);
  v.x += before.x - after.x;
  v.y += before.y - after.y;
  FC.requestRender();
  FC.updateZoomLabel();
  FC.saveSoon();
};

FC.zoomBy = (factor, center) => FC.setZoom(FC.state.viewport.zoom * factor, center);

FC.contentBBox = function () {
  const nodes = FC.page().children.filter((n) => n.visible);
  if (!nodes.length) return null;
  return FC.selectionBBox(nodes);
};

FC.zoomToFit = function (bbox) {
  const v = FC.state.viewport;
  bbox = bbox || { x: 0, y: 0, w: 1280, h: 800 };
  const cw = FC.canvas.clientWidth || 800, ch = FC.canvas.clientHeight || 600;
  const margin = 64;
  const zoom = FC.clamp(Math.min((cw - margin * 2) / bbox.w, (ch - margin * 2) / bbox.h), FC.MIN_ZOOM, 1.5);
  v.zoom = zoom;
  v.x = bbox.x + bbox.w / 2 - cw / (2 * zoom);
  v.y = bbox.y + bbox.h / 2 - ch / (2 * zoom);
  FC.requestRender();
  FC.updateZoomLabel();
  FC.saveSoon();
};

FC.zoomToSelection = function () {
  const b = FC.selectionBBox();
  if (b) FC.zoomToFit(b);
};

/* ── Texte ── */

FC.fontString = (n) => `${n.fontWeight || 400} ${n.fontSize || 16}px Inter, system-ui, sans-serif`;
FC.lineHeight = (n) => (n.fontSize || 16) * 1.25;

FC.measureTextNode = function (n) {
  const ctx = FC.ctx;
  ctx.save();
  ctx.font = FC.fontString(n);
  const lines = String(n.text || '').split('\n');
  let w = 0;
  for (const l of lines) w = Math.max(w, ctx.measureText(l).width);
  ctx.restore();
  return { w: Math.max(w, 4), h: Math.max(lines.length, 1) * FC.lineHeight(n) };
};

FC.autosizeText = function (n) {
  const m = FC.measureTextNode(n);
  n.w = m.w;
  n.h = m.h;
};

/* ── Dessin d'un nœud (ctx en coordonnées monde) ── */

FC.drawShape = function (ctx, n) {
  if (!n.visible) return;
  ctx.save();
  ctx.globalAlpha *= n.opacity == null ? 1 : n.opacity;

  if (n.rotation && n.type !== 'line') {
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
    ctx.translate(cx, cy);
    ctx.rotate((n.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }

  const x = n.w < 0 ? n.x + n.w : n.x;
  const y = n.h < 0 ? n.y + n.h : n.y;
  const w = Math.abs(n.w), h = Math.abs(n.h);

  switch (n.type) {
    case 'frame': {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, n.radius || 0);
      if (n.fill) { ctx.fillStyle = n.fill; ctx.fill(); }
      ctx.save();
      ctx.clip();
      for (const child of n.children) FC.drawShape(ctx, child);
      ctx.restore();
      if (n.stroke) { ctx.strokeStyle = n.stroke; ctx.lineWidth = n.strokeWeight || 1; ctx.stroke(); }
      break;
    }
    case 'rect': {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, n.radius || 0);
      if (n.fill) { ctx.fillStyle = n.fill; ctx.fill(); }
      if (n.stroke) { ctx.strokeStyle = n.stroke; ctx.lineWidth = n.strokeWeight || 1; ctx.stroke(); }
      break;
    }
    case 'ellipse': {
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      if (n.fill) { ctx.fillStyle = n.fill; ctx.fill(); }
      if (n.stroke) { ctx.strokeStyle = n.stroke; ctx.lineWidth = n.strokeWeight || 1; ctx.stroke(); }
      break;
    }
    case 'line': {
      ctx.beginPath();
      ctx.moveTo(n.x, n.y);
      ctx.lineTo(n.x + n.w, n.y + n.h);
      ctx.strokeStyle = n.stroke || '#000000';
      ctx.lineWidth = n.strokeWeight || 1;
      ctx.stroke();
      break;
    }
    case 'text': {
      if (FC.state.editingId === n.id) break;
      ctx.font = FC.fontString(n);
      ctx.fillStyle = n.fill || '#000000';
      ctx.textBaseline = 'top';
      ctx.textAlign = n.textAlign || 'left';
      const lh = FC.lineHeight(n);
      const pad = (lh - n.fontSize) / 2;
      const tx = n.textAlign === 'center' ? n.x + n.w / 2 : n.textAlign === 'right' ? n.x + n.w : n.x;
      const lines = String(n.text || '').split('\n');
      lines.forEach((line, i) => ctx.fillText(line, tx, n.y + i * lh + pad));
      break;
    }
  }
  ctx.restore();
};

/* ── Rendu complet ── */

FC.draw = function () {
  const canvas = FC.canvas, ctx = FC.ctx;
  const wrap = canvas.parentElement;
  const cw = wrap.clientWidth, ch = wrap.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  }

  const v = FC.state.viewport;
  const page = FC.page();

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = page.background || '#1e1e1e';
  ctx.fillRect(0, 0, cw, ch);

  ctx.setTransform(dpr * v.zoom, 0, 0, dpr * v.zoom, -v.x * dpr * v.zoom, -v.y * dpr * v.zoom);
  for (const n of page.children) FC.drawShape(ctx, n);

  /* Superpositions en coordonnées écran */
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  FC.drawFrameLabels(ctx);
  FC.drawHover(ctx);
  FC.drawSelection(ctx);
  FC.drawMarquee(ctx);
  FC.drawSnapGuides(ctx, cw, ch);
};

FC.drawFrameLabels = function (ctx) {
  FC.labelRects = [];
  ctx.font = '11px Inter, system-ui, sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  for (const n of FC.page().children) {
    if (n.type !== 'frame' || !n.visible) continue;
    const p = FC.worldToScreen(n.x, n.y);
    const selected = FC.state.selection.includes(n.id);
    ctx.fillStyle = selected ? '#0d99ff' : '#9d9d9d';
    ctx.fillText(n.name, p.x, p.y - 6);
    const w = ctx.measureText(n.name).width;
    FC.labelRects.push({ id: n.id, x: p.x, y: p.y - 17, w, h: 14 });
  }
};

FC.drawHover = function (ctx) {
  const id = FC.state.hoverId;
  if (!id || FC.drag || FC.state.tool !== 'move') return;
  if (FC.state.selection.includes(id)) return;
  const n = FC.node(id);
  if (!n) return;
  const b = FC.nodeBBox(n);
  const p1 = FC.worldToScreen(b.x, b.y), p2 = FC.worldToScreen(b.x + b.w, b.y + b.h);
  ctx.strokeStyle = '#0d99ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
};

FC.drawSelection = function (ctx) {
  FC.handleRects = [];
  const nodes = FC.selectedNodes();
  if (!nodes.length || FC.state.editingId) return;

  ctx.strokeStyle = '#0d99ff';
  ctx.lineWidth = 1;

  for (const n of nodes) {
    const b = FC.nodeBBox(n);
    const p1 = FC.worldToScreen(b.x, b.y), p2 = FC.worldToScreen(b.x + b.w, b.y + b.h);
    ctx.strokeRect(Math.round(p1.x) + 0.5, Math.round(p1.y) + 0.5, Math.round(p2.x - p1.x), Math.round(p2.y - p1.y));
  }

  const b = FC.selectionBBox(nodes);
  const p1 = FC.worldToScreen(b.x, b.y), p2 = FC.worldToScreen(b.x + b.w, b.y + b.h);
  if (nodes.length > 1) {
    ctx.strokeRect(Math.round(p1.x) + 0.5, Math.round(p1.y) + 0.5, Math.round(p2.x - p1.x), Math.round(p2.y - p1.y));
  }

  const HS = 8;
  const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
  const pts = [
    ['nw', p1.x, p1.y], ['n', mx, p1.y], ['ne', p2.x, p1.y], ['e', p2.x, my],
    ['se', p2.x, p2.y], ['s', mx, p2.y], ['sw', p1.x, p2.y], ['w', p1.x, my],
  ];
  for (const [name, cx, cy] of pts) {
    const r = { name, x: cx - HS / 2, y: cy - HS / 2, w: HS, h: HS };
    FC.handleRects.push(r);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }

  /* Badge des dimensions */
  const label = `${FC.fmt(b.w)} × ${FC.fmt(b.h)}`;
  ctx.font = '10px Inter, system-ui, sans-serif';
  const tw = ctx.measureText(label).width;
  const bw = tw + 12, bh = 18;
  const bx = (p1.x + p2.x) / 2 - bw / 2, by = p2.y + 8;
  ctx.fillStyle = '#0d99ff';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 3);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
  ctx.textAlign = 'left';
};

FC.drawMarquee = function (ctx) {
  const d = FC.drag;
  if (!d || d.mode !== 'marquee' || !d.rect) return;
  const p1 = FC.worldToScreen(d.rect.x, d.rect.y);
  const p2 = FC.worldToScreen(d.rect.x + d.rect.w, d.rect.y + d.rect.h);
  ctx.fillStyle = 'rgba(13, 153, 255, 0.12)';
  ctx.strokeStyle = '#0d99ff';
  ctx.lineWidth = 1;
  ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
  ctx.strokeRect(p1.x + 0.5, p1.y + 0.5, p2.x - p1.x, p2.y - p1.y);
};

FC.drawSnapGuides = function (ctx, cw, ch) {
  if (!FC.snapGuides.length) return;
  ctx.strokeStyle = '#f24822';
  ctx.lineWidth = 1;
  for (const g of FC.snapGuides) {
    ctx.beginPath();
    if (g.axis === 'v') {
      const s = FC.worldToScreen(g.pos, 0);
      ctx.moveTo(Math.round(s.x) + 0.5, 0);
      ctx.lineTo(Math.round(s.x) + 0.5, ch);
    } else {
      const s = FC.worldToScreen(0, g.pos);
      ctx.moveTo(0, Math.round(s.y) + 0.5);
      ctx.lineTo(cw, Math.round(s.y) + 0.5);
    }
    ctx.stroke();
  }
};
