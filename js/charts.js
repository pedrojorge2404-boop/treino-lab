/* Small SVG charts, as HTML strings. Drawn at the real pixel width, so text stays readable on a phone. */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const GRID = '#12303F', TXT = '#93A7B4', f1 = x => x.toFixed(1);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function ticks(lo, hi, n) {
    const raw = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * p).find(s => s >= raw * 0.999), out = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Math.abs(v) < 1e-9 ? 0 : v);
    return out;
  }
  function monthTicks(t0, t1, max) {
    const d = new Date(t0 * 864e5), all = []; let y = d.getUTCFullYear(), m = d.getUTCMonth();
    for (;;) { const t = Date.UTC(y, m, 1) / 864e5; if (t > t1) break; if (t >= t0) all.push([t, MON[m] + (m === 0 ? ' ' + String(y).slice(2) : '')]); if (++m > 11) { m = 0; y++; } }
    const k = Math.ceil(all.length / max); return all.filter((_, i) => i % k === 0);
  }

  /**
   * Time chart. o: { w, h, label, fmt(y), points:[{t,y,tip}], line:[{t,y}], gap (days that break the line), breaks:[[t0,t1]],
   *   trend:[{t,y}], trendC, band:[{t,lo,hi}], dash:[{t,y}], refs:[{y,label,c}], zero (start the axis at 0), fill (shade under the line), t1 }
   */
  function time(o) {
    const W = o.w, H = o.h || 220, all = [].concat(o.points || [], o.line || [], o.dots || [], ...(o.lines || []).map(l => l.pts), o.trend || [], o.dash || []);
    if (!all.length) return '';
    const ys = all.map(p => p.y).concat((o.band || []).flatMap(p => [p.lo, p.hi]), (o.refs || []).map(r => r.y));
    // flat: one session, or the same number to the last decimals
    let lo = Math.min(...ys), hi = Math.max(...ys); const flat = hi - lo < 1e-6 * Math.max(1, Math.abs(hi)), pad = flat ? Math.abs(hi) * 0.05 || 1 : (hi - lo) * 0.08; hi += pad; lo = o.zero ? 0 : lo - pad;
    const ts = all.map(p => p.t), t0 = Math.min(...ts), t1 = Math.max(o.t1 || -Infinity, ...ts, t0 + 7), tk = ticks(lo, hi, 5), L = Math.max(...tk.map(v => o.fmt(v).length)) * 6.6 + 10, R = o.end ? 46 : 10, B = 24, T = 10;
    const X = t => L + (t - t0) / (t1 - t0) * (W - L - R), Y = y => T + (1 - (y - lo) / (hi - lo)) * (H - T - B), pts = a => a.map(p => f1(X(p.t)) + ',' + f1(Y(p.y))).join(' ');
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(o.label)}">`;
    for (const [a, b] of o.breaks || []) s += `<rect x="${f1(X(a))}" y="${T}" width="${f1(X(b) - X(a))}" height="${H - T - B}" fill="#fff" fill-opacity=".035"/>` + (X(b) - X(a) > 44 ? `<text x="${f1((X(a) + X(b)) / 2)}" y="${T + 13}" text-anchor="middle" font-size="11" fill="${TXT}">break</text>` : '');
    for (const v of tk) s += `<line x1="${f1(L)}" x2="${W - R}" y1="${f1(Y(v))}" y2="${f1(Y(v))}" stroke="${v === 0 && lo < 0 ? '#3A5063' : GRID}"/><text x="${f1(L - 6)}" y="${f1(Y(v) + 4)}" text-anchor="end" font-size="11" fill="${TXT}">${esc(o.fmt(v))}</text>`;
    for (const [t, l] of monthTicks(t0, t1, Math.max(3, Math.floor(W / 75)))) if (X(t) < W - 16) s += `<text x="${f1(X(t))}" y="${H - 6}" text-anchor="middle" font-size="11" fill="${TXT}">${l}</text>`;
    for (const r of o.refs || []) s += `<line x1="${f1(L)}" x2="${W - R}" y1="${f1(Y(r.y))}" y2="${f1(Y(r.y))}" stroke="${r.c || '#FFB238'}" stroke-dasharray="2 4"/><text x="${f1(L + 4)}" y="${f1(Y(r.y) - 5)}" font-size="11" fill="${r.c || '#FFB238'}" stroke="#02060A" stroke-width="4" paint-order="stroke">${esc(r.label)}</text>`;
    const C = o.trendC || '#00D5FF';
    if (o.band) s += `<polygon points="${pts(o.band.map(p => ({ t: p.t, y: p.hi })))} ${pts(o.band.slice().reverse().map(p => ({ t: p.t, y: p.lo })))}" fill="${C}" fill-opacity=".16"/>`;
    for (const p of o.dots || []) s += `<circle cx="${f1(X(p.t))}" cy="${f1(Y(p.y))}" r="1.8" fill="${TXT}" fill-opacity=".55"/>`;
    for (const [line, c, lw] of [...(o.lines || []).map(l => [l.pts, l.c, l.w || 1.6]), [o.line, o.lineC || '#4C657A', o.lineW || 1.4]]) if (line && line.length) { let seg = []; const flush = () => { if (seg.length > 1) s += `<polyline points="${pts(seg)}" fill="none" stroke="${c}" stroke-width="${lw}" stroke-linejoin="round"/>`; seg = []; }; line.forEach((p, i) => { if (i && p.t - line[i - 1].t > (o.gap || Infinity)) flush(); seg.push(p); }); flush(); }
    if (o.fill && o.line) { const segs = [[]]; o.line.forEach((p, i) => { if (i && p.t - o.line[i - 1].t > (o.gap || Infinity)) segs.push([]); segs[segs.length - 1].push(p); }); for (const g of segs) if (g.length > 1) s += `<polygon points="${pts(g)} ${f1(X(g[g.length - 1].t))},${H - B} ${f1(X(g[0].t))},${H - B}" fill="${o.lineC}" fill-opacity=".08"/>`; }
    if (o.trend) s += `<polyline points="${pts(o.trend)}" fill="none" stroke="${C}" stroke-width="2.4"/>`;
    if (o.dash) s += `<polyline points="${pts(o.dash)}" fill="none" stroke="${C}" stroke-width="2" stroke-dasharray="5 5"/>`;
    for (const p of o.points || []) s += `<circle cx="${f1(X(p.t))}" cy="${f1(Y(p.y))}" r="${p.on ? 7.5 : o.r || 3}" fill="${p.hollow ? '#02060A' : p.c || o.pointC || '#E6F1F8'}"${p.hollow ? ` stroke="${p.c}" stroke-width="1.6"` : ''}><title>${esc(p.tip || '')}</title></circle>` + (p.pick != null ? `<circle class="pick" data-step="${p.pick}" cx="${f1(X(p.t))}" cy="${f1(Y(p.y))}" r="13" fill="transparent"><title>${esc(p.tip || '')}</title></circle>` : '');
    if (o.today && o.today <= t1) s += `<line x1="${f1(X(o.today))}" x2="${f1(X(o.today))}" y1="${T}" y2="${H - B}" stroke="${TXT}" stroke-opacity=".6"/><text x="${f1(X(o.today) - 5)}" y="${H - B - 6}" text-anchor="end" font-size="11" fill="${TXT}">today</text>`;
    if (o.end) s += `<text x="${f1(X(o.end.t) + 6)}" y="${f1(Y(o.end.y) + 4)}" font-size="12" font-weight="700" fill="#EAF4FA">${esc(o.fmt(o.end.y))}</text>`;
    return s + '</svg>';
  }

  /**
   * One group of bars per session, one bar per set, the reps on top. Shows as many sessions as fit, up to the last one or the chosen one.
   * o: { w, h, label, fmt(y), groups:[{label, sets:[{y, top}]}], sel (index), color }. The y axis starts at 0.
   */
  function sets(o) {
    const W = o.w, H = o.h || 220, G = o.groups, B = 24, T = 20, GAP = W < 500 ? 14 : 22; if (!G.length) return '';
    const L = Math.max(...G.map(g => Math.max(...g.sets.map(s => o.fmt(s.y).length)))) * 6.6 + 14, room = W - L - 8;
    const fit = end => { let i = end, bars = G[end].sets.length; while (i > 0 && (end - i < 2 || (bars + G[i - 1].sets.length) * 22 + (end - i + 2) * GAP <= room)) bars += G[--i].sets.length; return [i, bars]; };
    let end = G.length - 1, [from, bars] = fit(end); if (o.sel < from) { end = o.sel; [from, bars] = fit(end); while (!from && end < G.length - 1 && !fit(end + 1)[0]) end++; [from, bars] = fit(end); }
    const show = G.slice(from, end + 1), bw = Math.min(38, (room - show.length * GAP) / bars), slot = (room - bars * bw) / show.length;
    const hi = Math.max(...show.flatMap(g => g.sets.map(s => s.y))) * 1.06 || 1, Y = y => T + (1 - y / hi) * (H - T - B), tk = ticks(0, hi, 4);
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(o.label)}">`, x = L;
    for (const v of tk) s += `<line x1="${f1(L)}" x2="${W - 8}" y1="${f1(Y(v))}" y2="${f1(Y(v))}" stroke="${GRID}"/><text x="${f1(L - 6)}" y="${f1(Y(v) + 4)}" text-anchor="end" font-size="11" fill="${TXT}">${esc(o.fmt(v))}</text>`;
    show.forEach((g, k) => {
      const i = from + k, on = i === o.sel, wide = g.sets.length * bw + slot; let bx = x + slot / 2;
      for (const q of g.sets) {
        const c = bx + bw / 2, y = Y(q.y), t = o.fmt(q.y);
        s += `<rect x="${f1(bx + 1)}" y="${f1(y)}" width="${f1(Math.max(2, bw - 2))}" height="${f1(Math.max(1, H - B - y))}" rx="2" fill="${o.color}" fill-opacity="${on ? 0.95 : 0.34}"/>`;
        if (q.top && bw >= 12) s += `<text x="${f1(c)}" y="${f1(y - 5)}" text-anchor="middle" font-size="11" font-weight="650" fill="${on ? '#EAF4FA' : TXT}">${bw >= 20 ? '×' : ''}${esc(q.top)}</text>`;
        if (q.top && t.length * 6.4 <= bw - 3 && H - B - y > 20) s += `<text x="${f1(c)}" y="${f1(y + 14)}" text-anchor="middle" font-size="11" fill="${on ? '#02060A' : '#EAF4FA'}">${esc(t)}</text>`;
        bx += bw;
      }
      s += `<text x="${f1(x + wide / 2)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="${on ? '#EAF4FA' : TXT}">${esc(g.label)}</text><rect class="pick" data-step="${i}" x="${f1(x)}" y="0" width="${f1(wide)}" height="${H}" fill="transparent"/>`;
      x += wide;
    });
    return s + '</svg>';
  }

  root.TLCharts = { time, sets, ticks, monthTicks };
})(window);
