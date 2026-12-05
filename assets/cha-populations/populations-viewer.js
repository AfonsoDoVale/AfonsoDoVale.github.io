(function () {
  'use strict';

  const DATA = window.CHA_POP_DATA;
  if (!DATA) return;

  const popByKey = Object.create(null);
  for (const p of DATA.populations) popByKey[p.key] = p;

  const srcById = Object.create(null);
  for (const s of DATA.sources) srcById[s.id] = s;

  // ---------- Helpers ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const fmtSigned = (v, d = 2) => (v == null || !Number.isFinite(v)) ? '—' : (v >= 0 ? `+${v.toFixed(d)}` : `−${Math.abs(v).toFixed(d)}`);
  const fmtNum = (v, d = 2) => (v == null || !Number.isFinite(v)) ? '—' : (v < 0 ? `−${Math.abs(v).toFixed(d)}` : v.toFixed(d));

  function vizierRowUrl(tableId, ra, dec) {
    const sign = dec >= 0 ? '+' : '-';
    const c = `${ra.toFixed(5)}${sign}${Math.abs(dec).toFixed(5)}`;
    return `https://vizier.cds.unistra.fr/viz-bin/VizieR-3?-source=${encodeURIComponent(tableId)}&-c=${encodeURIComponent(c)}&-c.rs=5`;
  }

  function vizierTableUrl(tableId) {
    return `https://vizier.cds.unistra.fr/viz-bin/VizieR-3?-source=${encodeURIComponent(tableId)}`;
  }

  function simbadUrl(ra, dec) {
    const sign = dec >= 0 ? '+' : '-';
    return `https://simbad.cds.unistra.fr/simbad/sim-coo?Coord=${ra.toFixed(5)}${sign}${Math.abs(dec).toFixed(5)}&Radius=5&Radius.unit=arcsec`;
  }

  function toHMS(raDeg) {
    const hTot = ((raDeg % 360) + 360) % 360 / 15;
    const h = Math.floor(hTot);
    const mTot = (hTot - h) * 60;
    const m = Math.floor(mTot);
    const s = (mTot - m) * 60;
    return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${s.toFixed(1).padStart(4, '0')}s`;
  }

  function toDMS(decDeg) {
    const sign = decDeg < 0 ? '−' : '+';
    const a = Math.abs(decDeg);
    const d = Math.floor(a);
    const mTot = (a - d) * 60;
    const m = Math.floor(mTot);
    const s = (mTot - m) * 60;
    return `${sign}${String(d).padStart(2, '0')}° ${String(m).padStart(2, '0')}′ ${s.toFixed(0).padStart(2, '0')}″`;
  }

  // ---------- Exact 15 fillable canvas markers ----------
  function drawMarker(ctx, shape, x, y, r, fill, stroke, lw, isOpen) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    if (shape === 'circle') {
      ctx.arc(0, 0, r, 0, Math.PI * 2);
    } else if (shape === 'square') {
      ctx.rect(-r * 0.88, -r * 0.88, r * 1.76, r * 1.76);
    } else if (shape === 'diamond') {
      ctx.moveTo(0, -r * 1.18); ctx.lineTo(r * 1.18, 0); ctx.lineTo(0, r * 1.18); ctx.lineTo(-r * 1.18, 0); ctx.closePath();
    } else if (shape === 'thin_dia') {
      ctx.moveTo(0, -r * 1.28); ctx.lineTo(r * 0.78, 0); ctx.lineTo(0, r * 1.28); ctx.lineTo(-r * 0.78, 0); ctx.closePath();
    } else if (shape === 'tri_up') {
      ctx.moveTo(0, -r * 1.18); ctx.lineTo(r * 1.06, r * 0.88); ctx.lineTo(-r * 1.06, r * 0.88); ctx.closePath();
    } else if (shape === 'tri_down') {
      ctx.moveTo(0, r * 1.18); ctx.lineTo(r * 1.06, -r * 0.88); ctx.lineTo(-r * 1.06, -r * 0.88); ctx.closePath();
    } else if (shape === 'tri_left') {
      ctx.moveTo(-r * 1.18, 0); ctx.lineTo(r * 0.88, -r * 1.04); ctx.lineTo(r * 0.88, r * 1.04); ctx.closePath();
    } else if (shape === 'tri_right') {
      ctx.moveTo(r * 1.18, 0); ctx.lineTo(-r * 0.88, -r * 1.04); ctx.lineTo(-r * 0.88, r * 1.04); ctx.closePath();
    } else if (shape === 'pentagon' || shape === 'hex_h' || shape === 'hex_v' || shape === 'octagon') {
      const n = shape === 'pentagon' ? 5 : shape === 'octagon' ? 8 : 6;
      const rot = shape === 'pentagon' ? -Math.PI / 2 : shape === 'hex_v' ? Math.PI / 6 : shape === 'octagon' ? Math.PI / 8 : 0;
      for (let i = 0; i < n; i++) {
        const a = rot + i * Math.PI * 2 / n;
        const px = Math.cos(a) * r * 1.08, py = Math.sin(a) * r * 1.08;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (shape === 'plus_bold' || shape === 'x_bold') {
      if (shape === 'x_bold') ctx.rotate(Math.PI / 4);
      const a = r * 1.05, b = r * 0.36;
      ctx.moveTo(-b, -a); ctx.lineTo(b, -a); ctx.lineTo(b, -b); ctx.lineTo(a, -b);
      ctx.lineTo(a, b); ctx.lineTo(b, b); ctx.lineTo(b, a); ctx.lineTo(-b, a);
      ctx.lineTo(-b, b); ctx.lineTo(-a, b); ctx.lineTo(-a, -b); ctx.lineTo(-b, -b);
      ctx.closePath();
    } else if (shape === 'star4' || shape === 'star5') {
      const n = shape === 'star4' ? 4 : 5;
      const ro = r * (n === 5 ? 1.52 : 1.32), ri = r * (n === 5 ? 0.60 : 0.44);
      for (let i = 0; i < n * 2; i++) {
        const a = -Math.PI / 2 + i * Math.PI / n;
        const rad = i % 2 === 0 ? ro : ri;
        const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else {
      ctx.arc(0, 0, r, 0, Math.PI * 2);
    }
    if (!isOpen) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke();
    ctx.restore();
  }

  function markerSvg(shape, color, isOpen, size = 14) {
    const r = 5.0;
    let d = '';
    const pts = [];
    if (shape === 'circle') {
      const f = isOpen ? 'none' : color;
      const st = isOpen ? color : '#0b111b';
      const sw = isOpen ? 1.85 : 0.85;
      return `<svg class="pop-glyph" width="${size}" height="${size}" viewBox="-8 -8 16 16" aria-hidden="true"><circle cx="0" cy="0" r="${r}" fill="${f}" stroke="${st}" stroke-width="${sw}"/></svg>`;
    } else if (shape === 'square') {
      const s = r * 0.88;
      d = `M${-s},${-s}H${s}V${s}H${-s}Z`;
    } else if (shape === 'diamond') {
      const s = r * 1.16;
      d = `M0,${-s}L${s},0L0,${s}L${-s},0Z`;
    } else if (shape === 'thin_dia') {
      d = `M0,${-r * 1.24}L${r * 0.78},0L0,${r * 1.24}L${-r * 0.78},0Z`;
    } else if (shape === 'tri_up') {
      d = `M0,${-r * 1.15}L${r * 1.04},${r * 0.86}L${-r * 1.04},${r * 0.86}Z`;
    } else if (shape === 'tri_down') {
      d = `M0,${r * 1.15}L${r * 1.04},${-r * 0.86}L${-r * 1.04},${-r * 0.86}Z`;
    } else if (shape === 'tri_left') {
      d = `M${-r * 1.15},0L${r * 0.86},${-r * 1.02}L${r * 0.86},${r * 1.02}Z`;
    } else if (shape === 'tri_right') {
      d = `M${r * 1.15},0L${-r * 0.86},${-r * 1.02}L${-r * 0.86},${r * 1.02}Z`;
    } else if (shape === 'pentagon' || shape === 'hex_h' || shape === 'hex_v' || shape === 'octagon') {
      const n = shape === 'pentagon' ? 5 : shape === 'octagon' ? 8 : 6;
      const rot = shape === 'pentagon' ? -Math.PI / 2 : shape === 'hex_v' ? Math.PI / 6 : shape === 'octagon' ? Math.PI / 8 : 0;
      for (let i = 0; i < n; i++) {
        const a = rot + i * Math.PI * 2 / n;
        pts.push(`${(Math.cos(a) * r * 1.06).toFixed(2)},${(Math.sin(a) * r * 1.06).toFixed(2)}`);
      }
      d = `M${pts.join('L')}Z`;
    } else if (shape === 'plus_bold' || shape === 'x_bold') {
      const a = r * 1.06, b = r * 0.36;
      const raw = [[-b, -a], [b, -a], [b, -b], [a, -b], [a, b], [b, b], [b, a], [-b, a], [-b, b], [-a, b], [-a, -b], [-b, -b]];
      const ang = shape === 'x_bold' ? Math.PI / 4 : 0;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      for (const [px, py] of raw) {
        pts.push(`${(px * ca - py * sa).toFixed(2)},${(px * sa + py * ca).toFixed(2)}`);
      }
      d = `M${pts.join('L')}Z`;
    } else if (shape === 'star4' || shape === 'star5') {
      const n = shape === 'star4' ? 4 : 5;
      const ro = r * (n === 5 ? 1.38 : 1.28), ri = r * (n === 5 ? 0.56 : 0.44);
      for (let i = 0; i < n * 2; i++) {
        const a = -Math.PI / 2 + i * Math.PI / n;
        const rad = i % 2 === 0 ? ro : ri;
        pts.push(`${(Math.cos(a) * rad).toFixed(2)},${(Math.sin(a) * rad).toFixed(2)}`);
      }
      d = `M${pts.join('L')}Z`;
    }
    const f = isOpen ? 'none' : color;
    const st = isOpen ? color : '#0b111b';
    const sw = isOpen ? 1.75 : 0.85;
    return `<svg class="pop-glyph" width="${size}" height="${size}" viewBox="-8 -8 16 16" aria-hidden="true"><path d="${d}" fill="${f}" stroke="${st}" stroke-width="${sw}" stroke-linejoin="round"/></svg>`;
  }

  // Hydrate inline marker slots in the static summary table
  for (const el of document.querySelectorAll('[data-pop-glyph]')) {
    const k = el.getAttribute('data-pop-glyph');
    const p = popByKey[k];
    if (p) el.innerHTML = markerSvg(p.marker, p.color, p.n_conf === 0, 15);
  }

  // ---------- Shared State ----------
  const state = {
    mode: 'both',       // 'both' | 'known'
    pmRange: 'zoom',    // 'zoom' | 'full'
    showTargets: true,
    showErr: true,
    maxDist: 320,
    showDistErr: false,
    showSightline: true,
    xyzLight: false,
    onPops: new Set(DATA.populations.map(p => p.key)),
    hoverItem: null,    // { kind: 'src', id } | { kind: 'tgt', idx } | null
    selectedItem: null, // { kind: 'src', id } | { kind: 'tgt', idx } | null
    searchQuery: '',
    searchHits: new Set(),
  };

  function visibleMemberships(s) {
    const out = [];
    for (const [rg, st] of s.m) {
      if (!state.onPops.has(rg)) continue;
      if (state.mode === 'known' && st !== 'confirmed') continue;
      out.push([rg, st]);
    }
    return out;
  }

  function primaryVisMembership(s) {
    const vm = visibleMemberships(s);
    if (!vm.length) return null;
    // Prefer confirmed first, then order in s.m
    for (const pair of vm) if (pair[1] === 'confirmed') return pair;
    return vm[0];
  }

  function sameItem(a, b) {
    if (!a || !b || a.kind !== b.kind) return false;
    return a.kind === 'src' ? a.id === b.id : a.idx === b.idx;
  }

  // ---------- Tooltip ----------
  const tip = document.createElement('div');
  tip.className = 'pop-tooltip';
  tip.hidden = true;
  document.body.appendChild(tip);

  function showTooltip(clientX, clientY, item) {
    if (!item) { tip.hidden = true; return; }
    if (item.kind === 'tgt') {
      const t = DATA.targets[item.idx];
      tip.innerHTML =
        `<strong>${esc(t.label)}</strong>` +
        `<div class="pop-tip-sub">${esc(t.prog)}</div>` +
        `<div class="pop-tip-meta">l = ${t.l.toFixed(2)}°, b = ${fmtSigned(t.b, 2)}° · μ = (${fmtSigned(t.pma, 1)}, ${fmtSigned(t.pmd, 1)}) mas yr⁻¹</div>` +
        `<div class="pop-tip-hint">Click for details</div>`;
    } else {
      const s = srcById[item.id];
      const badges = s.m.map(([rg, st]) => {
        const p = popByKey[rg];
        return `<span class="pop-tip-badge" style="--c:${p.color}">${markerSvg(p.marker, p.color, st !== 'confirmed', 11)} ${esc(p.label)}</span>`;
      }).join('');
      const papers = [...new Set(s.refs.map(r => DATA.papers[r.p]?.short).filter(Boolean))];
      const distTxt = s.d != null ? ` · d = ${s.d.toFixed(1)} pc` : '';
      const sptTxt = s.spt ? ` · SpT ${esc(s.spt)}` : '';
      tip.innerHTML =
        `<strong>${esc(s.nm)}</strong><span class="pop-tip-spt">${sptTxt}</span>` +
        `<div class="pop-tip-badges">${badges}</div>` +
        `<div class="pop-tip-meta">l = ${s.l.toFixed(2)}°, b = ${fmtSigned(s.b, 2)}°${distTxt}</div>` +
        `<div class="pop-tip-meta">Ref: ${esc(papers.slice(0, 2).join('; '))}${papers.length > 2 ? ` +${papers.length - 2}` : ''}</div>` +
        `<div class="pop-tip-hint">Click to open paper &amp; VizieR table links</div>`;
    }
    tip.hidden = false;
    const pad = 14;
    const tw = tip.offsetWidth || 240;
    const th = tip.offsetHeight || 86;
    let left = clientX + pad;
    let top = clientY + pad;
    if (left + tw > window.innerWidth - 10) left = Math.max(10, clientX - tw - pad);
    if (top + th > window.innerHeight - 10) top = Math.max(10, clientY - th - pad);
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  // ---------- Source Provenance Inspector ----------
  const inspMain = document.getElementById('pop-inspector');
  const inspXyz = document.getElementById('pop-xyz-inspector');

  function findExampleId(pred) {
    const s = DATA.sources.find(pred);
    return s ? s.id : null;
  }

  const examples = [
    { label: 'HD 97048 · Cha I', id: findExampleId(s => /HD 97048/i.test(s.nm)) || findExampleId(s => s.m.some(([r, st]) => r === 'cha_i' && st === 'confirmed') && s.d != null && s.spt) },
    { label: 'DK Cha · Cha II', id: findExampleId(s => /DK Cha/i.test(s.nm)) || findExampleId(s => s.m.some(([r, st]) => r === 'cha_ii' && st === 'confirmed') && s.d != null) },
    { label: 'ε Cha member', id: findExampleId(s => s.m.some(([r, st]) => r === 'eps_cha' && st === 'confirmed') && s.d != null && s.refs.length >= 2) },
    { label: 'SCYA 106 (fT94/P82)', id: findExampleId(s => s.m.some(([r]) => r === 'ft94_p82') && s.d != null) },
    { label: 'ThOrCol (32 Ori+Col)', id: findExampleId(s => s.m.some(([r]) => r === 'thorcol') && s.d != null && s.pmok) },
  ].filter(x => x.id != null);

  function buildInspectorHtml(item, compactLabel) {
    if (!item) {
      const exBtns = examples.map(ex =>
        `<button type="button" class="pop-ex-btn" data-select-src="${ex.id}">${esc(ex.label)}</button>`
      ).join('');
      return `
        <div class="pop-insp-empty">
          <div class="pop-insp-empty-copy">
            <p class="eyebrow">SOURCE PROVENANCE INSPECTOR</p>
            <h3>Click any point to inspect its membership &amp; open the original table</h3>
            <p>Every literature source links directly to the journal article where it was classified and to a pre-filtered 5″ cone query inside the corresponding VizieR table. Hovering highlights the exact same star across the sky map, proper-motion diagram and 3D XYZ cube.</p>
          </div>
          <div class="pop-ex-row"><span>Try an example:</span>${exBtns}</div>
        </div>`;
    }

    if (item.kind === 'tgt') {
      const t = DATA.targets[item.idx];
      return `
        <div class="pop-insp-card pop-insp-target">
          <div class="pop-insp-head">
            <div>
              <p class="eyebrow">SPECTROSCOPIC FOLLOW-UP TARGET</p>
              <h3>${markerSvg('star5', '#f39c2b', false, 18)} ${esc(t.label)}</h3>
              <p class="pop-insp-sub">${esc(t.prog)}</p>
            </div>
            <button type="button" class="pop-clear-sel" data-clear-sel aria-label="Clear selection">Clear ×</button>
          </div>
          <dl class="pop-kv-grid">
            <div><dt>Galactic (l, b)</dt><dd>${t.l.toFixed(3)}°, ${fmtSigned(t.b, 3)}°</dd></div>
            <div><dt>DANCe μ_α* (cal.)</dt><dd>${fmtSigned(t.pma, 2)} ± ${t.pmae != null ? t.pmae.toFixed(2) : '—'} mas yr⁻¹</dd></div>
            <div><dt>DANCe μ_δ (cal.)</dt><dd>${fmtSigned(t.pmd, 2)} ± ${t.pmde != null ? t.pmde.toFixed(2) : '—'} mas yr⁻¹</dd></div>
            <div><dt>Status</dt><dd>Unpublished candidate · awaiting spectrum</dd></div>
          </dl>
          <p class="pop-insp-note">Exact coordinates and candidate photometry are withheld pending spectroscopic confirmation. For the Cha-I DANCe selection workflow, see the <a class="text-link" href="cha-i.html">Cha-I project page →</a></p>
        </div>`;
    }

    const s = srcById[item.id];
    const badges = s.m.map(([rg, st]) => {
      const p = popByKey[rg];
      const stLabel = st === 'confirmed' ? 'confirmed (spectra)' : 'probable';
      return `<span class="pop-mem-pill ${st === 'confirmed' ? 'is-conf' : 'is-prob'}" style="--c:${p.color}">${markerSvg(p.marker, p.color, st !== 'confirmed', 13)} <strong>${esc(p.label)}</strong> <small>${stLabel}</small></span>`;
    }).join('');

    const pmTxt = (s.pma != null && s.pmd != null)
      ? `(${fmtSigned(s.pma, 2)}, ${fmtSigned(s.pmd, 2)}) ± (${s.pmae != null ? s.pmae.toFixed(2) : '—'}, ${s.pmde != null ? s.pmde.toFixed(2) : '—'}) mas yr⁻¹`
      : 'Not measured';
    const pmFlag = (s.pma != null && !s.pmok) ? ' <span class="pop-flag" title="Excluded from the clean proper-motion diagram due to large astrometric error or quality cut">low-Q PM</span>' : '';

    let distTxt = 'No parallax / distance';
    if (s.d != null) {
      const errTxt = (s.d16 != null && s.d84 != null)
        ? ` <small>[${s.d16.toFixed(1)}–${s.d84.toFixed(1)}]</small>`
        : '';
      distTxt = `${s.d.toFixed(1)} pc${errTxt} <small>· ${esc(s.dsrc || '')}</small>`;
    }
    const xyzTxt = (s.x != null && s.y != null && s.z != null)
      ? `(${fmtSigned(s.x, 1)}, ${fmtSigned(s.y, 1)}, ${fmtSigned(s.z, 1)}) pc`
      : '—';

    const refRows = s.refs.map(r => {
      const pap = DATA.papers[r.p];
      if (!pap) return '';
      const p = popByKey[r.r];
      const stTxt = r.s === 'confirmed' ? 'Confirmed (spectra)' : 'Probable';
      const extras = [];
      if (r.spt) extras.push(`SpT: ${r.spt}`);
      if (r.pmem != null) extras.push(`P_mem = ${(r.pmem <= 1 ? (r.pmem * 100).toFixed(1) + '%' : r.pmem.toFixed(1) + '%')}`);
      const tableBtns = [];
      const seenT = new Set();
      for (const tid of (r.t || [pap.default_table])) {
        if (!tid || seenT.has(tid)) continue;
        seenT.add(tid);
        const tLabel = (pap.table_names && pap.table_names[tid]) || tid;
        tableBtns.push(
          `<a class="pop-btn-link is-viz" href="${esc(vizierRowUrl(tid, s.ra, s.dec))}" target="_blank" rel="noopener" title="Pre-filtered 5 arcsec cone search in ${esc(tid)}">VizieR row · ${esc(tLabel)} ↗</a>`
        );
        tableBtns.push(
          `<a class="pop-btn-link is-tbl" href="${esc(vizierTableUrl(tid))}" target="_blank" rel="noopener" title="Open full VizieR table ${esc(tid)}">Full table ↗</a>`
        );
      }
      if (r.r === 'ft94_p82' && pap.table_names && pap.table_names['J/ApJ/954/134/table3']) {
        tableBtns.push(
          `<a class="pop-btn-link is-tbl" href="${esc(vizierTableUrl('J/ApJ/954/134/table3'))}" target="_blank" rel="noopener">Table 3 (SCYA 106 summary) ↗</a>`
        );
      }
      return `
        <li class="pop-ref-item">
          <div class="pop-ref-meta">
            <span class="pop-ref-tag" style="--c:${p ? p.color : '#a1d4cd'}">${p ? markerSvg(p.marker, p.color, r.s !== 'confirmed', 11) : ''} ${esc(p ? p.label : r.r)} · ${stTxt}</span>
            ${extras.length ? `<span class="pop-ref-extra">${esc(extras.join(' · '))}</span>` : ''}
          </div>
          <div class="pop-ref-cite" title="${esc(pap.title)}"><strong>${esc(pap.citation)}</strong> — <span>${esc(pap.title)}</span></div>
          <div class="pop-ref-actions">
            <a class="pop-btn-link is-paper" href="${esc(pap.paper_url)}" target="_blank" rel="noopener">${esc(pap.paper_label || 'Article')} ↗</a>
            ${tableBtns.join('')}
          </div>
        </li>`;
    }).join('');

    return `
      <div class="pop-insp-card">
        <div class="pop-insp-head">
          <div>
            <p class="eyebrow">${compactLabel ? 'SELECTED SOURCE · LINKED WITH SKY &amp; PM' : 'SELECTED LITERATURE SOURCE'}</p>
            <h3>${esc(s.nm)}${s.spt ? ` <span class="pop-spt-chip">${esc(s.spt)}</span>` : ''}</h3>
            <div class="pop-mem-row">${badges}</div>
          </div>
          <div class="pop-head-actions">
            <a class="pop-btn-link is-simbad" href="${esc(simbadUrl(s.ra, s.dec))}" target="_blank" rel="noopener">SIMBAD ↗</a>
            <button type="button" class="pop-clear-sel" data-clear-sel aria-label="Clear selection">Clear ×</button>
          </div>
        </div>
        <dl class="pop-kv-grid">
          <div><dt>ICRS (J2000)</dt><dd>${esc(toHMS(s.ra))}, ${esc(toDMS(s.dec))} <small>(${s.ra.toFixed(4)}°, ${fmtSigned(s.dec, 4)}°)</small></dd></div>
          <div><dt>Galactic (l, b)</dt><dd>${s.l.toFixed(3)}°, ${fmtSigned(s.b, 3)}°</dd></div>
          <div><dt>Calibrated DANCe PM</dt><dd>${pmTxt}${pmFlag}</dd></div>
          <div><dt>Distance</dt><dd>${distTxt}</dd></div>
          <div><dt>Galactic (X, Y, Z)</dt><dd>${xyzTxt}</dd></div>
          <div><dt>Gaia source ID${s.rv != null ? ' · RV' : ''}</dt><dd>${s.gid ? `<code>${esc(s.gid)}</code>` : '—'}${s.rv != null ? ` · ${fmtSigned(s.rv, 1)} km s⁻¹` : ''}</dd></div>
        </dl>
        <div class="pop-ref-block">
          <p class="pop-ref-heading">Original identification &amp; VizieR table links</p>
          <ul class="pop-ref-list">${refRows}</ul>
        </div>
      </div>`;
  }

  function bindInspectorEvents(root) {
    if (!root) return;
    const clr = root.querySelector('[data-clear-sel]');
    if (clr) clr.addEventListener('click', () => { state.selectedItem = null; syncAll(); });
    for (const btn of root.querySelectorAll('[data-select-src]')) {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-select-src'));
        const s = srcById[id];
        if (!s) return;
        // Ensure at least one membership of this example is turned on
        const [rg, st] = s.m[0];
        state.onPops.add(rg);
        if (st === 'probable' && state.mode === 'known') {
          state.mode = 'both';
          syncModeButtons();
        }
        state.selectedItem = { kind: 'src', id };
        syncAll();
      });
    }
  }

  function renderInspectors() {
    if (inspMain) {
      inspMain.innerHTML = buildInspectorHtml(state.selectedItem, false);
      bindInspectorEvents(inspMain);
    }
    if (inspXyz) {
      inspXyz.innerHTML = buildInspectorHtml(state.selectedItem, true);
      bindInspectorEvents(inspXyz);
    }
  }

  // ---------- Clean Legend Chips (NO count numbers!) ----------
  const legMain = document.getElementById('pop-legend');
  const legXyz = document.getElementById('pop-xyz-legend');

  function renderLegendInto(el, onlyWithXyz) {
    if (!el) return;
    const items = DATA.populations.filter(p => (!onlyWithXyz || p.n_xyz > 0) && (state.mode === 'both' || p.n_conf > 0));
    const chips = items.map(p => {
      const on = state.onPops.has(p.key);
      const isOpen = p.n_conf === 0;
      return `<button type="button" class="pop-chip${on ? ' is-on' : ''}" data-pop="${esc(p.key)}" aria-pressed="${on}" title="${esc(p.full_name)} · click to toggle, double-click to isolate">${markerSvg(p.marker, p.color, isOpen, 14)}<span>${esc(p.label)}</span></button>`;
    }).join('');
    const keyPills = onlyWithXyz
      ? `<span class="pop-key-pill">${markerSvg('circle', '#cbd5e1', false, 11)} Filled = confirmed</span><span class="pop-key-pill">${markerSvg('circle', '#cbd5e1', true, 11)} Open = probable</span>`
      : `${state.showTargets ? `<span class="pop-key-pill">${markerSvg('star5', '#f39c2b', false, 13)} Follow-up targets</span>` : ''}<span class="pop-key-pill">${markerSvg('circle', '#cbd5e1', false, 11)} Filled = confirmed (spectra)</span><span class="pop-key-pill">${markerSvg('circle', '#cbd5e1', true, 11)} Open = probable</span>`;
    el.innerHTML = chips + `<span class="pop-legend-sep" aria-hidden="true"></span>` + keyPills;

    let clickTimer = null;
    for (const btn of el.querySelectorAll('.pop-chip')) {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-pop');
        clearTimeout(clickTimer);
        clickTimer = setTimeout(() => {
          if (state.onPops.has(k)) state.onPops.delete(k);
          else state.onPops.add(k);
          syncAll();
        }, 180);
      });
      btn.addEventListener('dblclick', e => {
        e.preventDefault();
        clearTimeout(clickTimer);
        const k = btn.getAttribute('data-pop');
        if (state.onPops.size === 1 && state.onPops.has(k)) {
          for (const p of DATA.populations) state.onPops.add(p.key);
        } else {
          state.onPops.clear();
          state.onPops.add(k);
        }
        syncAll();
      });
    }
  }

  function renderLegends() {
    renderLegendInto(legMain, false);
    renderLegendInto(legXyz, true);
  }

  // ---------- Linked 2-Panel Planck + PM Canvas ----------
  const skyCanvas = document.getElementById('pop-sky-canvas');
  const pmCanvas = document.getElementById('pop-pm-canvas');
  const backdropImg = new Image();
  let backdropReady = false;
  backdropImg.onload = () => { backdropReady = true; drawSky(); };
  backdropImg.src = 'assets/cha-populations/planck-backdrop.jpg';

  let skyHits = [];
  let pmHits = [];

  function niceTicks(min, max, targetCount) {
    const span = Math.abs(max - min);
    if (span <= 0) return [min];
    const rough = span / targetCount;
    const pow = Math.pow(10, Math.floor(Math.log10(rough)));
    const frac = rough / pow;
    const step = (frac <= 1.5 ? 1 : frac <= 3.5 ? 2 : frac <= 7.5 ? 5 : 10) * pow;
    const lo = Math.min(min, max), hi = Math.max(min, max);
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) {
      out.push(Math.round(v * 1e6) / 1e6);
    }
    return out;
  }

  function setupHiDpi(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, rect.width);
    const h = Math.max(220, rect.height);
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function drawHighlightRing(ctx, x, y, isSelected) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, isSelected ? 11.5 : 9.5, 0, Math.PI * 2);
    ctx.lineWidth = isSelected ? 3.2 : 2.2;
    ctx.strokeStyle = isSelected ? '#ffffff' : 'rgba(255,255,255,0.9)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, isSelected ? 11.5 : 9.5, 0, Math.PI * 2);
    ctx.lineWidth = isSelected ? 2.0 : 1.5;
    ctx.strokeStyle = isSelected ? '#e11d48' : '#0f172a';
    ctx.stroke();
    ctx.restore();
  }

  function drawSky() {
    if (!skyCanvas) return;
    const { ctx, w, h } = setupHiDpi(skyCanvas);
    const wcs = DATA.wcs;
    const padL = 62, padR = 14, padT = 14, padB = 46;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const xOfL = l => padL + ((wcs.l_left - l) / (wcs.l_left - wcs.l_right)) * pw;
    const yOfB = b => padT + ((wcs.b_top - b) / (wcs.b_top - wcs.b_bottom)) * ph;

    // Planck 857 GHz backdrop
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, pw, ph);
    ctx.clip();
    if (backdropReady) {
      ctx.drawImage(backdropImg, padL, padT, pw, ph);
    } else {
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(padL, padT, pw, ph);
    }

    // Subtle dotted grid
    ctx.strokeStyle = 'rgba(30,41,59,0.16)';
    ctx.lineWidth = 0.8;
    ctx.setLineDash([2, 3]);
    for (const lv of [305, 300, 295]) {
      const gx = xOfL(lv);
      ctx.beginPath(); ctx.moveTo(gx, padT); ctx.lineTo(gx, padT + ph); ctx.stroke();
    }
    for (const bv of [-12, -14, -16, -18, -20]) {
      const gy = yOfB(bv);
      ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(padL + pw, gy); ctx.stroke();
    }
    ctx.setLineDash([]);

    // Cloud leader labels (matching static overview)
    const clouds = [
      { txt: 'Cha I', lx: 294.1, ly: -14.7, tx: 296.9, ty: -15.4 },
      { txt: 'Cha II', lx: 304.6, ly: -12.7, tx: 303.5, ty: -14.2 },
      { txt: 'Cha III', lx: 300.4, ly: -18.6, tx: 302.5, ty: -17.0 },
    ];
    ctx.font = '700 12px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const c of clouds) {
      ctx.strokeStyle = 'rgba(30,41,59,0.58)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(xOfL(c.lx), yOfB(c.ly));
      ctx.lineTo(xOfL(c.tx), yOfB(c.ty));
      ctx.stroke();
      ctx.lineWidth = 3.6;
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeText(c.txt, xOfL(c.lx), yOfB(c.ly));
      ctx.fillStyle = '#0f172a';
      ctx.fillText(c.txt, xOfL(c.lx), yOfB(c.ly));
    }

    const hasSearch = state.searchQuery.length > 0;
    const ms = Math.max(0.95, Math.min(1.38, pw / 660));
    skyHits = [];

    // Pass 1: open probable markers
    if (state.mode === 'both') {
      for (const s of DATA.sources) {
        const sx = xOfL(s.l), sy = yOfB(s.b);
        const dim = hasSearch && !state.searchHits.has(s.id);
        for (const [rg, st] of s.m) {
          if (st !== 'probable' || !state.onPops.has(rg)) continue;
          const p = popByKey[rg];
          ctx.globalAlpha = dim ? 0.14 : 0.92;
          drawMarker(ctx, p.marker, sx, sy, 4.3 * ms, p.color, p.color, 1.65 * Math.sqrt(ms), true);
          skyHits.push({ kind: 'src', id: s.id, x: sx, y: sy, r: 7.5 * ms, prio: 1 });
        }
      }
    }

    // Pass 2: solid confirmed spectroscopic markers
    for (const s of DATA.sources) {
      const sx = xOfL(s.l), sy = yOfB(s.b);
      const dim = hasSearch && !state.searchHits.has(s.id);
      for (const [rg, st] of s.m) {
        if (st !== 'confirmed' || !state.onPops.has(rg)) continue;
        const p = popByKey[rg];
        ctx.globalAlpha = dim ? 0.14 : 0.97;
        drawMarker(ctx, p.marker, sx, sy, 4.6 * ms, p.color, '#111827', 0.78, false);
        skyHits.push({ kind: 'src', id: s.id, x: sx, y: sy, r: 8 * ms, prio: 2 });
      }
    }

    // Pass 3: 25 golden follow-up stars
    if (state.showTargets) {
      ctx.globalAlpha = hasSearch ? 0.25 : 0.98;
      for (let i = 0; i < DATA.targets.length; i++) {
        const t = DATA.targets[i];
        const sx = xOfL(t.l), sy = yOfB(t.b);
        drawMarker(ctx, 'star5', sx, sy, 5.1 * ms, '#f39c2b', '#472b09', 0.9, false);
        skyHits.push({ kind: 'tgt', idx: i, x: sx, y: sy, r: 9 * ms, prio: 3 });
      }
    }
    ctx.globalAlpha = 1;

    // Pass 4: hover / selection rings
    for (const [item, isSel] of [[state.hoverItem, false], [state.selectedItem, true]]) {
      if (!item) continue;
      if (item.kind === 'src') {
        const s = srcById[item.id];
        if (!s) continue;
        const sx = xOfL(s.l), sy = yOfB(s.b);
        const pm = primaryVisMembership(s) || s.m[0];
        const p = popByKey[pm[0]];
        drawMarker(ctx, p.marker, sx, sy, 5.4, p.color, pm[1] === 'confirmed' ? '#0f172a' : p.color, pm[1] === 'confirmed' ? 1.1 : 2.1, pm[1] !== 'confirmed');
        drawHighlightRing(ctx, sx, sy, isSel);
      } else if (state.showTargets) {
        const t = DATA.targets[item.idx];
        const sx = xOfL(t.l), sy = yOfB(t.b);
        drawMarker(ctx, 'star5', sx, sy, 5.8, '#f39c2b', '#472b09', 1.0, false);
        drawHighlightRing(ctx, sx, sy, isSel);
      }
    }
    ctx.restore();

    // Panel border & ticks
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(padL, padT, pw, ph);

    ctx.fillStyle = '#0f172a';
    ctx.font = '500 11.5px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const lv of [305, 300, 295]) {
      const gx = xOfL(lv);
      ctx.beginPath(); ctx.moveTo(gx, padT + ph); ctx.lineTo(gx, padT + ph + 5); ctx.stroke();
      ctx.fillText(`${lv.toFixed(1)}°`, gx, padT + ph + 7);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const bv of [-12, -14, -16, -18, -20]) {
      const gy = yOfB(bv);
      ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(padL - 5, gy); ctx.stroke();
      ctx.fillText(`−${Math.abs(bv).toFixed(1)}°`, padL - 8, gy);
    }

    ctx.font = '600 12.5px "Manrope", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Galactic longitude (deg)', padL + pw / 2, h - 5);

    ctx.save();
    ctx.translate(15, padT + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textBaseline = 'top';
    ctx.fillText('Galactic latitude (deg)', 0, 0);
    ctx.restore();
  }

  function computePmBounds() {
    if (state.pmRange === 'zoom') {
      return { xMin: -62, xMax: -2, yMin: -26, yMax: 34 };
    }
    let xMin = -62, xMax = -2, yMin = -26, yMax = 34;
    for (const s of DATA.sources) {
      if (!s.pmok || s.pma == null || s.pmd == null) continue;
      if (!visibleMemberships(s).length) continue;
      if (s.pma < xMin) xMin = s.pma;
      if (s.pma > xMax) xMax = s.pma;
      if (s.pmd < yMin) yMin = s.pmd;
      if (s.pmd > yMax) yMax = s.pmd;
    }
    const px = Math.max(4, (xMax - xMin) * 0.08);
    const py = Math.max(4, (yMax - yMin) * 0.08);
    return { xMin: Math.floor(xMin - px), xMax: Math.ceil(xMax + px), yMin: Math.floor(yMin - py), yMax: Math.ceil(yMax + py) };
  }

  function drawMuLabel(ctx, sub, unit, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    const fMain = 'italic 600 13.5px "Manrope", system-ui, sans-serif';
    const fSub = '600 9.5px "DM Sans", system-ui, sans-serif';
    const fUnit = '600 12.5px "Manrope", system-ui, sans-serif';
    ctx.font = fMain; const w1 = ctx.measureText('μ').width;
    ctx.font = fSub; const w2 = ctx.measureText(sub).width;
    ctx.font = fUnit; const w3 = ctx.measureText(' ' + unit).width;
    let cx = -(w1 + w2 + w3) / 2;
    ctx.font = fMain; ctx.fillText('μ', cx, 0); cx += w1;
    ctx.font = fSub; ctx.fillText(sub, cx, 4.2); cx += w2;
    ctx.font = fUnit; ctx.fillText(' ' + unit, cx, 0);
    ctx.restore();
  }

  function drawPm() {
    if (!pmCanvas) return;
    const { ctx, w, h } = setupHiDpi(pmCanvas);
    const padL = 14, padR = 64, padT = 14, padB = 46;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const { xMin, xMax, yMin, yMax } = computePmBounds();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const xOf = v => padL + ((v - xMin) / (xMax - xMin)) * pw;
    const yOf = v => padT + ((yMax - v) / (yMax - yMin)) * ph;

    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, pw, ph);
    ctx.clip();

    // Subtle grid
    const xt = niceTicks(xMin, xMax, 5);
    const yt = niceTicks(yMin, yMax, 5);
    ctx.strokeStyle = 'rgba(30,41,59,0.10)';
    ctx.lineWidth = 0.8;
    ctx.setLineDash([2, 3]);
    for (const v of xt) {
      const gx = xOf(v);
      ctx.beginPath(); ctx.moveTo(gx, padT); ctx.lineTo(gx, padT + ph); ctx.stroke();
    }
    for (const v of yt) {
      const gy = yOf(v);
      ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(padL + pw, gy); ctx.stroke();
    }
    ctx.setLineDash([]);

    const hasSearch = state.searchQuery.length > 0;
    const ms = Math.max(0.95, Math.min(1.38, pw / 430));
    pmHits = [];

    // Pass 1: open probable markers
    if (state.mode === 'both') {
      for (const s of DATA.sources) {
        if (!s.pmok || s.pma == null || s.pmd == null) continue;
        const sx = xOf(s.pma), sy = yOf(s.pmd);
        const dim = hasSearch && !state.searchHits.has(s.id);
        for (const [rg, st] of s.m) {
          if (st !== 'probable' || !state.onPops.has(rg)) continue;
          const p = popByKey[rg];
          ctx.globalAlpha = dim ? 0.14 : 0.92;
          drawMarker(ctx, p.marker, sx, sy, 4.3 * ms, p.color, p.color, 1.65 * Math.sqrt(ms), true);
          if (sx >= padL - 6 && sx <= padL + pw + 6 && sy >= padT - 6 && sy <= padT + ph + 6) {
            pmHits.push({ kind: 'src', id: s.id, x: sx, y: sy, r: 8 * ms, prio: 1 });
          }
        }
      }
    }

    // Pass 2: solid confirmed markers
    for (const s of DATA.sources) {
      if (!s.pmok || s.pma == null || s.pmd == null) continue;
      const sx = xOf(s.pma), sy = yOf(s.pmd);
      const dim = hasSearch && !state.searchHits.has(s.id);
      for (const [rg, st] of s.m) {
        if (st !== 'confirmed' || !state.onPops.has(rg)) continue;
        const p = popByKey[rg];
        ctx.globalAlpha = dim ? 0.14 : 0.97;
        drawMarker(ctx, p.marker, sx, sy, 4.6 * ms, p.color, '#111827', 0.78, false);
        if (sx >= padL - 6 && sx <= padL + pw + 6 && sy >= padT - 6 && sy <= padT + ph + 6) {
          pmHits.push({ kind: 'src', id: s.id, x: sx, y: sy, r: 8.2 * ms, prio: 2 });
        }
      }
    }

    // Pass 3: follow-up target error bars + stars
    if (state.showTargets) {
      if (state.showErr) {
        ctx.globalAlpha = hasSearch ? 0.18 : 0.78;
        ctx.strokeStyle = '#9a4f10';
        ctx.lineWidth = 1.05;
        for (const t of DATA.targets) {
          if (t.pma == null || t.pmd == null) continue;
          const sx = xOf(t.pma), sy = yOf(t.pmd);
          if (t.pmae != null && t.pmae > 0) {
            const x1 = xOf(t.pma - t.pmae), x2 = xOf(t.pma + t.pmae);
            ctx.beginPath(); ctx.moveTo(x1, sy); ctx.lineTo(x2, sy);
            ctx.moveTo(x1, sy - 2.3); ctx.lineTo(x1, sy + 2.3);
            ctx.moveTo(x2, sy - 2.3); ctx.lineTo(x2, sy + 2.3);
            ctx.stroke();
          }
          if (t.pmde != null && t.pmde > 0) {
            const y1 = yOf(t.pmd - t.pmde), y2 = yOf(t.pmd + t.pmde);
            ctx.beginPath(); ctx.moveTo(sx, y1); ctx.lineTo(sx, y2);
            ctx.moveTo(sx - 2.3, y1); ctx.lineTo(sx + 2.3, y1);
            ctx.moveTo(sx - 2.3, y2); ctx.lineTo(sx + 2.3, y2);
            ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = hasSearch ? 0.25 : 0.98;
      for (let i = 0; i < DATA.targets.length; i++) {
        const t = DATA.targets[i];
        if (t.pma == null || t.pmd == null) continue;
        const sx = xOf(t.pma), sy = yOf(t.pmd);
        drawMarker(ctx, 'star5', sx, sy, 5.2 * ms, '#f39c2b', '#472b09', 0.9, false);
        pmHits.push({ kind: 'tgt', idx: i, x: sx, y: sy, r: 9 * ms, prio: 3 });
      }
    }
    ctx.globalAlpha = 1;

    // Pass 4: hover / selected ring (note if selected star is clipped or outside zoom)
    let offNote = '';
    for (const [item, isSel] of [[state.hoverItem, false], [state.selectedItem, true]]) {
      if (!item) continue;
      if (item.kind === 'src') {
        const s = srcById[item.id];
        if (!s) continue;
        if (!s.pmok || s.pma == null || s.pmd == null) {
          if (isSel) offNote = 'Selected star omitted from PM panel (low-Q or missing PM)';
          continue;
        }
        const sx = xOf(s.pma), sy = yOf(s.pmd);
        if (sx < padL || sx > padL + pw || sy < padT || sy > padT + ph) {
          if (isSel) offNote = 'Outside zoom box — switch to Full range';
          continue;
        }
        const pm = primaryVisMembership(s) || s.m[0];
        const p = popByKey[pm[0]];
        drawMarker(ctx, p.marker, sx, sy, 5.4, p.color, pm[1] === 'confirmed' ? '#0f172a' : p.color, pm[1] === 'confirmed' ? 1.1 : 2.1, pm[1] !== 'confirmed');
        drawHighlightRing(ctx, sx, sy, isSel);
      } else if (state.showTargets) {
        const t = DATA.targets[item.idx];
        const sx = xOf(t.pma), sy = yOf(t.pmd);
        drawMarker(ctx, 'star5', sx, sy, 5.8, '#f39c2b', '#472b09', 1.0, false);
        drawHighlightRing(ctx, sx, sy, isSel);
      }
    }
    if (offNote) {
      ctx.font = '600 10.5px "DM Sans", system-ui, sans-serif';
      const tw = ctx.measureText(offNote).width + 14;
      ctx.fillStyle = 'rgba(15,23,42,0.86)';
      ctx.fillRect(padL + 8, padT + 8, tw, 22);
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(offNote, padL + 15, padT + 19);
    }
    ctx.restore();

    // Border & ticks
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(padL, padT, pw, ph);

    ctx.fillStyle = '#0f172a';
    ctx.font = '500 11.5px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const v of xt) {
      if (v < xMin || v > xMax) continue;
      const gx = xOf(v);
      ctx.beginPath(); ctx.moveTo(gx, padT + ph); ctx.lineTo(gx, padT + ph + 5); ctx.stroke();
      ctx.fillText(v < 0 ? `−${Math.abs(v)}` : `${v}`, gx, padT + ph + 7);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const v of yt) {
      if (v < yMin || v > yMax) continue;
      const gy = yOf(v);
      ctx.beginPath(); ctx.moveTo(padL + pw, gy); ctx.lineTo(padL + pw + 5, gy); ctx.stroke();
      ctx.fillText(v < 0 ? `−${Math.abs(v)}` : `${v}`, padL + pw + 8, gy);
    }

    drawMuLabel(ctx, 'α*', '(mas yr⁻¹)', padL + pw / 2, h - 13, 0);
    drawMuLabel(ctx, 'δ', '(mas yr⁻¹)', w - 14, padT + ph / 2, -Math.PI / 2);
  }

  function pickHit(hits, mx, my) {
    let best = null;
    let bestScore = Infinity;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      const dx = mx - h.x, dy = my - h.y;
      const d = Math.hypot(dx, dy);
      if (d <= h.r + 3.5) {
        const score = d - h.prio * 0.35;
        if (score < bestScore) { bestScore = score; best = h; }
      }
    }
    return best ? (best.kind === 'src' ? { kind: 'src', id: best.id } : { kind: 'tgt', idx: best.idx }) : null;
  }

  function bind2DPanel(canvas, getHits) {
    if (!canvas) return;
    canvas.addEventListener('pointermove', e => {
      const rect = canvas.getBoundingClientRect();
      const hit = pickHit(getHits(), e.clientX - rect.left, e.clientY - rect.top);
      canvas.style.cursor = hit ? 'pointer' : 'crosshair';
      if (!sameItem(hit, state.hoverItem)) {
        state.hoverItem = hit;
        drawAllCanvases();
      }
      showTooltip(e.clientX, e.clientY, hit);
    });
    canvas.addEventListener('pointerleave', () => {
      if (state.hoverItem) {
        state.hoverItem = null;
        drawAllCanvases();
      }
      showTooltip(0, 0, null);
    });
    canvas.addEventListener('click', e => {
      const rect = canvas.getBoundingClientRect();
      const hit = pickHit(getHits(), e.clientX - rect.left, e.clientY - rect.top);
      if (hit) {
        state.selectedItem = hit;
        renderInspectors();
        drawAllCanvases();
      }
    });
  }

  bind2DPanel(skyCanvas, () => skyHits);
  bind2DPanel(pmCanvas, () => pmHits);

  // ---------- Embedded 3D Galactic XYZ Canvas Engine ----------
  const xyzCanvas = document.getElementById('pop-xyz-canvas');
  const cam = { yaw: 0.44, pitch: 0.25, zoom: 1.0, drag: false, lx: 0, ly: 0, moved: false };
  let xyzHits = [];

  function proj3D(x, y, z, cx, cy, cz, scale, w, h) {
    const dx = x - cx, dy = y - cy, dz = z - cz;
    const cyw = Math.cos(cam.yaw), syw = Math.sin(cam.yaw);
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const x1 = cyw * dx - syw * dy;
    const y1 = syw * dx + cyw * dy;
    const z1 = dz;
    const y2 = cp * y1 - sp * z1;
    const z2 = sp * y1 + cp * z1;
    const focal = Math.max(1150, Math.max(w, h) * 1.05);
    const persp = focal / (focal + y2 * scale * 0.34);
    return { sx: w * 0.5 + x1 * scale * persp, sy: h * 0.5 - z2 * scale * persp, depth: y2, persp };
  }

  function autoFitScale(bx0, bx1, by0, by1, bz0, bz1, w, h, refYaw, refPitch) {
    const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2, cz = (bz0 + bz1) / 2;
    const cyw = Math.cos(refYaw), syw = Math.sin(refYaw);
    const cp = Math.cos(refPitch), sp = Math.sin(refPitch);
    let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
    for (const x of [bx0, bx1]) for (const y of [by0, by1]) for (const z of [bz0, bz1]) {
      const dx = x - cx, dy = y - cy, dz = z - cz;
      const u = cyw * dx - syw * dy;
      const y1 = syw * dx + cyw * dy;
      const v = sp * y1 + cp * dz;
      if (u < uMin) uMin = u; if (u > uMax) uMax = u;
      if (v < vMin) vMin = v; if (v > vMax) vMax = v;
    }
    const padW = Math.max(110, w * 0.14);
    const padH = Math.max(90, h * 0.18);
    return Math.min((w - padW) / Math.max(1e-3, uMax - uMin), (h - padH) / Math.max(1e-3, vMax - vMin));
  }

  function drawXyz() {
    if (!xyzCanvas) return;
    const { ctx, w, h } = setupHiDpi(xyzCanvas);
    const light = state.xyzLight;
    const bg = light ? '#f8fafc' : '#0b111b';
    const gridCol = light ? 'rgba(30,41,59,0.12)' : 'rgba(162,174,189,0.15)';
    const boxCol = light ? 'rgba(30,41,59,0.34)' : 'rgba(162,174,189,0.36)';
    const lblCol = light ? '#1e293b' : '#cbd5e1';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Dynamic bounds encompassing visible points + Sun (0,0,0) if sightline enabled
    const pts = [];
    for (const s of DATA.sources) {
      if (s.x == null || s.y == null || s.z == null || s.d == null) continue;
      if (s.d > state.maxDist) continue;
      const pm = primaryVisMembership(s);
      if (!pm) continue;
      pts.push({ s, rg: pm[0], st: pm[1] });
    }

    let xLo = state.showSightline ? 0 : Infinity, xHi = state.showSightline ? 0 : -Infinity;
    let yLo = state.showSightline ? 0 : Infinity, yHi = state.showSightline ? 0 : -Infinity;
    let zLo = state.showSightline ? 0 : Infinity, zHi = state.showSightline ? 0 : -Infinity;
    for (const { s } of pts) {
      if (s.x < xLo) xLo = s.x;
      if (s.x > xHi) xHi = s.x;
      if (s.y < yLo) yLo = s.y;
      if (s.y > yHi) yHi = s.y;
      if (s.z < zLo) zLo = s.z;
      if (s.z > zHi) zHi = s.z;
    }
    if (!Number.isFinite(xLo)) { xLo = 0; xHi = 140; yLo = -220; yHi = 0; zLo = -90; zHi = 0; }
    const snap = (v, s, fn) => fn(v / s) * s;
    const step = state.maxDist > 420 ? 100 : 50;
    const bx0 = snap(xLo - 8, 25, Math.floor), bx1 = snap(xHi + 8, 25, Math.ceil);
    const by0 = snap(yLo - 8, 25, Math.floor), by1 = snap(yHi + 8, 25, Math.ceil);
    const bz0 = snap(zLo - 6, 25, Math.floor), bz1 = snap(zHi + 6, 25, Math.ceil);

    const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2, cz = (bz0 + bz1) / 2;
    const baseScale = autoFitScale(bx0, bx1, by0, by1, bz0, bz1, w, h, 0.44, 0.25);
    const scale = baseScale * cam.zoom;
    const P = (x, y, z) => proj3D(x, y, z, cx, cy, cz, scale, w, h);

    // Floor grid (z = bz0)
    ctx.strokeStyle = gridCol;
    ctx.lineWidth = 0.85;
    const gxStart = Math.ceil(bx0 / step) * step;
    const gyStart = Math.ceil(by0 / step) * step;
    for (let xv = gxStart; xv <= bx1; xv += step) {
      const a = P(xv, by0, bz0), b = P(xv, by1, bz0);
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    }
    for (let yv = gyStart; yv <= by1; yv += step) {
      const a = P(bx0, yv, bz0), b = P(bx1, yv, bz0);
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    }

    // Wireframe box
    const corners = [
      [bx0, by0, bz0], [bx1, by0, bz0], [bx1, by1, bz0], [bx0, by1, bz0],
      [bx0, by0, bz1], [bx1, by0, bz1], [bx1, by1, bz1], [bx0, by1, bz1],
    ].map(c => P(c[0], c[1], c[2]));
    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    ctx.strokeStyle = boxCol;
    ctx.lineWidth = 0.95;
    for (const [i, j] of edges) {
      ctx.beginPath(); ctx.moveTo(corners[i].sx, corners[i].sy); ctx.lineTo(corners[j].sx, corners[j].sy); ctx.stroke();
    }

    // Axis ticks & titles
    ctx.font = '500 10.5px "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = lblCol;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let xv = gxStart; xv <= bx1; xv += step) {
      const t = P(xv, by0, bz0);
      ctx.fillText(`${xv}`, t.sx, t.sy + 14);
    }
    for (let yv = gyStart; yv <= by1; yv += step) {
      if (yv === by0) continue;
      const t = P(bx1, yv, bz0);
      ctx.fillText(`${yv}`, t.sx + 20, t.sy + 6);
    }
    const zStep = (bz1 - bz0) > 150 ? 50 : 25;
    for (let zv = bz0; zv <= bz1; zv += zStep) {
      const t = P(bx0, by0, zv);
      ctx.fillText(`${zv}`, t.sx - 18, t.sy);
    }

    ctx.font = '700 11.5px "Manrope", system-ui, sans-serif';
    const axX = P((bx0 + bx1) / 2, by0, bz0);
    const axY = P(bx1, (by0 + by1) / 2, bz0);
    const axZ = P(bx0, by0, (bz0 + bz1) / 2);
    ctx.fillStyle = light ? '#0f172a' : '#a1d4cd';
    ctx.fillText('X (pc) → GC', axX.sx, axX.sy + 31);
    ctx.fillText('Y (pc)', axY.sx + 56, axY.sy + 2);
    ctx.fillText('Z (pc)', axZ.sx - 46, axZ.sy);

    // Sun & Cha-I sightline (l = 297.3°, b = -15.6°)
    if (state.showSightline) {
      const lr = 297.3 * Math.PI / 180, br = -15.6 * Math.PI / 180;
      const ux = Math.cos(br) * Math.cos(lr);
      const uy = Math.cos(br) * Math.sin(lr);
      const uz = Math.sin(br);
      const dMax = Math.min(state.maxDist, 280);
      const p0 = P(0, 0, 0);
      const p1 = P(ux * dMax, uy * dMax, uz * dMax);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = light ? 'rgba(217,119,6,0.55)' : 'rgba(217,180,131,0.48)';
      ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(p0.sx, p0.sy); ctx.lineTo(p1.sx, p1.sy); ctx.stroke();
      ctx.setLineDash([]);
      for (const dd of [100, 190]) {
        if (dd <= dMax) {
          const pm = P(ux * dd, uy * dd, uz * dd);
          ctx.fillStyle = light ? 'rgba(180,83,9,0.75)' : 'rgba(217,180,131,0.75)';
          ctx.beginPath(); ctx.arc(pm.sx, pm.sy, 2.2, 0, Math.PI * 2); ctx.fill();
          ctx.font = '600 9.5px "DM Sans", system-ui, sans-serif';
          ctx.fillText(`${dd} pc`, pm.sx + 4, pm.sy - 16);
        }
      }
      drawMarker(ctx, 'circle', p0.sx, p0.sy, 5.2, '#f59e0b', light ? '#0f172a' : '#fff7ed', 1.2, false);
      ctx.font = '700 10.5px "DM Sans", system-ui, sans-serif';
      ctx.fillStyle = light ? '#92400e' : '#fcd34d';
      ctx.fillText('Sun', p0.sx, p0.sy - 11);
      ctx.restore();
    }

    // Distance error bars (optional)
    const hasSearch = state.searchQuery.length > 0;
    const drawList = pts.map(({ s, rg, st }) => {
      const pr = P(s.x, s.y, s.z);
      return { s, rg, st, pr };
    });
    // Back-to-front depth sort
    drawList.sort((a, b) => b.pr.depth - a.pr.depth);

    if (state.showDistErr) {
      ctx.lineWidth = 0.95;
      for (const item of drawList) {
        const s = item.s;
        if (s.d16 == null || s.d84 == null || !s.d) continue;
        const dLo = Math.max(s.d - 80, s.d16);
        const dHi = Math.min(s.d + 80, s.d84, state.maxDist + 30);
        const f1 = dLo / s.d, f2 = dHi / s.d;
        const a = P(s.x * f1, s.y * f1, s.z * f1);
        const b = P(s.x * f2, s.y * f2, s.z * f2);
        const p = popByKey[item.rg];
        ctx.globalAlpha = (hasSearch && !state.searchHits.has(s.id)) ? 0.08 : 0.36;
        ctx.strokeStyle = p.color;
        ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
      }
    }

    const rBoost = Math.max(1.0, Math.min(1.42, w / 980));
    xyzHits = [];
    for (const item of drawList) {
      const { s, rg, st, pr } = item;
      const p = popByKey[rg];
      const isOpen = st !== 'confirmed';
      const dim = hasSearch && !state.searchHits.has(s.id);
      const rad = Math.max(3.4, Math.min(8.0, (isOpen ? 4.3 : 4.8) * rBoost * pr.persp));
      ctx.globalAlpha = dim ? 0.12 : (isOpen ? 0.90 : 0.97);
      drawMarker(ctx, p.marker, pr.sx, pr.sy, rad, p.color, isOpen ? p.color : (light ? '#0f172a' : '#05080f'), isOpen ? 1.75 : 0.85, isOpen);
      xyzHits.push({ kind: 'src', id: s.id, x: pr.sx, y: pr.sy, r: rad + 4.5, prio: isOpen ? 1 : 2 });
    }
    ctx.globalAlpha = 1;

    // Hover & selection highlight rings
    for (const [sel, isSel] of [[state.hoverItem, false], [state.selectedItem, true]]) {
      if (!sel || sel.kind !== 'src') continue;
      const s = srcById[sel.id];
      if (!s || s.x == null || s.d == null || s.d > state.maxDist) continue;
      const pr = P(s.x, s.y, s.z);
      const pm = primaryVisMembership(s) || s.m[0];
      const p = popByKey[pm[0]];
      drawMarker(ctx, p.marker, pr.sx, pr.sy, 5.8, p.color, pm[1] === 'confirmed' ? '#ffffff' : p.color, pm[1] === 'confirmed' ? 1.2 : 2.2, pm[1] !== 'confirmed');
      drawHighlightRing(ctx, pr.sx, pr.sy, isSel);
    }

    // Subtle status pill top-left
    const stat = document.getElementById('pop-xyz-status');
    if (stat) {
      const hiddenFar = DATA.sources.filter(s => s.d != null && s.d > state.maxDist && primaryVisMembership(s)).length;
      stat.textContent = hiddenFar > 0
        ? `Showing sources within ${state.maxDist} pc (${hiddenFar} beyond slider cap) · drag to orbit, scroll to zoom`
        : `Showing all sources with distances (≤ ${state.maxDist} pc) · drag to orbit, scroll to zoom`;
    }
  }

  if (xyzCanvas) {
    xyzCanvas.addEventListener('pointerdown', e => {
      cam.drag = true; cam.moved = false;
      cam.lx = e.clientX; cam.ly = e.clientY;
      xyzCanvas.setPointerCapture(e.pointerId);
      xyzCanvas.style.cursor = 'grabbing';
    });
    xyzCanvas.addEventListener('pointermove', e => {
      if (cam.drag) {
        const dx = e.clientX - cam.lx, dy = e.clientY - cam.ly;
        if (Math.hypot(dx, dy) > 2) cam.moved = true;
        cam.yaw -= dx * 0.0075;
        cam.pitch = Math.max(-Math.PI / 2 + 0.02, Math.min(Math.PI / 2 - 0.02, cam.pitch + dy * 0.0075));
        cam.lx = e.clientX; cam.ly = e.clientY;
        showTooltip(0, 0, null);
        drawXyz();
        return;
      }
      const rect = xyzCanvas.getBoundingClientRect();
      const hit = pickHit(xyzHits, e.clientX - rect.left, e.clientY - rect.top);
      xyzCanvas.style.cursor = hit ? 'pointer' : 'grab';
      if (!sameItem(hit, state.hoverItem)) {
        state.hoverItem = hit;
        drawAllCanvases();
      }
      showTooltip(e.clientX, e.clientY, hit);
    });
    xyzCanvas.addEventListener('pointerup', e => {
      if (!cam.drag) return;
      cam.drag = false;
      xyzCanvas.style.cursor = 'grab';
      if (!cam.moved) {
        const rect = xyzCanvas.getBoundingClientRect();
        const hit = pickHit(xyzHits, e.clientX - rect.left, e.clientY - rect.top);
        if (hit) {
          state.selectedItem = hit;
          renderInspectors();
          drawAllCanvases();
        }
      }
    });
    xyzCanvas.addEventListener('pointerleave', () => {
      if (!cam.drag && state.hoverItem) {
        state.hoverItem = null;
        drawAllCanvases();
      }
      showTooltip(0, 0, null);
    });
    xyzCanvas.addEventListener('wheel', e => {
      e.preventDefault();
      const f = Math.exp(-e.deltaY * 0.0012);
      cam.zoom = Math.max(0.55, Math.min(3.8, cam.zoom * f));
      drawXyz();
    }, { passive: false });
  }

  // ---------- Controls Wiring ----------
  function syncModeButtons() {
    for (const btn of document.querySelectorAll('[data-pop-mode]')) {
      const on = btn.getAttribute('data-pop-mode') === state.mode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
  }

  for (const btn of document.querySelectorAll('[data-pop-mode]')) {
    btn.addEventListener('click', () => {
      state.mode = btn.getAttribute('data-pop-mode');
      syncModeButtons();
      syncAll();
    });
  }

  for (const btn of document.querySelectorAll('[data-pm-range]')) {
    btn.addEventListener('click', () => {
      state.pmRange = btn.getAttribute('data-pm-range');
      for (const b of document.querySelectorAll('[data-pm-range]')) {
        const on = b.getAttribute('data-pm-range') === state.pmRange;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      }
      drawPm();
    });
  }

  const chkTargets = document.getElementById('pop-chk-targets');
  if (chkTargets) chkTargets.addEventListener('change', () => { state.showTargets = chkTargets.checked; syncAll(); });

  const chkErr = document.getElementById('pop-chk-err');
  if (chkErr) chkErr.addEventListener('change', () => { state.showErr = chkErr.checked; drawPm(); });

  for (const btn of document.querySelectorAll('[data-pop-all]')) {
    btn.addEventListener('click', () => {
      for (const p of DATA.populations) state.onPops.add(p.key);
      syncAll();
    });
  }
  for (const btn of document.querySelectorAll('[data-pop-none]')) {
    btn.addEventListener('click', () => {
      state.onPops.clear();
      syncAll();
    });
  }

  // 3D view snaps
  const snaps = {
    '3d': { yaw: 0.44, pitch: 0.25, zoom: 1.0 },
    'xy': { yaw: 0.0, pitch: Math.PI / 2 - 0.01, zoom: 0.92 },
    'xz': { yaw: 0.0, pitch: 0.0, zoom: 1.05 },
    'yz': { yaw: Math.PI / 2, pitch: 0.0, zoom: 0.95 },
  };
  for (const btn of document.querySelectorAll('[data-xyz-snap]')) {
    btn.addEventListener('click', () => {
      const k = btn.getAttribute('data-xyz-snap');
      const v = snaps[k];
      if (!v) return;
      cam.yaw = v.yaw; cam.pitch = v.pitch; cam.zoom = v.zoom;
      for (const b of document.querySelectorAll('[data-xyz-snap]')) {
        const on = b.getAttribute('data-xyz-snap') === k;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      }
      drawXyz();
    });
  }

  for (const btn of document.querySelectorAll('[data-xyz-zoom]')) {
    btn.addEventListener('click', () => {
      const dir = btn.getAttribute('data-xyz-zoom');
      cam.zoom = Math.max(0.45, Math.min(4.5, cam.zoom * (dir === 'in' ? 1.22 : 1 / 1.22)));
      drawXyz();
    });
  }

  for (const btn of document.querySelectorAll('[data-pop-fs]')) {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.getAttribute('data-pop-fs'));
      if (!target) return;
      if (document.fullscreenElement === target) {
        document.exitFullscreen?.();
      } else {
        target.requestFullscreen?.();
      }
    });
  }
  document.addEventListener('fullscreenchange', () => setTimeout(drawAllCanvases, 60));

  const rngDist = document.getElementById('pop-xyz-dmax');
  const rngDistVal = document.getElementById('pop-xyz-dmax-val');
  if (rngDist) {
    rngDist.addEventListener('input', () => {
      state.maxDist = Number(rngDist.value);
      if (rngDistVal) rngDistVal.textContent = `${state.maxDist} pc`;
      drawXyz();
    });
  }
  const chkDerr = document.getElementById('pop-xyz-derr');
  if (chkDerr) chkDerr.addEventListener('change', () => { state.showDistErr = chkDerr.checked; drawXyz(); });

  const chkSight = document.getElementById('pop-xyz-sight');
  if (chkSight) chkSight.addEventListener('change', () => { state.showSightline = chkSight.checked; drawXyz(); });

  const chkLight = document.getElementById('pop-xyz-light');
  if (chkLight) chkLight.addEventListener('change', () => { state.xyzLight = chkLight.checked; drawXyz(); });

  // Search box with quick match dropdown
  const searchInp = document.getElementById('pop-search');
  const searchDrop = document.getElementById('pop-search-results');

  function runSearch(q) {
    const clean = q.trim().toLowerCase();
    state.searchQuery = clean;
    state.searchHits.clear();
    if (!clean) {
      if (searchDrop) { searchDrop.innerHTML = ''; searchDrop.hidden = true; }
      drawAllCanvases();
      return;
    }
    const matches = [];
    for (const s of DATA.sources) {
      const hay = [
        s.nm, s.gid, s.spt,
        ...s.m.map(([r]) => popByKey[r]?.label || r),
        ...s.refs.map(r => DATA.papers[r.p]?.short || r.p),
      ].join(' ').toLowerCase();
      if (hay.includes(clean)) {
        state.searchHits.add(s.id);
        if (matches.length < 8) matches.push(s);
      }
    }
    if (searchDrop) {
      if (!matches.length) {
        searchDrop.innerHTML = `<div class="pop-sr-empty">No matching source</div>`;
      } else {
        searchDrop.innerHTML = matches.map(s => {
          const p = popByKey[s.m[0][0]];
          return `<button type="button" class="pop-sr-item" data-sr-id="${s.id}"><span>${markerSvg(p.marker, p.color, s.m[0][1] !== 'confirmed', 12)} <strong>${esc(s.nm)}</strong>${s.spt ? ` <small>${esc(s.spt)}</small>` : ''}</span><small>${esc(p.label)}</small></button>`;
        }).join('') + (state.searchHits.size > 8 ? `<div class="pop-sr-more">${state.searchHits.size} sources highlighted on plots</div>` : '');
        for (const b of searchDrop.querySelectorAll('[data-sr-id]')) {
          b.addEventListener('click', () => {
            const id = Number(b.getAttribute('data-sr-id'));
            const s = srcById[id];
            if (s) {
              state.onPops.add(s.m[0][0]);
              if (s.m[0][1] === 'probable' && state.mode === 'known') { state.mode = 'both'; syncModeButtons(); }
              state.selectedItem = { kind: 'src', id };
              searchDrop.hidden = true;
              syncAll();
            }
          });
        }
      }
      searchDrop.hidden = false;
    }
    drawAllCanvases();
  }

  if (searchInp) {
    searchInp.addEventListener('input', () => runSearch(searchInp.value));
    searchInp.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        searchInp.value = '';
        runSearch('');
      } else if (e.key === 'Enter' && state.searchHits.size > 0) {
        const firstId = state.searchHits.values().next().value;
        const s = srcById[firstId];
        if (s) {
          state.onPops.add(s.m[0][0]);
          if (s.m[0][1] === 'probable' && state.mode === 'known') { state.mode = 'both'; syncModeButtons(); }
          state.selectedItem = { kind: 'src', id: firstId };
          if (searchDrop) searchDrop.hidden = true;
          syncAll();
        }
      }
    });
    document.addEventListener('click', e => {
      if (searchDrop && !searchDrop.contains(e.target) && e.target !== searchInp) {
        searchDrop.hidden = true;
      }
    });
  }

  function drawAllCanvases() {
    drawSky();
    drawPm();
    drawXyz();
  }

  function syncAll() {
    renderLegends();
    renderInspectors();
    drawAllCanvases();
  }

  // Initial render + responsive resize
  syncAll();
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(() => drawAllCanvases());
    if (skyCanvas) ro.observe(skyCanvas);
    if (pmCanvas) ro.observe(pmCanvas);
    if (xyzCanvas) ro.observe(xyzCanvas);
  } else {
    window.addEventListener('resize', drawAllCanvases);
  }
})();
