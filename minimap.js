/* A small map for the Surveys and Build work pages: coloured dots on the street map,
   or on a simple town map when the street map can't load (for example, a blocked network). */
const MiniMap = (() => {
  let lib = null;
  function loadLib() {
    if (window.maplibregl) return Promise.resolve(true);
    if (lib) return lib;
    lib = new Promise(res => {
      const V = '4.7.1';
      if (!document.querySelector('link[href*="maplibre-gl@"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://unpkg.com/maplibre-gl@' + V + '/dist/maplibre-gl.css'; document.head.append(l); }
      // Always add our own script tag: if the Orders map's copy already failed, we'd never hear about it.
      const sc = document.createElement('script'); sc.dataset.mm = '1';
      sc.src = 'https://unpkg.com/maplibre-gl@' + V + '/dist/maplibre-gl.js'; document.head.append(sc);
      let t = 0; const iv = setInterval(() => { t += 250; if (window.maplibregl) { clearInterval(iv); res(true); } else if (t > 12000) { clearInterval(iv); res(false); } }, 250);
      sc.addEventListener('error', () => { clearInterval(iv); res(false); });
    });
    return lib;
  }

  function create(el, onPick) {
    const I = { el, pts: [], routes: [], map: null, mode: '', ready: false, onPick };
    const visible = () => el.offsetWidth > 0 && el.offsetHeight > 0;

    function fc() {
      return { type: 'FeatureCollection', features: I.pts.map((p, i) => [p, i]).filter(([p]) => isFinite(p.lat) && isFinite(p.lon)).map(([p, i]) => ({ type: 'Feature', id: i, properties: { i, color: p.color, home: p.home ? 1 : 0 }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } })) };
    }
    // Planned runs: one line per person, from home through each stop and back.
    function fcRoutes() {
      return { type: 'FeatureCollection', features: (I.routes || []).filter(r => r.line && r.line.length > 1).map(r => ({ type: 'Feature', properties: { color: r.color }, geometry: { type: 'LineString', coordinates: r.line.map(([la, lo]) => [lo, la]) } })) };
    }
    function fitAll() {
      const g = I.pts.filter(p => isFinite(p.lat) && isFinite(p.lon)); if (!g.length || !I.map) return;
      const b = new maplibregl.LngLatBounds(); g.forEach(p => b.extend([p.lon, p.lat]));
      I.map.fitBounds(b, { padding: 48, maxZoom: 12, duration: 0 });
    }
    function startLib() {
      I.mode = 'lib';
      const m = new maplibregl.Map({ container: el, style: 'https://tiles.openfreemap.org/styles/positron', center: [REGION.mid[1], REGION.mid[0]], zoom: 7, attributionControl: { compact: true }, fadeDuration: 0 });
      I.map = m;
      m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      const to = setTimeout(() => { if (!I.ready) fallback(); }, 12000);
      m.on('error', () => { if (!I.ready) { clearTimeout(to); fallback(); } });
      m.on('load', () => {
        clearTimeout(to); I.ready = true;
        m.addSource('routes', { type: 'geojson', data: fcRoutes() });
        m.addLayer({ id: 'routes', type: 'line', source: 'routes', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': 0.75 } });
        m.addSource('pts', { type: 'geojson', data: fc() });
        m.addLayer({ id: 'pts', type: 'circle', source: 'pts', paint: { 'circle-radius': ['case', ['==', ['get', 'home'], 1], 6, ['interpolate', ['linear'], ['zoom'], 6, 4.5, 12, 8]], 'circle-color': ['case', ['==', ['get', 'home'], 1], '#ffffff', ['get', 'color']], 'circle-stroke-width': ['case', ['==', ['get', 'home'], 1], 3, 1.5], 'circle-stroke-color': ['case', ['==', ['get', 'home'], 1], ['get', 'color'], '#ffffff'] } });
        m.on('mouseenter', 'pts', () => { m.getCanvas().style.cursor = 'pointer'; });
        m.on('mouseleave', 'pts', () => { m.getCanvas().style.cursor = ''; });
        m.on('click', 'pts', e => {
          const f = e.features && e.features[0]; if (!f) return; const p = I.pts[f.properties.i]; if (!p) return;
          new maplibregl.Popup({ closeButton: true, maxWidth: '300px' }).setLngLat(f.geometry.coordinates).setHTML(p.html).addTo(m);
          if (I.onPick && !p.home) I.onPick(f.properties.i);
        });
        fitAll();
      });
    }
    function fallback() {
      I.mode = 'svg'; if (I.map) { try { I.map.remove(); } catch (e) {} I.map = null; }
      el.innerHTML = ''; drawSvg();
    }
    function drawSvg() {
      const w = el.clientWidth || 800, h = el.clientHeight || 360;
      const g = I.pts.filter(p => isFinite(p.lat) && isFinite(p.lon));
      const { lat0, lat1, lon0, lon1 } = REGION.bounds;
      const kx = Math.cos((lat0 + lat1) / 2 * Math.PI / 180), s = Math.min((w - 40) / ((lon1 - lon0) * kx), (h - 40) / (lat1 - lat0));
      const ox = (w - (lon1 - lon0) * kx * s) / 2, oy = (h - (lat1 - lat0) * s) / 2;
      const P = (lat, lon) => [ox + (lon - lon0) * kx * s, oy + (lat1 - lat) * s];
      let o = '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="100%" role="img" aria-label="Map of the jobs on this page">';
      for (const [n, la, lo, r] of (typeof TOWNS !== 'undefined' ? TOWNS : [])) { if (r > 2) continue; const [x, y] = P(la, lo); o += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="1.6" fill="currentColor" opacity=".35"/><text x="' + (x + 4).toFixed(1) + '" y="' + (y + 3).toFixed(1) + '" font-size="11" fill="currentColor" opacity=".55">' + esc(n) + '</text>'; }
      (I.routes || []).forEach(r => { if (r.line && r.line.length > 1) o += '<polyline points="' + r.line.map(([la, lo]) => P(la, lo).map(v => v.toFixed(1)).join(',')).join(' ') + '" fill="none" stroke="' + r.color + '" stroke-width="2.5" stroke-opacity=".75" stroke-linejoin="round"/>'; });
      g.forEach(p => { const [x, y] = P(p.lat, p.lon); o += p.home ? '<rect x="' + (x - 5).toFixed(1) + '" y="' + (y - 5).toFixed(1) + '" width="10" height="10" fill="#fff" stroke="' + p.color + '" stroke-width="2.5"><title>' + esc(p.title || '') + '</title></rect>' : '<circle class="mm-pt" data-i="' + I.pts.indexOf(p) + '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="5.5" fill="' + p.color + '" stroke="#fff" stroke-width="1.5"><title>' + esc(p.title || '') + '</title></circle>'; });
      el.innerHTML = o + '</svg><p class="mm-note">The street map couldn\'t load here, so towns are shown for reference.</p>';
      el.querySelectorAll('.mm-pt').forEach(c => c.addEventListener('click', () => { if (I.onPick) I.onPick(+c.dataset.i); }));
    }
    I.set = (pts, routes) => {
      I.pts = pts || []; I.routes = routes || [];
      if (!visible()) { I.pending = true; return; }
      I.pending = false;
      if (I.mode === 'lib') { if (I.ready) { I.map.getSource('routes').setData(fcRoutes()); I.map.getSource('pts').setData(fc()); fitAll(); } return; }
      if (I.mode === 'svg') { drawSvg(); return; }
      I.mode = 'loading';
      loadLib().then(ok => { if (ok) startLib(); else fallback(); });
    };
    I.shown = () => {
      if (!visible()) return;
      if (I.pending) I.set(I.pts, I.routes);
      else if (I.mode === 'lib' && I.map) { I.map.resize(); }
      else if (I.mode === 'svg') drawSvg();
    };
    I.focus = i => {
      const p = I.pts[i]; if (!p) return;
      if (I.mode === 'lib' && I.ready) { I.map.flyTo({ center: [p.lon, p.lat], zoom: Math.max(I.map.getZoom(), 12), duration: 600 }); new maplibregl.Popup({ maxWidth: '300px' }).setLngLat([p.lon, p.lat]).setHTML(p.html).addTo(I.map); }
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    window.addEventListener('tabshown', () => I.shown());
    window.addEventListener('resize', () => { if (I.mode === 'svg' && visible()) drawSvg(); });
    return I;
  }
  return { create, lib: loadLib };
})();

// Colours used for status on the Surveys and Build work pages (dots, pills and the legend).
const STATUS_COL = { over: '#D7261E', today: '#E8890C', soon: '#C9A400', ok: '#2E9E8F', done: '#8A90A6' };
