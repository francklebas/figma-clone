'use strict';

/* Interface : panneau des calques, pages, propriétés, menus, export. */

const ICONS = {
  frame: '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M3.5 .5v11M8.5 .5v11M.5 3.5h11M.5 8.5h11" fill="none" stroke="currentColor"/></svg>',
  rect: '<svg width="12" height="12" viewBox="0 0 12 12"><rect x="1.5" y="2.5" width="9" height="7" fill="none" stroke="currentColor"/></svg>',
  ellipse: '<svg width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.5" fill="none" stroke="currentColor"/></svg>',
  line: '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M1.5 10.5l9-9" fill="none" stroke="currentColor"/></svg>',
  text: '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M2.5 3.5v-1.5h7v1.5M6 2v8M4.5 10h3" fill="none" stroke="currentColor"/></svg>',
  eye: '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M1 6s2-3.5 5-3.5S11 6 11 6s-2 3.5-5 3.5S1 6 1 6z" fill="none" stroke="currentColor"/><circle cx="6" cy="6" r="1.5" fill="currentColor"/></svg>',
  eyeOff: '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 10L10 2M3.8 8.2C2.1 7.2 1 6 1 6s2-3.5 5-3.5c.8 0 1.5.2 2.2.5M8.3 3.9C9.9 4.9 11 6 11 6s-2 3.5-5 3.5c-.8 0-1.5-.2-2.1-.5" fill="none" stroke="currentColor"/></svg>',
  lock: '<svg width="12" height="12" viewBox="0 0 12 12"><rect x="2.5" y="5.5" width="7" height="5" fill="none" stroke="currentColor"/><path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" fill="none" stroke="currentColor"/></svg>',
  unlock: '<svg width="12" height="12" viewBox="0 0 12 12"><rect x="2.5" y="5.5" width="7" height="5" fill="none" stroke="currentColor"/><path d="M4 5.5V4a2 2 0 0 1 3.9-.6" fill="none" stroke="currentColor"/></svg>',
  chevron: '<svg width="8" height="8" viewBox="0 0 8 8"><path d="M1 2.5l3 3 3-3" fill="none" stroke="currentColor"/></svg>',
};

FC.initUI = function () {
  /* Onglets */
  document.querySelectorAll('[data-left-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('[data-left-tab]').forEach((t) => {
        t.classList.toggle('active', t === tab);
        t.setAttribute('aria-selected', String(t === tab));
      });
      document.getElementById('left-layers').hidden = tab.dataset.leftTab !== 'layers';
      document.getElementById('left-assets').hidden = tab.dataset.leftTab !== 'assets';
    });
  });
  document.querySelectorAll('[data-right-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('[data-right-tab]').forEach((t) => {
        t.classList.toggle('active', t === tab);
        t.setAttribute('aria-selected', String(t === tab));
      });
      document.getElementById('props').hidden = tab.dataset.rightTab !== 'design';
      document.getElementById('right-prototype').hidden = tab.dataset.rightTab !== 'prototype';
    });
  });

  /* Outils */
  document.querySelectorAll('.tool-btn').forEach((b) => {
    b.addEventListener('click', () => FC.setTool(b.dataset.tool));
  });

  /* Nom de fichier */
  const fileName = document.getElementById('file-name');
  fileName.addEventListener('input', () => {
    FC.state.doc.name = fileName.textContent.trim() || 'Sans titre';
    document.title = `${FC.state.doc.name} – Figma`;
    FC.saveSoon();
  });
  fileName.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); fileName.blur(); }
  });
  fileName.addEventListener('blur', () => FC.commit());

  /* Menu principal */
  document.getElementById('btn-menu').addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    FC.openMenu([
      { label: 'Nouveau fichier', action: () => { if (confirm('Créer un nouveau fichier ? Le document actuel sera remplacé.')) FC.newDoc(); } },
      { sep: true },
      { label: 'Ouvrir un fichier .json…', action: () => document.getElementById('file-open').click() },
      { label: 'Enregistrer en .json', shortcut: '', action: FC.downloadJSON },
      { label: 'Exporter en PNG', action: () => FC.exportPNG(FC.state.selection.length ? FC.selectedNodes() : FC.page().children, 2) },
      { sep: true },
      { label: 'Raccourcis clavier', shortcut: '?', action: () => document.getElementById('shortcuts-dialog').showModal() },
    ], r.left, r.bottom + 4);
  });

  /* Menu zoom */
  document.getElementById('btn-zoom').addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    FC.openMenu([
      { label: 'Zoom avant', shortcut: '+', action: () => FC.zoomBy(1.25) },
      { label: 'Zoom arrière', shortcut: '−', action: () => FC.zoomBy(0.8) },
      { sep: true },
      { label: 'Zoom à 50 %', action: () => FC.setZoom(0.5) },
      { label: 'Zoom à 100 %', shortcut: '⇧0', action: () => FC.setZoom(1) },
      { label: 'Zoom à 200 %', action: () => FC.setZoom(2) },
      { sep: true },
      { label: 'Ajuster au contenu', shortcut: '⇧1', action: () => FC.zoomToFit(FC.contentBBox()) },
      { label: 'Zoom sur la sélection', shortcut: '⇧2', action: FC.zoomToSelection, disabled: !FC.state.selection.length },
    ], r.right - 220, r.bottom + 4);
  });

  document.getElementById('btn-share').addEventListener('click', () => {
    navigator.clipboard && navigator.clipboard.writeText(location.href);
    alert('Lien copié dans le presse-papiers.\n(Le partage multijoueur n\'est pas disponible dans ce clone.)');
  });

  /* Pages */
  document.getElementById('page-add').addEventListener('click', () => {
    const page = { id: FC.uid(), name: `Page ${FC.state.doc.pages.length + 1}`, background: '#1e1e1e', children: [] };
    FC.state.doc.pages.push(page);
    FC.state.pageId = page.id;
    FC.state.selection = [];
    FC.commit();
    FC.requestRender();
    FC.refreshUI();
  });
  document.getElementById('pages-toggle').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const open = btn.getAttribute('aria-expanded') === 'true';
    btn.setAttribute('aria-expanded', String(!open));
    document.getElementById('pages-list').hidden = open;
  });

  /* Ouverture de fichier */
  document.getElementById('file-open').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data.pages || !data.pages.length) throw new Error('format invalide');
      FC.state.doc = data;
      FC.state.pageId = data.pages[0].id;
      FC.state.selection = [];
      FC.commit();
      FC.zoomToFit(FC.contentBBox());
      FC.requestRender();
      FC.refreshUI();
      FC.syncTitle();
    } catch (err) {
      alert('Impossible d\'ouvrir ce fichier : ' + err.message);
    }
    e.target.value = '';
  });

  document.getElementById('shortcuts-close').addEventListener('click', () => {
    document.getElementById('shortcuts-dialog').close();
  });

  /* Délégation des changements dans le panneau des propriétés */
  const props = document.getElementById('props');
  props.addEventListener('change', onPropChange);
  props.addEventListener('click', onPropClick);

  document.addEventListener('pointerdown', (e) => {
    const menu = document.getElementById('popup-menu');
    if (!menu.hidden && !menu.contains(e.target)) FC.closeMenu();
  }, true);
};

/* ── Menus contextuels et déroulants ── */

FC.openMenu = function (items, x, y) {
  const menu = document.getElementById('popup-menu');
  menu.innerHTML = '';
  for (const item of items) {
    if (item.sep) {
      const sep = document.createElement('div');
      sep.className = 'menu-sep';
      menu.appendChild(sep);
      continue;
    }
    const btn = document.createElement('button');
    btn.className = 'menu-item';
    btn.role = 'menuitem';
    btn.disabled = !!item.disabled;
    btn.innerHTML = `<span class="label"></span><span class="shortcut">${item.shortcut || ''}</span>`;
    btn.querySelector('.label').textContent = item.label;
    btn.addEventListener('click', () => { FC.closeMenu(); item.action && item.action(); });
    menu.appendChild(btn);
  }
  menu.hidden = false;
  menu.style.left = '0px';
  menu.style.top = '0px';
  const mw = menu.offsetWidth, mh = menu.offsetHeight;
  menu.style.left = Math.min(x, window.innerWidth - mw - 8) + 'px';
  menu.style.top = Math.min(y, window.innerHeight - mh - 8) + 'px';
};

FC.closeMenu = function () {
  document.getElementById('popup-menu').hidden = true;
};

FC.openContextMenu = function (x, y, worldPos) {
  const has = FC.state.selection.length > 0;
  FC.openMenu([
    { label: 'Copier', shortcut: 'Ctrl C', disabled: !has, action: FC.copySelection },
    { label: 'Coller ici', shortcut: '', disabled: !FC.clipboard, action: () => FC.paste(worldPos) },
    { label: 'Dupliquer', shortcut: 'Ctrl D', disabled: !has, action: () => { FC.duplicateSelection(10); FC.commit(); FC.requestRender(); FC.refreshUI(); } },
    { label: 'Supprimer', shortcut: 'Suppr', disabled: !has, action: FC.deleteSelection },
    { sep: true },
    { label: 'Premier plan', shortcut: 'Ctrl Alt ]', disabled: !has, action: () => FC.reorder('front') },
    { label: 'Avancer', shortcut: 'Ctrl ]', disabled: !has, action: () => FC.reorder('fwd') },
    { label: 'Reculer', shortcut: 'Ctrl [', disabled: !has, action: () => FC.reorder('bwd') },
    { label: 'Arrière-plan', shortcut: 'Ctrl Alt [', disabled: !has, action: () => FC.reorder('back') },
    { sep: true },
    { label: 'Zoom sur la sélection', shortcut: '⇧2', disabled: !has, action: FC.zoomToSelection },
    { label: 'Ajuster au contenu', shortcut: '⇧1', action: () => FC.zoomToFit(FC.contentBBox()) },
  ], x, y);
};

/* ── Rafraîchissement global ── */

FC.refreshUI = function () {
  FC.renderPages();
  FC.renderLayers();
  FC.refreshProps();
};

FC.updateZoomLabel = function () {
  const el = document.getElementById('zoom-label');
  if (el) el.textContent = Math.round(FC.state.viewport.zoom * 100) + ' %';
};

/* ── Pages ── */

FC.renderPages = function () {
  const ul = document.getElementById('pages-list');
  ul.innerHTML = '';
  for (const page of FC.state.doc.pages) {
    const li = document.createElement('li');
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', String(page.id === FC.state.pageId));
    li.innerHTML = '<span class="check">✓</span><span class="page-name"></span>';
    li.querySelector('.page-name').textContent = page.name;
    li.addEventListener('click', () => {
      if (FC.state.pageId === page.id) return;
      FC.state.pageId = page.id;
      FC.state.selection = [];
      FC.zoomToFit(FC.contentBBox());
      FC.requestRender();
      FC.refreshUI();
      FC.saveSoon();
    });
    li.addEventListener('dblclick', () => {
      const name = prompt('Nom de la page :', page.name);
      if (name) { page.name = name; FC.commit(); FC.refreshUI(); }
    });
    ul.appendChild(li);
  }
};

/* ── Calques ── */

FC.renderLayers = function () {
  const ul = document.getElementById('layers-list');
  ul.innerHTML = '';
  const frag = document.createDocumentFragment();

  const addRow = (n, depth) => {
    const li = document.createElement('li');
    li.setAttribute('role', 'treeitem');
    li.setAttribute('aria-selected', String(FC.state.selection.includes(n.id)));
    const row = document.createElement('div');
    row.className = 'layer-row';
    row.tabIndex = 0;
    if (FC.state.selection.includes(n.id)) row.classList.add('selected');
    if (!n.visible) row.classList.add('is-hidden');
    if (n.type === 'frame') row.classList.add('is-frame');
    if (!n.visible || n.locked) row.classList.add('show-actions');
    row.style.paddingLeft = 8 + depth * 16 + 'px';

    const chev = document.createElement('span');
    chev.className = 'layer-chevron';
    chev.innerHTML = ICONS.chevron;
    if (n.children && n.children.length) {
      chev.classList.add('has-children');
      if (!n.expanded) chev.classList.add('collapsed');
      chev.addEventListener('click', (e) => {
        e.stopPropagation();
        n.expanded = !n.expanded;
        FC.renderLayers();
        FC.saveSoon();
      });
    }

    const icon = document.createElement('span');
    icon.className = 'layer-icon';
    icon.innerHTML = ICONS[n.type] || ICONS.rect;

    const name = document.createElement('span');
    name.className = 'layer-name';
    name.textContent = n.name;

    const actions = document.createElement('span');
    actions.className = 'layer-actions';

    const lockBtn = document.createElement('button');
    lockBtn.className = 'icon-btn' + (n.locked ? ' on' : '');
    lockBtn.setAttribute('aria-label', n.locked ? 'Déverrouiller' : 'Verrouiller');
    lockBtn.innerHTML = n.locked ? ICONS.lock : ICONS.unlock;
    lockBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      n.locked = !n.locked;
      if (n.locked) FC.state.selection = FC.state.selection.filter((id) => id !== n.id);
      FC.commit();
      FC.requestRender();
      FC.refreshUI();
    });

    const eyeBtn = document.createElement('button');
    eyeBtn.className = 'icon-btn' + (!n.visible ? ' on' : '');
    eyeBtn.setAttribute('aria-label', n.visible ? 'Masquer' : 'Afficher');
    eyeBtn.innerHTML = n.visible ? ICONS.eye : ICONS.eyeOff;
    eyeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      n.visible = !n.visible;
      FC.commit();
      FC.requestRender();
      FC.refreshUI();
    });

    actions.append(lockBtn, eyeBtn);
    row.append(chev, icon, name, actions);

    row.addEventListener('click', (e) => {
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        const sel = FC.state.selection;
        FC.setSelection(sel.includes(n.id) ? sel.filter((id) => id !== n.id) : [...sel, n.id]);
      } else {
        FC.setSelection([n.id]);
      }
    });
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') FC.setSelection([n.id]);
    });
    row.addEventListener('dblclick', () => {
      const input = document.createElement('input');
      input.className = 'rename';
      input.value = n.name;
      name.replaceWith(input);
      input.focus();
      input.select();
      const done = (save) => {
        if (save && input.value.trim()) n.name = input.value.trim();
        FC.commit();
        FC.requestRender();
        FC.renderLayers();
      };
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') input.blur();
        if (e.key === 'Escape') { input.oninput = null; done(false); }
      });
      input.addEventListener('blur', () => done(true));
    });

    li.appendChild(row);
    frag.appendChild(li);

    if (n.children && n.children.length && n.expanded) {
      for (let i = n.children.length - 1; i >= 0; i--) addRow(n.children[i], depth + 1);
    }
  };

  const top = FC.page().children;
  for (let i = top.length - 1; i >= 0; i--) addRow(top[i], 0);
  ul.appendChild(frag);
};

/* ── Propriétés ── */

function numField(label, prop, value, opts = {}) {
  const v = value === 'mixte' ? '' : value == null ? '' : FC.fmt(value);
  const ph = value === 'mixte' ? 'Mixte' : '';
  return `<label class="num"><span class="num-label">${label}</span>
    <input type="number" data-prop="${prop}" value="${v}" placeholder="${ph}" step="${opts.step || 1}" ${opts.min != null ? `min="${opts.min}"` : ''} ${opts.max != null ? `max="${opts.max}"` : ''} aria-label="${opts.aria || prop}"></label>`;
}

function commonValue(nodes, get) {
  if (!nodes.length) return null;
  const first = get(nodes[0]);
  return nodes.every((n) => get(n) === first) ? first : 'mixte';
}

function colorRow(prop, hex, aria) {
  const safe = /^#[0-9a-f]{6}$/i.test(hex || '') ? hex : '#000000';
  const display = hex === 'mixte' ? '' : (hex || '').replace('#', '').toUpperCase();
  return `<div class="color-row">
    <span class="swatch" style="background:${hex === 'mixte' ? 'linear-gradient(135deg,#888 50%,#333 50%)' : safe}">
      <input type="color" data-prop="${prop}" value="${hex === 'mixte' ? '#888888' : safe}" aria-label="${aria}">
    </span>
    <input class="hex" type="text" data-prop="${prop}:hex" value="${display}" placeholder="${hex === 'mixte' ? 'Mixte' : ''}" maxlength="7" spellcheck="false" aria-label="${aria} (hexadécimal)">
  </div>`;
}

FC.refreshProps = function () {
  const el = document.getElementById('props');
  const nodes = FC.selectedNodes();

  if (!nodes.length) {
    const page = FC.page();
    el.innerHTML = `
      <div class="prop-section">
        <h3>Page</h3>
        ${colorRow('pageBg', page.background || '#1e1e1e', 'Couleur de fond de la page')}
      </div>
      <div class="empty-props">Sélectionnez un objet sur le canevas pour afficher ses propriétés.</div>`;
    return;
  }

  const allText = nodes.every((n) => n.type === 'text');
  const anyRadius = nodes.some((n) => n.type === 'rect' || n.type === 'frame');
  const anyLine = nodes.some((n) => n.type === 'line');
  const fillable = nodes.filter((n) => n.type !== 'line');

  const cx = commonValue(nodes, (n) => n.x);
  const cy = commonValue(nodes, (n) => n.y);
  const cw = commonValue(nodes, (n) => n.w);
  const chh = commonValue(nodes, (n) => n.h);
  const crot = commonValue(nodes, (n) => n.rotation || 0);
  const crad = commonValue(nodes.filter((n) => n.type === 'rect' || n.type === 'frame'), (n) => n.radius || 0);
  const cop = commonValue(nodes, (n) => Math.round((n.opacity == null ? 1 : n.opacity) * 100));
  const cfill = commonValue(fillable, (n) => n.fill);
  const cstroke = commonValue(nodes, (n) => n.stroke);
  const csw = commonValue(nodes, (n) => n.strokeWeight || 1);

  let html = `
    <div class="prop-section">
      <div class="align-row" role="toolbar" aria-label="Alignement">
        <button class="icon-btn" data-align="left" data-tip="Aligner à gauche"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M2.5 1v12" stroke="currentColor"/><rect x="4.5" y="3.5" width="7" height="3" fill="currentColor"/><rect x="4.5" y="8.5" width="4" height="3" fill="currentColor"/></svg></button>
        <button class="icon-btn" data-align="hcenter" data-tip="Centrer horizontalement"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M7 1v12" stroke="currentColor"/><rect x="3" y="3.5" width="8" height="3" fill="currentColor"/><rect x="4.5" y="8.5" width="5" height="3" fill="currentColor"/></svg></button>
        <button class="icon-btn" data-align="right" data-tip="Aligner à droite"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M11.5 1v12" stroke="currentColor"/><rect x="2.5" y="3.5" width="7" height="3" fill="currentColor"/><rect x="5.5" y="8.5" width="4" height="3" fill="currentColor"/></svg></button>
        <button class="icon-btn" data-align="top" data-tip="Aligner en haut"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M1 2.5h12" stroke="currentColor"/><rect x="3.5" y="4.5" width="3" height="7" fill="currentColor"/><rect x="8.5" y="4.5" width="3" height="4" fill="currentColor"/></svg></button>
        <button class="icon-btn" data-align="vcenter" data-tip="Centrer verticalement"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M1 7h12" stroke="currentColor"/><rect x="3.5" y="3" width="3" height="8" fill="currentColor"/><rect x="8.5" y="4.5" width="3" height="5" fill="currentColor"/></svg></button>
        <button class="icon-btn" data-align="bottom" data-tip="Aligner en bas"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M1 11.5h12" stroke="currentColor"/><rect x="3.5" y="2.5" width="3" height="7" fill="currentColor"/><rect x="8.5" y="5.5" width="3" height="4" fill="currentColor"/></svg></button>
      </div>
    </div>
    <div class="prop-section">
      <h3>Position</h3>
      <div class="prop-grid">
        ${numField('X', 'x', cx, { aria: 'Position X' })}
        ${numField('Y', 'y', cy, { aria: 'Position Y' })}
        ${numField('L', 'w', cw, { aria: 'Largeur' })}
        ${numField('H', 'h', chh, { aria: 'Hauteur' })}
        ${numField('⟲', 'rotation', crot, { aria: 'Rotation en degrés' })}
        ${anyRadius ? numField('⌒', 'radius', crad, { min: 0, aria: 'Rayon des angles' }) : ''}
      </div>
    </div>
    <div class="prop-section">
      <h3>Calque</h3>
      <div class="prop-grid">
        ${numField('%', 'opacityPct', cop, { min: 0, max: 100, aria: 'Opacité en pourcentage' })}
      </div>
    </div>`;

  if (fillable.length) {
    html += `
    <div class="prop-section">
      <h3>Remplissage
        ${cfill == null ? '<button class="icon-btn" data-action="add-fill" aria-label="Ajouter un remplissage">＋</button>' : '<button class="icon-btn" data-action="remove-fill" aria-label="Retirer le remplissage">−</button>'}
      </h3>
      ${cfill != null ? colorRow('fill', cfill, 'Couleur de remplissage') : '<div class="empty-props" style="padding:0">Aucun remplissage</div>'}
    </div>`;
  }

  html += `
    <div class="prop-section">
      <h3>Contour
        ${cstroke == null && !anyLine ? '<button class="icon-btn" data-action="add-stroke" aria-label="Ajouter un contour">＋</button>' : ''}
        ${cstroke != null && !anyLine ? '<button class="icon-btn" data-action="remove-stroke" aria-label="Retirer le contour">−</button>' : ''}
      </h3>
      ${cstroke != null
        ? colorRow('stroke', cstroke, 'Couleur du contour') + `<div class="prop-grid" style="margin-top:6px">${numField('Ép.', 'strokeWeight', csw, { min: 0, step: 0.5, aria: 'Épaisseur du contour' })}</div>`
        : '<div class="empty-props" style="padding:0">Aucun contour</div>'}
    </div>`;

  if (allText) {
    const cfs = commonValue(nodes, (n) => n.fontSize);
    const cfw = commonValue(nodes, (n) => n.fontWeight);
    const cta = commonValue(nodes, (n) => n.textAlign);
    html += `
    <div class="prop-section">
      <h3>Texte</h3>
      <div class="prop-grid">
        ${numField('T', 'fontSize', cfs, { min: 1, aria: 'Taille de police' })}
        <select class="prop-select" data-prop="fontWeight" aria-label="Graisse de police">
          ${[['400', 'Regular'], ['500', 'Medium'], ['600', 'Semi Bold'], ['700', 'Bold']]
            .map(([v, l]) => `<option value="${v}" ${String(cfw) === v ? 'selected' : ''}>${l}</option>`).join('')}
          ${cfw === 'mixte' ? '<option selected disabled>Mixte</option>' : ''}
        </select>
      </div>
      <div class="seg-row" style="margin-top:8px" role="toolbar" aria-label="Alignement du texte">
        <button data-prop-btn="textAlign" data-value="left" aria-pressed="${cta === 'left'}" aria-label="Aligner le texte à gauche"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M1 2.5h10M1 6h6M1 9.5h8" stroke="currentColor"/></svg></button>
        <button data-prop-btn="textAlign" data-value="center" aria-pressed="${cta === 'center'}" aria-label="Centrer le texte"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M1 2.5h10M3 6h6M2 9.5h8" stroke="currentColor"/></svg></button>
        <button data-prop-btn="textAlign" data-value="right" aria-pressed="${cta === 'right'}" aria-label="Aligner le texte à droite"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M1 2.5h10M5 6h6M3 9.5h8" stroke="currentColor"/></svg></button>
      </div>
    </div>`;
  }

  html += `
    <div class="prop-section">
      <h3>Export</h3>
      <div class="export-row">
        <select class="prop-select" id="export-scale" aria-label="Échelle d'export">
          <option value="1">1x</option>
          <option value="2" selected>2x</option>
          <option value="3">3x</option>
        </select>
        <button class="btn-secondary" data-action="export">Exporter PNG</button>
      </div>
    </div>`;

  el.innerHTML = html;
};

function onPropChange(e) {
  const input = e.target;
  const prop = input.dataset.prop;
  if (!prop) return;
  const nodes = FC.selectedNodes();

  if (prop === 'pageBg') {
    FC.page().background = input.value;
    FC.commit();
    FC.requestRender();
    return;
  }
  if (prop === 'pageBg:hex') {
    const hex = normHex(input.value);
    if (hex) { FC.page().background = hex; FC.commit(); FC.requestRender(); }
    FC.refreshProps();
    return;
  }

  const apply = (fn) => {
    nodes.forEach(fn);
    FC.commit();
    FC.requestRender();
    FC.refreshProps();
    FC.renderLayers();
  };

  if (prop.endsWith(':hex')) {
    const base = prop.split(':')[0];
    const hex = normHex(input.value);
    if (hex) apply((n) => { if (base !== 'fill' || n.type !== 'line') n[base] = hex; });
    else FC.refreshProps();
    return;
  }

  switch (prop) {
    case 'fill': apply((n) => { if (n.type !== 'line') n.fill = input.value; }); break;
    case 'stroke': apply((n) => { n.stroke = input.value; }); break;
    case 'opacityPct': {
      const v = FC.clamp(parseFloat(input.value) || 0, 0, 100);
      apply((n) => { n.opacity = v / 100; });
      break;
    }
    case 'fontWeight': apply((n) => { if (n.type === 'text') { n.fontWeight = parseInt(input.value, 10); FC.autosizeText(n); } }); break;
    case 'fontSize': {
      const v = Math.max(1, parseFloat(input.value) || 16);
      apply((n) => { if (n.type === 'text') { n.fontSize = v; FC.autosizeText(n); } });
      break;
    }
    case 'x': case 'y': case 'w': case 'h': case 'rotation': case 'radius': case 'strokeWeight': {
      const v = parseFloat(input.value);
      if (!isFinite(v)) { FC.refreshProps(); return; }
      apply((n) => {
        if (prop === 'radius' && n.type !== 'rect' && n.type !== 'frame') return;
        if ((prop === 'w' || prop === 'h') && n.type !== 'line' && v < 0) return;
        n[prop] = prop === 'strokeWeight' ? Math.max(0, v) : v;
      });
      break;
    }
  }
}

function onPropClick(e) {
  const alignBtn = e.target.closest('[data-align]');
  if (alignBtn) { FC.alignSelection(alignBtn.dataset.align); return; }

  const propBtn = e.target.closest('[data-prop-btn]');
  if (propBtn) {
    const prop = propBtn.dataset.propBtn, value = propBtn.dataset.value;
    FC.selectedNodes().forEach((n) => { if (n.type === 'text') n[prop] = value; });
    FC.commit();
    FC.requestRender();
    FC.refreshProps();
    return;
  }

  const action = e.target.closest('[data-action]');
  if (!action) return;
  const nodes = FC.selectedNodes();
  switch (action.dataset.action) {
    case 'add-fill': nodes.forEach((n) => { if (n.type !== 'line') n.fill = '#d9d9d9'; }); break;
    case 'remove-fill': nodes.forEach((n) => { if (n.type !== 'line') n.fill = null; }); break;
    case 'add-stroke': nodes.forEach((n) => { n.stroke = '#000000'; n.strokeWeight = n.strokeWeight || 1; }); break;
    case 'remove-stroke': nodes.forEach((n) => { if (n.type !== 'line') n.stroke = null; }); break;
    case 'export': {
      const scale = parseInt(document.getElementById('export-scale').value, 10) || 2;
      FC.exportPNG(nodes, scale);
      return;
    }
  }
  FC.commit();
  FC.requestRender();
  FC.refreshProps();
}

function normHex(v) {
  v = String(v || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(v)) v = v.split('').map((c) => c + c).join('');
  return /^[0-9a-f]{6}$/i.test(v) ? '#' + v.toLowerCase() : null;
}

/* ── Alignement ── */

FC.alignSelection = function (kind) {
  const nodes = FC.selectedNodes();
  if (!nodes.length) return;

  let target;
  if (nodes.length > 1) {
    target = FC.selectionBBox(nodes);
  } else {
    const f = FC.find(nodes[0].id);
    target = f && f.parent ? FC.nodeBBox(f.parent) : null;
    if (!target) return;
  }

  for (const n of nodes) {
    const b = FC.nodeBBox(n);
    const offX = n.x - b.x, offY = n.y - b.y;
    switch (kind) {
      case 'left': n.x = target.x + offX; break;
      case 'hcenter': n.x = target.x + (target.w - b.w) / 2 + offX; break;
      case 'right': n.x = target.x + target.w - b.w + offX; break;
      case 'top': n.y = target.y + offY; break;
      case 'vcenter': n.y = target.y + (target.h - b.h) / 2 + offY; break;
      case 'bottom': n.y = target.y + target.h - b.h + offY; break;
    }
  }
  FC.commit();
  FC.requestRender();
  FC.refreshProps();
};

/* ── Export ── */

FC.exportPNG = function (nodes, scale = 2) {
  if (!nodes || !nodes.length) { alert('Rien à exporter.'); return; }
  const b = FC.selectionBBox(nodes);
  if (!b || !b.w || !b.h) { alert('Rien à exporter.'); return; }

  const pad = 0;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round((b.w + pad * 2) * scale));
  canvas.height = Math.max(1, Math.round((b.h + pad * 2) * scale));
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, (-b.x + pad) * scale, (-b.y + pad) * scale);
  for (const n of nodes) FC.drawShape(ctx, n);

  canvas.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const name = nodes.length === 1 ? nodes[0].name : FC.state.doc.name;
    a.download = `${name.replace(/[^\wÀ-ɏ -]+/g, '').trim() || 'export'}@${scale}x.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
};

FC.downloadJSON = function () {
  const blob = new Blob([JSON.stringify(FC.state.doc, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${FC.state.doc.name.replace(/[^\wÀ-ɏ -]+/g, '').trim() || 'document'}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
