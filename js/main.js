'use strict';

/* Point d'entrée : initialisation, mesure des textes, vue initiale. */

window.addEventListener('DOMContentLoaded', () => {
  FC.initState();
  FC.initRenderer(document.getElementById('canvas'));
  FC.initUI();
  FC.initInteractions();

  /* Les textes du document d'exemple sont créés sans dimensions :
     on les mesure une fois le contexte canvas disponible. */
  const measureAll = () => {
    for (const page of FC.state.doc.pages) {
      FC.walk((n) => { if (n.type === 'text' && (!n.w || !n.h)) FC.autosizeText(n); }, page.children);
    }
    FC.requestRender();
  };
  measureAll();

  /* L'ajustement initial attend que la mise en page soit calculée,
     sinon le canvas a encore sa taille par défaut (300×150). */
  if (!FC.loadedViewport) {
    requestAnimationFrame(() => requestAnimationFrame(() => FC.zoomToFit(FC.contentBBox())));
  }

  FC.commit();
  FC.refreshUI();
  FC.updateZoomLabel();
  FC.syncTitle();
  FC.requestRender();

  /* Re-mesure après le chargement de la police Inter (les largeurs changent). */
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(measureAll);
  }
});
