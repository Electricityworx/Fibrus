/* The page tabs in the app bar: Orders, Surveys, Build work, Install forecast, Time off.
   Each tab is a pane; the address bar keeps the tab (#surveys) so a refresh or a bookmark lands on it.
   A section link inside Orders (#crews, #mapsec...) opens Orders and scrolls to that section. */
(() => {
  const TABS = ['orders', 'surveys', 'build', 'forecast', 'timeoff'];
  const panes = [...document.querySelectorAll('.tabpane[data-pane]')];
  const links = [...document.querySelectorAll('.tabs a[data-tab]')];
  let cur = '';

  function show(tab, opts) {
    opts = opts || {};
    if (!TABS.includes(tab)) tab = 'orders';
    const changed = tab !== cur;
    panes.forEach(p => { p.hidden = p.dataset.pane !== tab; });
    links.forEach(a => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.body.dataset.tab = tab;
    cur = tab;
    LS.set('ew.tab', tab);
    if (changed) {
      if (!opts.keepScroll) window.scrollTo(0, 0);
      window.dispatchEvent(new CustomEvent('tabshown', { detail: tab }));
      window.dispatchEvent(new Event('resize'));
    }
  }

  function fromHash(first) {
    const h = decodeURIComponent(location.hash.slice(1));
    if (TABS.includes(h)) { show(h); return; }
    const el = h && document.getElementById(h);
    const pane = el && el.closest('.tabpane[data-pane]');
    if (pane) {
      show(pane.dataset.pane, { keepScroll: true });
      requestAnimationFrame(() => el.scrollIntoView({ behavior: first ? 'auto' : 'smooth', block: 'start' }));
      return;
    }
    if (first) show(LS.get('ew.tab', 'orders'));
  }

  window.addEventListener('hashchange', () => fromHash(false));
  // Clicking the tab you're already on goes back to the top of it.
  links.forEach(a => a.addEventListener('click', e => {
    if (a.dataset.tab === cur && location.hash === '#' + cur) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }));
  // Anything that scrolls to a section in another pane (home screen steps, notes) opens that pane first.
  const sv = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (o) {
    const p = this.closest && this.closest('.tabpane[data-pane]');
    if (p && p.hidden) { show(p.dataset.pane, { keepScroll: true }); if (location.hash.slice(1) !== p.dataset.pane) history.replaceState(null, '', '#' + p.dataset.pane); }
    return sv.call(this, o);
  };
  fromHash(true);
  window.TABS = { show: t => { location.hash = '#' + t; }, current: () => cur };
})();
