/* A small PDF writer: A4 pages with text (Helvetica), lines, boxes, a JPEG image and web links.
   Enough for job sheets, without loading anything from the internet. Coordinates are from the top left, in points. */
const PDFW = (() => {
  const W = { // Helvetica and Helvetica-Bold widths for characters 32-126, per 1000 units
    r: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584],
    b: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584]
  };
  const WIN = { '–': 0x96, '—': 0x97, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '€': 0x80, '×': 0xd7, '·': 0xb7 };
  const code = ch => { const c = ch.charCodeAt(0); if (c >= 32 && c < 127) return c; if (WIN[ch]) return WIN[ch]; if (c >= 160 && c <= 255) return c; return 63; };
  const width = (s, size, bold) => { let w = 0; for (const ch of String(s)) { const c = code(ch); w += c >= 32 && c < 127 ? W[bold ? 'b' : 'r'][c - 32] : 556; } return w * size / 1000; };
  const pstr = s => { let o = '('; for (const ch of String(s)) { const c = code(ch); if (c === 40 || c === 41 || c === 92) o += '\\' + String.fromCharCode(c); else if (c < 127) o += String.fromCharCode(c); else o += '\\' + c.toString(8).padStart(3, '0'); } return o + ')'; };
  const rgb = h => { h = (h || '#000000').replace('#', ''); return [0, 2, 4].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' '); };
  const n = v => (Math.round(v * 100) / 100).toString();

  function create() {
    const PW = 595.28, PH = 841.89, pages = [], imgs = []; let cur = null;
    const D = {
      W: PW, H: PH,
      page() { cur = { ops: [], links: [] }; pages.push(cur); return D; },
      count: () => pages.length,
      goto(i) { cur = pages[i]; return D; },
      text(x, y, s, o) { o = o || {}; const size = o.size || 10; cur.ops.push('BT /' + (o.bold ? 'F2' : 'F1') + ' ' + n(size) + ' Tf ' + rgb(o.color) + ' rg ' + n(x) + ' ' + n(PH - y - size * 0.8) + ' Td ' + pstr(s) + ' Tj ET'); if (o.underline) D.line(x, y + size * 0.98, x + width(s, size, o.bold), y + size * 0.98, { w: 0.6, color: o.color }); return width(s, size, o.bold); },
      line(x1, y1, x2, y2, o) { o = o || {}; cur.ops.push(n(o.w || 0.5) + ' w ' + rgb(o.color || '#c9ccd8') + ' RG ' + n(x1) + ' ' + n(PH - y1) + ' m ' + n(x2) + ' ' + n(PH - y2) + ' l S'); },
      rect(x, y, w, h, o) { o = o || {}; const r = n(x) + ' ' + n(PH - y - h) + ' ' + n(w) + ' ' + n(h) + ' re'; if (o.fill) cur.ops.push(rgb(o.fill) + ' rg ' + r + ' f'); if (o.stroke) cur.ops.push(n(o.w || 0.6) + ' w ' + rgb(o.stroke) + ' RG ' + r + ' S'); },
      circle(cx, cy, r, o) { o = o || {}; const k = 0.5523 * r, Y = PH - cy; cur.ops.push(rgb(o.fill || '#000') + ' rg ' + [n(cx + r), n(Y), 'm', n(cx + r), n(Y + k), n(cx + k), n(Y + r), n(cx), n(Y + r), 'c', n(cx - k), n(Y + r), n(cx - r), n(Y + k), n(cx - r), n(Y), 'c', n(cx - r), n(Y - k), n(cx - k), n(Y - r), n(cx), n(Y - r), 'c', n(cx + k), n(Y - r), n(cx + r), n(Y - k), n(cx + r), n(Y), 'c', 'f'].join(' ')); },
      link(x, y, w, h, url) { cur.links.push([n(x), n(PH - y - h), n(x + w), n(PH - y), url]); },
      // image: {bytes (JPEG), w, h} in pixels; drawn at x, y with width dw
      image(im, x, y, dw) { let k = imgs.indexOf(im); if (k < 0) { imgs.push(im); k = imgs.length - 1; } const dh = dw * im.h / im.w; cur.ops.push('q ' + n(dw) + ' 0 0 ' + n(dh) + ' ' + n(x) + ' ' + n(PH - y - dh) + ' cm /Im' + (k + 1) + ' Do Q'); return dh; },
      poly(pts, o) { o = o || {}; if (pts.length < 2) return; cur.ops.push(n(o.w || 1) + ' w 1 J 1 j ' + rgb(o.color || '#000') + ' RG ' + (o.dash ? '[' + o.dash.join(' ') + '] 0 d ' : '') + pts.map((p, i) => n(p[0]) + ' ' + n(PH - p[1]) + (i ? ' l' : ' m')).join(' ') + ' S' + (o.dash ? ' [] 0 d' : '')); },
      circleS(cx, cy, r, o) { o = o || {}; const k = 0.5523 * r, Y = PH - cy; cur.ops.push(n(o.w || 1) + ' w ' + rgb(o.fill || '#fff') + ' rg ' + rgb(o.stroke || '#000') + ' RG ' + [n(cx + r), n(Y), 'm', n(cx + r), n(Y + k), n(cx + k), n(Y + r), n(cx), n(Y + r), 'c', n(cx - k), n(Y + r), n(cx - r), n(Y + k), n(cx - r), n(Y), 'c', n(cx - r), n(Y - k), n(cx - k), n(Y - r), n(cx), n(Y - r), 'c', n(cx + k), n(Y - r), n(cx + r), n(Y - k), n(cx + r), n(Y), 'c', 'B'].join(' ')); },
      width,
      // Split text into lines that fit a width
      wrap(s, size, maxW, bold) { const out = []; for (const para of String(s).split('\n')) { let line = ''; for (const w of para.split(/\s+/)) { const t = line ? line + ' ' + w : w; if (width(t, size, bold) <= maxW || !line) line = t; else { out.push(line); line = w; } } out.push(line); } return out; },
      bytes() {
        const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
        const add = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
        const obj = (i, body) => { offs[i] = len; add(i + ' 0 obj\n'); if (Array.isArray(body)) body.forEach(add); else add(body); add('\nendobj\n'); };
        add('%PDF-1.4\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10]));
        // 1 catalog, 2 pages, 3 F1, 4 F2, then the images, then for each page: the page and its content
        const first = 5 + imgs.length, ids = pages.map((_, i) => first + i * 2);
        const xo = imgs.length ? ' /XObject << ' + imgs.map((_, k) => '/Im' + (k + 1) + ' ' + (5 + k) + ' 0 R').join(' ') + ' >>' : '';
        obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
        obj(2, '<< /Type /Pages /Kids [' + ids.map(i => i + ' 0 R').join(' ') + '] /Count ' + pages.length + ' >>');
        obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
        obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
        imgs.forEach((img, k) => obj(5 + k, ['<< /Type /XObject /Subtype /Image /Width ' + img.w + ' /Height ' + img.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + img.bytes.length + ' >>\nstream\n', img.bytes, '\nendstream']));
        pages.forEach((p, i) => {
          const s = p.ops.join('\n'), annots = p.links.map(l => '<< /Type /Annot /Subtype /Link /Rect [' + l.slice(0, 4).join(' ') + '] /Border [0 0 0] /A << /S /URI /URI ' + pstr(l[4]) + ' >> >>');
          obj(ids[i], '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + n(PW) + ' ' + n(PH) + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>' + xo + ' >> /Contents ' + (ids[i] + 1) + ' 0 R' + (annots.length ? ' /Annots [' + annots.join(' ') + ']' : '') + ' >>');
          obj(ids[i] + 1, '<< /Length ' + enc.encode(s).length + ' >>\nstream\n' + s + '\nendstream');
        });
        const total = first + pages.length * 2, xref = len;
        add('xref\n0 ' + total + '\n0000000000 65535 f \n');
        for (let i = 1; i < total; i++) add(String(offs[i] || 0).padStart(10, '0') + ' 00000 n \n');
        add('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
        const out = new Uint8Array(len); let o = 0; for (const b of parts) { out.set(b, o); o += b.length; }
        return out;
      }
    };
    return D;
  }
  // The logo in the app bar, as a JPEG on white, for the top of each page
  async function logo() {
    const el = document.querySelector('.appbar .logo'); if (!el) return null;
    if (!el.complete) await new Promise(r => { el.onload = r; el.onerror = r; });
    if (!el.naturalWidth) return null;
    const w = Math.min(600, el.naturalWidth), h = Math.round(w * el.naturalHeight / el.naturalWidth), c = document.createElement('canvas');
    c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(el, 0, 0, w, h);
    try { return jpeg(c, 0.92); } catch (e) { return null; }
  }
  function jpeg(c, q) { const bin = atob(c.toDataURL('image/jpeg', q).split(',')[1]), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return { bytes, w: c.width, h: c.height }; }
  return { create, logo, jpeg };
})();

/* Map pictures for PDFs: the street map (OpenFreeMap) drawn off screen, or a plain map with towns when that can't load.
   Returns where each point lands, so runs and numbered stops are drawn on top as sharp lines. */
const PDFMAP = (() => {
  let M = null, box = null, dead = false;
  const wait = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  async function start() {
    if (M) return M; if (dead) return null;
    try {
      if (!(await MiniMap.lib())) { dead = true; return null; }
      box = document.createElement('div'); box.setAttribute('aria-hidden', 'true');
      box.style.cssText = 'position:fixed;left:-4000px;top:0;width:1000px;height:600px;pointer-events:none';
      document.body.append(box);
      const m = new maplibregl.Map({ container: box, style: 'https://tiles.openfreemap.org/styles/positron', interactive: false, preserveDrawingBuffer: true, attributionControl: false, fadeDuration: 0, pixelRatio: 1.6, center: [REGION.mid[1], REGION.mid[0]], zoom: 7 });
      await wait(new Promise(res => m.once('load', res)), 15000); // a tile that fails to load doesn't stop the picture
      M = m; return M;
    } catch (e) { dead = true; stop(); return null; }
  }
  function stop() { try { if (M) M.remove(); } catch (e) {} M = null; if (box) box.remove(); box = null; dead = false; } // try again next time
  // pts: [[lat, lon]], picture wPx × hPx
  async function shot(pts, wPx, hPx) {
    const m = await start(); if (!m) return null;
    try {
      box.style.width = wPx + 'px'; box.style.height = hPx + 'px'; m.resize();
      const b = new maplibregl.LngLatBounds(); pts.forEach(([la, lo]) => b.extend([lo, la]));
      const idle = new Promise(res => m.once('idle', res));
      m.fitBounds(b, { padding: 70, maxZoom: 13, duration: 0 }); m.triggerRepaint();
      await wait(idle, 15000).catch(() => {});
      const img = PDFW.jpeg(m.getCanvas(), 0.8);
      const proj = ([la, lo]) => { const p = m.project([lo, la]); return [p.x / wPx, p.y / hPx]; };
      return { img, proj, credit: 'Map: \u00a9 OpenFreeMap, \u00a9 OpenMapTiles, \u00a9 OpenStreetMap contributors' };
    } catch (e) { return null; }
  }
  // A plain map: fits the points into a box of the given shape (width / height), with nearby towns for reference.
  function plain(pts, aspect) {
    let la0 = Math.min(...pts.map(p => p[0])), la1 = Math.max(...pts.map(p => p[0])), lo0 = Math.min(...pts.map(p => p[1])), lo1 = Math.max(...pts.map(p => p[1]));
    const kx = Math.cos((la0 + la1) / 2 * Math.PI / 180);
    let w = Math.max((lo1 - lo0) * kx, 0.04), h = Math.max(la1 - la0, 0.04);
    w *= 1.3; h *= 1.3;
    if (w / h > aspect) h = w / aspect; else w = h * aspect;
    const cx = (lo0 + lo1) / 2, cy = (la0 + la1) / 2;
    const proj = ([la, lo]) => [0.5 + (lo - cx) * kx / w, 0.5 - (la - cy) / h];
    const towns = (typeof TOWNS !== 'undefined' ? TOWNS : []).filter(t => { const [fx, fy] = proj([t[1], t[2]]); return fx > 0.02 && fx < 0.9 && fy > 0.04 && fy < 0.97; });
    return { proj, towns };
  }
  return { shot, plain, stop };
})();
