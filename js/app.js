/* State, navigation and drawing of the 4 screens: Connect, Answer, Lift and Next workout. ?demo opens the demo; ?demo&few=N keeps its last N workouts, to see the states without an answer. */
(function () {
  'use strict';
  const TL = window.TLModel, H = window.TLHelpers, F = window.TLFigure, Hevy = window.TLHevy, { esc, STATUS, sg, plural } = H;
  const $ = s => document.querySelector(s), app = $('#app'), sheet = $('#sheet');
  const prefs = (() => { try { return JSON.parse(localStorage.getItem('tl_prefs')) || {}; } catch (e) { return {}; } })();
  const S = { unit: prefs.unit === 'kg' || prefs.unit === 'lb' ? prefs.unit : H.defaultUnit(navigator.language), view: 'front', demo: false, M: null, title: null, chart: 'max', pick: null, data: null, period: null, P: null, say: '', note: '', err: '', busy: false };
  const MUSCLE = { chest: 'Chest', shoulders: 'Shoulders', triceps: 'Triceps', biceps: 'Biceps', forearms: 'Forearms', lats: 'Lats', upper_back: 'Upper back', traps: 'Traps', lower_back: 'Lower back', abdominals: 'Abs', quadriceps: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', adductors: 'Adductors', abductors: 'Abductors', calves: 'Calves' };
  const ORDER = ['up', 'down', 'steady', 'mixed', 'unclear', 'early', 'inactive'];
  /** What the Answer and Lift screens show: the chosen period, or else now. */
  const V = () => S.P || S.M;
  const measured = A => TL.CLEAR.includes(A.status);
  const range = x => `95% range ${sg(x.lo)}% to ${sg(x.hi)}%`;
  const axis = xs => Math.max(8, Math.ceil(Math.max(...xs.flatMap(x => [Math.abs(x.lo), Math.abs(x.hi)]))));
  /** The estimate and its range. Without a clear direction the number steps back: it is only a best guess. */
  const est = (x, k, says) => k === 'unclear' ? `<p class="est guess">${says ? `<b style="color:${STATUS[k].c}">${says}</b> ` : ''}<span>Best guess ${sg(x.pct)}% a month,</span> <span>${range(x)}</span></p>` : `<p class="est"><b style="color:${STATUS[k].c}">${sg(x.pct)}% a month</b> <span>${range(x)}</span></p>`;
  const NEEDS = 'An answer needs at least <b>4 sessions of the same lift</b>, over 10 days or more, on <b>two lifts</b>. About 10 weeks of regular training gives a much firmer answer. With less, the app tells you what is missing.';
  const dot = k => `<i class="dot" style="background:${STATUS[k].c}"></i>`;

  /* ---------- answer ---------- */
  // What the range means. The estimate, its range and the definition are written out beside the bar.
  const MEANING = {
    yes: 'The whole range is above zero.',
    no: 'The whole range is below zero.',
    steady: 'There is no clear change. A slow gain, around 1% a month, could still be hiding in that range.',
    mixed: 'Your best sets and your average sets don’t agree yet.',
    unclear: 'The range includes zero, so this could be noise.'
  };
  function head(O) {
    const per = S.period, v = per ? H.pastVerdict(O) : H.verdict(O), c = STATUS[v.k].c;
    const body = O.lo == null ? `<p class="lead">${v.p}</p>` : `
      ${est(O, v.k)}
      ${H.rangeBar(O.lo, O.hi, O.pct, c, axis([O]))}
      <p class="def">Estimated 1-rep max, ${span()}, ${plural(O.n, 'lift')}.</p>
      <p class="mean">${per && O.verdict === 'steady' ? 'There is no clear change in this period.' : MEANING[O.verdict]}${!per && O.daysSince >= 10 ? ` Your last workout was ${O.daysSince} days ago.` : ''}</p>`;
    const line = S.M.sessions.length ? timeline() : '';
    return `<div class="s-head"><p class="q">${per ? 'Did I actually get stronger?' : 'Am I actually getting stronger?'}${S.demo ? '<span class="demo-pill">DEMO DATA</span>' : ''}</p>${S.M.sessions.length ? perButton() : ''}<h1 tabindex="-1">${esc(v.h)}</h1>${body}${line}</div>`;
  }
  function action() {
    const a = H.nextAction(S.M, S.unit); if (!a) return '';
    return `<section class="s-go" aria-labelledby="go-t"><p class="kicker">Do this next</p><h2 id="go-t">${esc(a.title)}</h2><p>${esc(a.why)}</p>
      <button type="button" class="btn pri" data-lift="${esc(a.ex.id)}">See this lift</button><p class="fine">Suggestion from your log, not coaching or medical advice.</p></section>`;
  }
  function figure(T) {
    const fills = {}, by = {}; for (const m in MUSCLE) { const k = T[m] ? T[m].status : 'none'; if (T[m]) fills[m] = STATUS[k].c; (by[k] = by[k] || []).push(m); }
    const btn = m => `<button type="button" data-muscle="${m}">${MUSCLE[m]}</button>`;
    const here = new Set(F.side(S.view).map(m => T[m] ? T[m].status : 'none')), name = k => k === 'none' ? 'Not enough data' : STATUS[k].label;
    const legend = !V().exercises.length ? '' : `<ul class="legend" aria-label="What the colours mean">${ORDER.concat('none').filter(k => here.has(k)).map(k => `<li>${k === 'none' ? '<i class="dot" style="background:#0B7F9C"></i>' : dot(k)}${name(k)}</li>`).join('')}</ul>`;
    return `<section class="s-fig" aria-label="Strength by muscle"><div class="s-lab"><div class="tabs" role="group" aria-label="Side of the figure">${['front', 'back'].map(v => `<button type="button" data-view="${v}" class="${S.view === v ? 'on' : ''}" aria-pressed="${S.view === v}">${v === 'front' ? 'Front' : 'Back'}</button>`).join('')}</div>${V().exercises.length ? '<span class="small dim">Tap a muscle</span>' : ''}</div>
      <div class="s-body">${F.fig(S.view, fills, { pick: 'data-muscle' })}${legend}</div>
      ${!V().exercises.length ? '' : `<dl class="mus">${ORDER.concat('none').filter(k => by[k]).map(k => `<div><dt>${k === 'none' ? '<i class="dot" style="background:#0B7F9C"></i>' : dot(k)}${name(k)}</dt><dd>${by[k].map(btn).join('')}</dd></div>`).join('')}</dl>`}</section>`;
  }

  /* ---------- lifts ---------- */
  /** What a lift without a trend is missing. */
  function missing(ex) {
    const A = ex.A;
    if (S.period && A.need) return `Only ${plural(A.n, 'session')} in this period. A trend needs 4.`;
    if (A.status === 'inactive') return `Last done ${plural(A.daysSince, 'day')} ago. A new trend needs 4 sessions.`;
    if (A.need) return `${plural(A.need, 'more session')} and it gets a trend.`;
    return 'Its sessions are too close together. A trend needs at least 10 days between the first and the last.';
  }
  /** Scale of the bars in a list. One very new lift, with a huge range, must not squash all the others: its bar is cut instead. */
  const listAxis = As => { const m = As.map(A => Math.max(Math.abs(A.lo), Math.abs(A.hi))); return Math.min(axis(As), Math.max(8, Math.ceil(2 * TL.median(m)))); };
  const mini = (A, ax) => { const P = x => Math.max(0, Math.min(100, (x + ax) / (2 * ax) * 100)), c = STATUS[A.status].c; return `<span class="mini" aria-hidden="true"><em></em><i style="left:${P(A.lo)}%;width:${Math.max(3, P(A.hi) - P(A.lo))}%;background:${c}"></i><b style="left:${P(A.pct)}%;background:${c}"></b></span>`; };
  function row(ex, ax) {
    const A = ex.A, on = measured(A), note = ex.unit === 'reps' ? ' · reps, not strength' : ex.added ? ' · added weight only' : '';
    return `<div class="lift${on ? '' : ' off'}"><button type="button" data-lift="${esc(ex.id)}"><span><span class="nm">${esc(ex.name)}</span><span class="mt">${on ? `${sg(A.lo)}% to ${sg(A.hi)}%${note}` : missing(ex)}</span></span>${on ? `${mini(A, ax)}<span class="pct${A.status === 'unclear' ? ' guess' : ''}">${sg(A.pct)}%<small>${A.status === 'unclear' ? 'best guess' : 'a month'}</small></span>` : ''}</button></div>`;
  }
  function lifts() {
    const E = V().exercises.filter(ex => ORDER.includes(ex.A.status)); if (!E.length) return '';
    const on = E.filter(ex => measured(ex.A)), As = on.map(ex => ex.A), ax = on.length ? listAxis(As) : 8;
    return `<section class="card" aria-labelledby="li-t"><h2 id="li-t">Your lifts</h2>${on.length ? `<p class="sub">Change a month in estimated 1-rep max, ${S.period ? 'in this period' : 'over up to 10 weeks'}. Each bar is the 95% range, from −${ax}% to +${ax}%, with zero in the middle.${axis(As) > ax ? ' Longer ranges are cut at the edge.' : ''}</p>` : ''}
      ${ORDER.map(k => [k, E.filter(ex => ex.A.status === k).sort((a, b) => measured(a.A) ? Math.abs(b.A.pct) - Math.abs(a.A.pct) : (a.A.need || 0) - (b.A.need || 0))]).filter(([, a]) => a.length).map(([k, a]) => `<h3 class="group-h">${dot(k)}${STATUS[k].label} <span class="dim">${a.length}</span></h3><div class="lifts">${a.map(ex => row(ex, ax)).join('')}</div>`).join('')}</section>`;
  }

  /* ---------- sheets ---------- */
  let from = null;
  function open(title, html) {
    from = document.activeElement; sheet.innerHTML = `<div class="sheet-in" role="dialog" aria-modal="true" aria-labelledby="sh-t"><button type="button" class="icon close" data-close aria-label="Close">×</button><h2 id="sh-t" tabindex="-1">${esc(title)}</h2>${html}</div>`;
    sheet.hidden = false; document.body.style.overflow = 'hidden'; $('#sh-t').focus();
  }
  function close() { if (sheet.hidden) return; sheet.hidden = true; sheet.innerHTML = ''; document.body.style.overflow = ''; if (from && from.isConnected) from.focus(); }

  function muscleSheet(m) {
    const T = trends()[m], all = V().exercises.filter(ex => ex.hm.p.includes(m)), rest = all.filter(ex => !T || !T.lifts.includes(ex));
    const top = T ? `<p class="est"><b style="color:${STATUS[T.status].c}">${STATUS[T.status].label}</b> <span>${sg(T.pct)}% a month, ${range(T)}</span></p>${H.rangeBar(T.lo, T.hi, T.pct, STATUS[T.status].c, axis([T]))}<p class="def">Estimated 1-rep max, ${span()}, ${plural(T.lifts.length, 'lift')}.</p>` : `<p>${all.length ? 'None of these lifts has a strength trend yet.' : `No lift in this ${S.period ? 'period' : 'log'} has ${MUSCLE[m].toLowerCase()} as its main muscle, so there is nothing to measure.`}</p>`;
    const list = (h, a) => a.length ? `<h3>${h}</h3>${a.map(ex => row(ex, axis(all.filter(e => measured(e.A)).map(e => e.A).concat({ lo: 0, hi: 0 })))).join('')}` : '';
    open(MUSCLE[m], top + list(T && T.lifts.length === 1 ? 'The lift that counts' : 'The lifts that count', T ? T.lifts : []) + list('Not counted', rest) + (all.length ? '<p class="fine">A lift counts only for its main muscle, as Hevy’s exercise library lists it.</p>' : ''));
  }
  const src = (t, url) => `<a href="${url}" target="_blank" rel="noopener">${t}</a>`;
  const SIM = [
    ['No real change, 10 sessions', '“Yes” or “no” by mistake in 3%', '97%'], ['No real change, 20 sessions', 'Steady in 72%, wrong in 2%', '98%'],
    ['+1% a month, 10 sessions', 'Can’t tell in 83%, yes in 8%', '97%'], ['+1% a month, 20 sessions', 'Steady in 43%, yes in 13%', '98%'],
    ['+2% a month, 10 sessions', 'Can’t tell in 68%, yes in 28%', '97%'], ['+4% a month, 10 sessions', 'Yes in 87%', '96%'], ['−3% a month, 10 sessions', 'No in 67%', '97%'],
    ['No real change, only 5 sessions', 'Wrong in 8%', '91%'], ['No real change, very uneven days', 'Wrong in 12%', '88%']
  ];
  const how = () => open('How this works and where it can be wrong', `
    <h3>What is measured</h3>
    <p><b>Estimated 1-rep max</b>: the most you could probably lift once, worked out from the weight, reps and RPE you logged. It is not a tested max. Warm-ups and drop sets are left out.</p>
    <p>Each session gives three readings: your best set, the average of your sets, and an average where sets with more volume count more.</p>
    <p><b>Period:</b> the 10 weeks up to the last session of each lift. A break of more than 4 weeks starts again. A trend needs 4 sessions over at least 10 days.</p>
    <p><b>95% range:</b> the monthly change that fits your sessions, allowing for good and bad days. We say “yes” or “no” only when the whole range is on one side of zero and at least two of the three readings agree.</p>
    <p><b>Overall answer:</b> an average of your lifts, where steadier lifts count more. It needs two lifts with external weight.</p>
    <p><b>A period you choose:</b> every session between the two dates counts, also around a break. “Steady” gets stricter over longer periods, because a small monthly change adds up.</p>
    <h3>How much data it needs</h3>
    <p>${NEEDS}</p>
    <p><b>What helps most:</b> doing the same lifts week after week, with similar reps, and logging RPE in Hevy.</p>
    <p><b>No calibration session is needed.</b> Each lift is only compared with itself, so if the formula reads a bit high or low for you, it does so in every session and the change stays about the same, as long as your reps are similar.</p>
    <h3>What Hevy doesn’t know</h3>
    <p>Sleep, food, injuries, technique and range of motion are not in the log. The app can say what changed, not why.</p>
    <h3>How often it is wrong</h3>
    <p>Tested on <b>synthetic data</b>: 600 made-up accounts per row, 6 lifts each. It has not been validated on other people’s real logs.</p>
    <table class="sim"><thead><tr><th>What was really happening</th><th>What the app said</th><th>Range held the truth</th></tr></thead><tbody>${SIM.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <p>So a slow gain is easy to miss: at a real +1% a month with 20 sessions, the app said “steady” far more often than “yes”.</p>
    <h3>From studies</h3>
    <ul>
      <li><b>1-rep max formula.</b> Epley B (1985), Poundage chart, Boyd Epley Workout. We have not seen the original. We read the formula in Reynolds, Gordon and Robergs (2006). Population not stated there.</li>
      <li><b>RPE as reps left in the tank.</b> ${src('Zourdos et al. (2016)', 'https://doi.org/10.1519/JSC.0000000000001049')}: 29 people, 15 experienced and 14 new to the squat.</li>
      <li><b>Strength tests vary from day to day.</b> ${src('Grgic et al. (2020)', 'https://doi.org/10.1186/s40798-020-00260-z')}: a median variation of 4.2% between 1-rep max tests, in 32 studies with 1,595 trained and untrained people. This is context, not where our 5% comes from.</li>
      <li><b>How fast people gain.</b> ${src('Latella et al. (2020)', 'https://doi.org/10.1519/JSC.0000000000003657')}: 1,897 powerlifters, with large differences between people.</li>
      <li><b>Gains slow down.</b> ${src('Steele et al. (2022)', 'https://doi.org/10.1080/02701367.2022.2070592')}: 14,690 people doing minimal training, once a week.</li>
      <li><b>Adding reps is progress too.</b> ${src('Plotkin et al. (2022)', 'https://doi.org/10.7717/peerj.14142')}: 38 trained people aged 18 to 35, 8 weeks, legs only.</li>
    </ul>
    <h3>Our choices</h3>
    <p>These numbers are ours, not from studies:</p>
    <ul>
      <li>First sets under <b>60%</b> of the day’s top weight are treated as warm-ups. First sets under <b>90%</b> that lead to a heavier one don’t count for strength.</li>
      <li>The window is <b>70 days</b>.</li>
      <li>The three readings weigh <b>25, 25 and 50%</b>.</li>
      <li>“Steady” means the whole range is within <b>2.5%</b> a month.</li>
      <li>No lift is trusted to better than <b>0.75</b> points a month, and the overall range is widened <b>1.5</b> times, because your lifts share the same good and bad days.</li>
      <li>We assume a normal swing of <b>5%</b> between days when a lift is too new for a trend.</li>
    </ul>`);
  /* ---------- period ---------- */
  const trends = () => S.P ? S.P.T : TL.muscleTrends(S.M);
  const span = () => S.period ? `${date(S.period.from)} to ${date(S.period.to)}` : 'last 10 weeks of each lift';
  const perButton = () => `<button type="button" class="per" data-period aria-haspopup="dialog">Period: <b>${S.period ? S.period.name || span() : 'Last 10 weeks'}</b> <span aria-hidden="true">▾</span></button>`;
  const iso = t => new Date(t * 864e5).toISOString().slice(0, 10);
  function periodSheet() {
    const first = S.M.sessions[0].t, today = S.M.today, same = p => p ? S.period && S.period.from === p.from && S.period.to === p.to : !S.period;
    const opts = [['Last 10 weeks', null], ...[[91, 'Last 3 months'], [182, 'Last 6 months'], [365, 'Last 12 months']].filter(([d]) => today - d > first).map(([d, name]) => [name, { from: today - d, to: today, name }]), ...(today - first >= 10 ? [['Whole log', { from: first, to: today, name: 'Whole log' }]] : [])];
    const at = S.period || { from: Math.max(first, today - 91), to: today };
    open('Choose a period', `<p>See whether you got stronger between two dates. It applies to the overall answer, the muscles and each lift.</p>
      <div class="chips">${opts.map(([n, p]) => `<button type="button" class="chip${same(p) ? ' on' : ''}" aria-pressed="${!!same(p)}" data-span="${p ? esc(JSON.stringify(p)) : 'now'}">${n}</button>`).join('')}</div>
      <h3>Or choose the dates</h3><div class="dates"><label>From<input type="date" id="p-from" min="${iso(first)}" max="${iso(today)}" value="${iso(at.from)}"></label><label>To<input type="date" id="p-to" min="${iso(first)}" max="${iso(today)}" value="${iso(at.to)}"></label><button type="button" class="btn pri" data-dates>Show this period</button></div>
      <p class="err" id="p-err" role="alert"></p>
      <p class="fine">In a period you choose, every session counts, also the ones before and after a break. “Last 10 weeks” is the answer for today: there, a break of more than 4 weeks starts the trend again.</p>`);
  }
  /** The whole log as a small timeline, with the period on it: drag an end, or the middle to move it. ex: draw that lift's best sets; without it, workouts a week. */
  function timeline(ex) {
    const t0 = S.M.sessions[0].t, t1 = S.M.today, len = t1 - t0; if (len < 21) return '';
    const p = S.period || { from: Math.max(t0, t1 - TL.CFG.windowDays), to: t1 }, X = t => (t - t0) / len * 100, from = Math.max(t0, p.from), to = Math.min(t1, Math.max(p.to, from));
    let shape = '';
    if (ex) {
      const P = ex.recs.filter(r => r.y != null), ys = P.map(r => r.y), lo = Math.min(...ys), h = Math.max(...ys) - lo || 1, segs = [[]];
      P.forEach((r, i) => { if (i && r.t - P[i - 1].t > TL.CFG.gapDays) segs.push([]); segs[segs.length - 1].push(`${X(r.t).toFixed(2)},${(34 - (r.y - lo) / h * 28).toFixed(1)}`); });
      shape = segs.map(s => `<polyline points="${s.length > 1 ? s.join(' ') : s[0] + ' ' + s[0]}" fill="none" stroke="#8FB4C4" stroke-width="1.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('');
    } else {
      const n = Math.ceil((len + 1) / 7), wk = Array(n).fill(0); S.M.sessions.forEach(s => { const i = Math.floor((s.t - t0) / 7); if (i < n) wk[i]++; }); const top = Math.max(...wk), w = 700 / len;
      shape = wk.map((c, i) => c ? `<rect x="${(i * w + w * .12).toFixed(2)}" y="${(38 - c / top * 32).toFixed(1)}" width="${(Math.min(w, 100 - i * w) * .76).toFixed(2)}" height="${(c / top * 32).toFixed(1)}" fill="#4F8398"/>` : '').join('');
    }
    const months = window.TLCharts.monthTicks(t0, t1, 6).filter(([t]) => X(t) > 3 && X(t) < 96).map(([t, l]) => `<span style="left:${X(t).toFixed(2)}%">${l}</span>`).join('');
    const end = (k, t, l) => `<button type="button" class="end" data-end="${k}" role="slider" aria-label="${l} of the period" aria-valuemin="${t0}" aria-valuemax="${t1}" aria-valuenow="${t}" aria-valuetext="${date(t)}" style="left:${X(t).toFixed(2)}%"></button>`;
    return `<div class="tl" data-t0="${t0}" data-t1="${t1}" data-from="${from}" data-to="${to}"><p class="tl-h"><span>${ex ? 'Whole history of this lift' : 'Workouts a week'} · drag to choose a period</span>${S.period ? '<button type="button" class="lnk" data-span="now">Back to now</button>' : ''}</p>
      <div class="tl-b"><svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">${shape}</svg><i class="off" style="left:0;width:${X(from).toFixed(2)}%"></i><i class="off" style="left:${X(to).toFixed(2)}%;right:0"></i><i class="win" style="left:${X(from).toFixed(2)}%;width:${(X(to) - X(from)).toFixed(2)}%"></i>${end('from', from, 'Start')}${end('to', to, 'End')}</div>
      <div class="tl-m" aria-hidden="true">${months}</div><p class="tl-d" aria-live="polite">${date(from)} to ${date(to)}</p></div>`;
  }
  const MIN = 10; let drag = null;
  /** Moves the ends on the page while dragging; the answer is worked out again when you let go. */
  function place(el, from, to) {
    const t0 = +el.dataset.t0, t1 = +el.dataset.t1, X = t => (t - t0) / (t1 - t0) * 100 + '%', [a, b] = el.querySelectorAll('.off'), w = el.querySelector('.win');
    el.dataset.from = from; el.dataset.to = to; a.style.width = X(from); b.style.left = X(to); w.style.left = X(from); w.style.width = (to - from) / (t1 - t0) * 100 + '%';
    for (const [k, t] of [['from', from], ['to', to]]) { const e = el.querySelector(`[data-end="${k}"]`); e.style.left = X(t); e.setAttribute('aria-valuenow', t); e.setAttribute('aria-valuetext', date(t)); }
    el.querySelector('.tl-d').textContent = `${date(from)} to ${date(to)}`;
  }
  /** kind: from, to or move. d: days moved since the start values. */
  function shift(el, kind, from, to, d) {
    const t0 = +el.dataset.t0, t1 = +el.dataset.t1, lim = (x, a, b) => Math.max(a, Math.min(b, x));
    if (kind === 'from') from = lim(from + d, t0, to - MIN); else if (kind === 'to') to = lim(to + d, from + MIN, t1); else { d = lim(d, t0 - from, t1 - to); from += d; to += d; }
    place(el, from, to);
  }
  function settle(el, focus) { setPeriod({ from: +el.dataset.from, to: +el.dataset.to }); draw(); if (focus) { const e = $(`.tl [data-end="${focus}"]`); if (e) e.focus({ preventScroll: true }); } }
  document.addEventListener('pointerdown', e => {
    const box = e.target.closest('.tl-b'); if (!box || e.button) return;
    const el = box.parentNode, r = box.getBoundingClientRect(), t0 = +el.dataset.t0, len = el.dataset.t1 - t0, px = t => (t - t0) / len * r.width, x = e.clientX - r.left; let from = +el.dataset.from, to = +el.dataset.to;
    const da = Math.abs(x - px(from)), db = Math.abs(x - px(to)), near = Math.min(da, db) <= 22, kind = near ? (da < db || (da === db && x < px(from)) ? 'from' : 'to') : 'move';
    drag = { el, id: e.pointerId, kind, x: e.clientX, day: len / r.width, from, to, moved: false };
    if (!near && (x < px(from) || x > px(to))) { shift(el, 'move', from, to, Math.round(x * drag.day + t0 - (from + to) / 2)); drag.from = +el.dataset.from; drag.to = +el.dataset.to; drag.moved = true; }
    try { box.setPointerCapture(e.pointerId); } catch (x) { }
    el.classList.add('on');
  });
  document.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const d = Math.round((e.clientX - drag.x) * drag.day); if (d || drag.moved) { drag.moved = true; shift(drag.el, drag.kind, drag.from, drag.to, d); } });
  const drop = ok => e => { if (!drag || e.pointerId !== drag.id) return; const g = drag; drag = null; g.el.classList.remove('on'); if (ok && g.moved && g.el.isConnected) settle(g.el, g.kind === 'move' ? '' : g.kind); else if (g.el.isConnected) draw(); };
  document.addEventListener('pointerup', drop(true)); document.addEventListener('pointercancel', drop(false));
  document.addEventListener('keydown', e => {
    const k = e.target.dataset && e.target.dataset.end; if (!k) return;
    const el = e.target.closest('.tl'), d = { ArrowLeft: -7, ArrowDown: -7, ArrowRight: 7, ArrowUp: 7, PageDown: -30, PageUp: 30, Home: -1e6, End: 1e6 }[e.key]; if (!d) return;
    e.preventDefault(); shift(el, k, +el.dataset.from, +el.dataset.to, d); settle(el, k);
  });
  function choose(p) { setPeriod(p); close(); scroll.answer = 0; draw(true); }
  function chooseDates() {
    const v = id => { const x = $(id).value; return x ? Date.parse(x + 'T00:00:00Z') / 864e5 : NaN; }, from = v('#p-from'), to = v('#p-to');
    const bad = !(isFinite(from) && isFinite(to)) ? 'Fill in both dates.' : to < from ? 'The end date is before the start date.' : to - from < 10 ? 'Choose at least 10 days. With less, there is no trend to measure.' : '';
    if (bad) $('#p-err').textContent = bad; else choose({ from, to });
  }

  /* ---------- lift ---------- */
  const date = t => new Date(t * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const CALL = { up: 'Up', down: 'Down', steady: 'Steady', unclear: 'Can’t tell' };
  /** What would make the answer better. */
  const BETTER = {
    up: 'Nothing is missing for this answer. More sessions will narrow the range.',
    down: 'Nothing is missing for this answer. Check the range again after a few more sessions.',
    steady: 'Nothing is missing for this answer, but a slow gain, around 1% a month, could still be hiding in the range.',
    unclear: 'You have enough sessions, but the range is still too wide. More sessions, with similar reps, will narrow it. Logging RPE in Hevy helps too.'
  };
  /** The chart in three views, and the real sets of the chosen session under it (the last one, until another is tapped). */
  function chartViews(ex, on, st) {
    const kg = ex.unit === 'kg', u = S.unit, R = H.done(ex), w = app.clientWidth - pad(), C = window.TLCharts; if (!R.length) return '';
    const id = ex.id + (S.period ? S.period.from + '-' + S.period.to : ''); if (!S.pick || S.pick.id !== id) S.pick = { id, i: R.length - 1 };
    const at = S.pick.i = Math.min(S.pick.i, R.length - 1), r = R[at], short = t => new Date(t * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const VIEWS = kg ? [['max', 'Est. 1RM'], ['sets', 'Sets'], ['vol', 'Volume']] : [['max', 'Best set'], ['sets', 'Sets'], ['vol', 'Total reps']];
    const mark = o => { for (const p of o.points) { p.pick = R.indexOf(p.r); if (p.pick < 0) p.pick = null; p.on = p.r === r; } return o; };
    const key = (c, t, k = '') => `<span><i${k && ` class="${k}"`} style="background:${c}"></i>${t}</span>`;
    const [chart, keys] = S.chart === 'sets' ? [C.sets({ w, h: w < 760 ? 230 : 290, label: `${ex.name}: ${kg ? `weight in ${u} and reps` : 'reps'} of each set`, fmt: v => H.nf(v, 1), color: '#00D5FF', sel: at, groups: R.map(q => ({ label: short(q.t), sets: q.work.map(s => kg ? { y: H.toU(s.w, u), top: String(s.r) } : { y: s.r }) })) }), key('#00D5FF', kg ? `Each bar is a set: weight in ${u}, reps on top` : 'Each bar is a set, in reps', 'sq')]
      : S.chart === 'vol' ? [C.time(mark(H.volumeChart(ex, u, w))), key('#E6F1F8', kg ? `Weight × reps, all sets added up, in ${u}. It shows work done, not strength` : 'Reps of all sets added up. It shows work done, not strength')]
        : [C.time(mark(H.liftChart(ex, u, w))), key('#E6F1F8', kg ? `Best set of each session, estimated 1-rep max in ${u}` : 'Best set of each session, in reps') + (on ? key(st.c, 'Trend', 'ln') + `<span><i class="sq" style="background:${st.c};opacity:.35"></i>95% range of the trend</span>` : '')];
    const facts = [kg && r.y != null ? `Estimated 1-rep max ${H.fW(r.y, u)}` : '', kg ? `Volume ${H.nf(H.toU(H.volume(r, ex), u), 0)} ${u}` : `${H.volume(r, ex)} reps in total`].filter(Boolean).join(' · ');
    return `<div class="chips views" role="group" aria-label="What the chart shows">${VIEWS.map(([k, l]) => `<button type="button" class="chip${S.chart === k ? ' on' : ''}" aria-pressed="${S.chart === k}" data-chart="${k}">${l}</button>`).join('')}</div>
      ${chart}<div class="keys">${keys}</div>${timeline(S.M.exercises.find(x => x.id === ex.id))}
      <section class="sess" aria-live="polite"><button type="button" class="icon" data-step="${at - 1}" data-dir="-1" aria-label="Earlier session"${at ? '' : ' disabled'}>‹</button>
        <div><p class="when">${date(r.t)}${at === R.length - 1 ? ` <span>Last session${S.period ? ' in this period' : ''}</span>` : ''}</p><ol>${r.work.map(s => `<li>${esc(H.setText(s, u))}</li>`).join('')}</ol><p class="small dim">${facts}</p></div>
        <button type="button" class="icon" data-step="${at + 1}" data-dir="1" aria-label="Later session"${at < R.length - 1 ? '' : ' disabled'}>›</button></section>`;
  }
  function liftScreen(now) {
    const ex = V().exercises.find(x => x.id === now.id && ORDER.includes(x.A.status));
    if (!ex) return `<button type="button" class="back" data-go="answer">‹ All lifts</button><div class="dh"><div><h1 tabindex="-1">${esc(now.name)}</h1></div></div><div class="lift-a">${perButton()}<p class="lead">You didn’t do this lift in this period.</p>${timeline(now)}</div>`;
    const A = ex.A, on = measured(A), st = STATUS[A.status], kg = ex.unit === 'kg', what = kg ? 'Estimated 1-rep max' : 'Reps', plan = S.period ? null : TL.nextPlan(ex, S.M, S.unit), ax = on ? axis(A.metrics.concat(A)) : 8, P = x => (x + ax) / (2 * ax) * 100;
    const answer = on ? `${est(A, A.status, 'No clear direction yet')}${H.rangeBar(A.lo, A.hi, A.pct, st.c, ax)}
        <p class="def">${what}. Based on ${plural(A.win.length, 'session')} between ${date(A.win[0].t)} and ${date(A.last.t)}.</p>`
      : `<p class="lead">${missing(ex)}${A.status === 'early' && A.change != null ? ` So far, the last session is ${sg(A.change)}% versus the first, ${A.beyondNoise ? 'more than' : 'inside'} the normal swing between days.` : ''}</p>`;
    const bar = x => { const c = STATUS[x.call || A.status].c; return `<div class="tr" aria-hidden="true"><em></em><i style="left:${P(x.lo)}%;width:${Math.max(1.5, P(x.hi) - P(x.lo))}%;background:${c}"></i><b style="left:${P(x.pct)}%;background:${c}"></b></div>`; };
    const three = !on ? '' : `<section class="card"><h2>Three readings of the same sessions</h2><p class="sub">Each session is read in three ways. “Up” or “down” needs at least two of them to agree.</p><div class="tri">${A.metrics.map(x => `<div class="t3"><span class="nm">${x.label}</span><span class="v">${sg(x.pct)}% a month</span>${bar(x)}<span class="ct">${CALL[x.call]}</span><span class="ct">${sg(x.lo)}% to ${sg(x.hi)}%</span></div>`).join('')}</div>${A.single ? '<p class="note">Most sessions have only one set, so the three are the same number.</p>' : A.extra ? `<p class="note">Both averages use the first ${plural(A.nSets, 'set')} of each session, so doing an extra set doesn’t look like losing strength.</p>` : ''}</section>`;
    const target = !plan ? '' : `<section class="card"><h2>Next time</h2><p class="tgt">${esc(H.targetText(plan, S.unit))}</p><p class="why">${esc(plan.why)}</p><button type="button" class="btn pri" data-next="${esc(plan.last.title)}">See the whole workout</button><p class="fine">Suggestion from your log, not coaching or medical advice.</p></section>`;
    return `<button type="button" class="back" data-go="answer">‹ All lifts</button>
      <div class="dh"><div><h1 tabindex="-1">${esc(ex.name)}</h1></div>${S.demo ? '<span class="demo-pill">DEMO DATA</span>' : ''}<span class="pill" style="color:${st.c};border-color:${st.c}">${st.label}</span></div>
      <div class="lift-a">${perButton()}${answer}</div>
      ${chartViews(ex, on, st)}
      <div class="two">${three}<div>${on && !S.period ? `<section class="card"><h2>What would make this answer better</h2><p class="sub">${A.status === 'unclear' && A.last.t - A.win[0].t < 28 ? `This is a short history: ${plural(A.win.length, 'session')} in ${A.last.t - A.win[0].t} days. Over so few days, one good or bad session looks like a huge monthly change. Keep doing this lift for a few more weeks, with similar reps.` : A.status !== 'mixed' ? BETTER[A.status] : A.metrics.some(x => x.call === 'up') && A.metrics.some(x => x.call === 'down') ? 'The readings contradict each other: some clearly go up and others clearly go down. More sessions, with a similar number and weight of sets, can settle it.' : 'At least two of the three readings have to show the change clearly, and here they don’t. More sessions can settle it.'}</p></section>` : ''}${target}</div></div>`;
  }
  const pad = () => { const c = getComputedStyle(app); return parseFloat(c.paddingLeft) + parseFloat(c.paddingRight); };

  /* ---------- next workout ---------- */
  const KIND = { up: ['More weight', '#19D3A2'], reps: ['More reps', '#00D5FF'], lower: ['Less weight', '#FF9F5A'], deload: ['Lighter, to recover', '#FF6B5A'], return: ['Coming back', '#9B8CFF'] };
  const ago = d => d === 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago';
  function nextScreen() {
    const n = TL.nextWorkout(S.M); if (!n) return `<div class="center"><h1 tabindex="-1">No workouts yet.</h1><p class="muted">Log your first strength workout in Hevy and the targets for the next one show up here.</p></div>`;
    const opts = S.title && !n.options.includes(S.title) ? n.options.concat(S.title) : n.options, title = opts.includes(S.title) ? S.title : n.guess, W = TL.workoutPlan(S.M, title, S.unit);
    const lit = [...new Set(W.items.flatMap(it => it.ex.hm.p))].filter(m => MUSCLE[m]), back = lit.filter(m => F.spot(m).view === 'back').length >= Math.max(1, lit.length / 2);
    const last = p => { // every working set, also when the weight changed from set to set
      const w = p.last.work.filter(x => x.r > 0 && !x.ramp && x.type !== 'dropset'), kg = x => H.nf(S.unit === 'lb' ? Math.round(H.toU(x.w, 'lb') * 2) / 2 : x.w, 2), same = f => new Set(w.map(f)).size === 1;
      const reps = same(x => x.r) ? `${w[0].r} × ${plural(w.length, 'set')}` : w.map(x => x.r).join(' / ') + ' reps';
      return !w.some(x => x.w > 0) ? reps : same(x => x.w) ? `${kg(w[0])} ${S.unit} × ${reps}` : w.map(x => `${kg(x)} × ${x.r}`).join(', ') + ` (${S.unit} × reps)`;
    };
    return `<div class="nextw"><div class="n-fig" aria-hidden="true">${F.fig(back ? 'back' : 'front', {}, lit.length ? { lit } : {})}</div><div class="n-list">
      <p class="q">Next workout${S.demo ? '<span class="demo-pill">DEMO DATA</span>' : ''}</p><h1 class="huge" tabindex="-1">${esc(title)}</h1>
      <p class="why">${title === n.guess ? 'Of the workouts from your last 4 weeks, the one you haven’t done for longest.' : `Your choice. The suggestion was ${esc(n.guess)}.`}</p>
      ${opts.length > 1 ? `<div class="chips" role="group" aria-label="Choose a workout">${opts.map(t => `<button type="button" class="chip${t === title ? ' on' : ''}" aria-pressed="${t === title}" data-title="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
      <ol class="steps-v">${W.items.map(it => { const k = KIND[it.plan.kind]; return `<li class="step"><i style="background:${k[1]}"></i><div class="nm"><button type="button" data-lift="${esc(it.ex.id)}">${esc(it.name)}</button><span style="color:${k[1]}">${k[0]}</span></div><div class="tgt">${esc(H.targetText(it.plan, S.unit))}</div><p class="why">${esc(it.plan.why)}</p><p class="small dim last">Last time, ${ago(it.plan.days)}: ${esc(last(it.plan))}</p></li>`; }).join('')}</ol>
      <p class="fine">Suggestion from your log, not coaching or medical advice. It doesn’t know about injuries, tiredness or which weights your gym has.</p></div></div>`;
  }

  /* ---------- connect ---------- */
  function connectScreen() {
    const ready = Hevy.oauthReady();
    return `<div class="land"><div>${S.err ? `<p class="warn" role="alert">${esc(S.err)}</p>` : ''}<h1 tabindex="-1">Am I actually getting stronger?</h1>
      <p class="lead">Connect Hevy and get an honest answer: which lifts are really going up, which are just noise, and what to do next.</p>
      <div class="ctas"><button type="button" class="btn pri" data-connect${ready ? '' : ' disabled'}>Connect Hevy</button><button type="button" class="btn ${ready ? 'sec' : 'pri'}" data-demo>Try the demo</button></div>
      ${ready ? '' : '<p class="fine">Connecting Hevy isn’t switched on yet. The demo shows the whole app with made-up workouts.</p>'}
      <p class="needs">${NEEDS}</p>
      <p class="fine">Read-only. We ask for your workouts and the exercise library, to estimate your strength trend. They go from Hevy to this browser and nowhere else. A small service handles the sign-in and never sees your workouts. <a href="privacy.html">Privacy</a></p></div>
      <div class="land-fig">${F.fig('front', {})}</div></div>`;
  }
  const waitScreen = () => S.err ? `<div class="center"><h1 tabindex="-1">Couldn’t load your workouts</h1><p class="err" role="alert">${esc(S.err)}</p><div class="ctas mid"><button type="button" class="btn pri" data-retry>Try again</button><button type="button" class="btn sec" data-demo>Try the demo</button></div></div>`
    : `<div class="center"><div class="spin"></div><h1 tabindex="-1">Reading your log</h1><p class="muted" id="say" role="status">${esc(S.say || 'Loading workouts…')}</p></div>`;

  /* ---------- navigation: #answer, #next, #lift-<id> ---------- */
  const go = h => { if (location.hash.slice(1) === h) draw(true); else location.hash = h; };
  const scroll = {}; let shown = '';
  function route() {
    const h = location.hash.slice(1); if (!S.M) return S.busy ? 'wait' : 'connect';
    let id = null; if (h.startsWith('lift-')) try { id = decodeURIComponent(h.slice(5)); } catch (e) { }
    const ex = id != null && S.M.exercises.find(x => x.id === id && ORDER.includes(x.A.status)); return ex ? { ex } : h === 'next' ? 'next' : 'answer';
  }
  function draw(moved) {
    const r = route(), name = r.ex ? 'lift-' + r.ex.id : r;
    if (!moved) scroll[shown] = window.scrollY;
    document.querySelectorAll('.seg [data-unit]').forEach(b => { const on = b.dataset.unit === S.unit; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('.bar').hidden = $('.seg').hidden = !S.M; document.querySelectorAll('.bar button').forEach(b => { const on = b.dataset.go === (r.ex ? 'answer' : r); b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    const body = r === 'connect' ? connectScreen() : r === 'wait' ? waitScreen() : r === 'next' ? nextScreen() : r.ex ? liftScreen(r.ex)
      : `<div class="scan">${head(S.P ? S.P.O : TL.overall(S.M))}${S.period ? '' : action()}${figure(trends())}</div>${lifts()}<p><button type="button" class="lnk" data-how>How this works and where it can be wrong</button></p>`;
    app.innerHTML = (S.note && S.M ? `<p class="warn" role="status">${esc(S.note)}</p>` : '') + body + '<footer class="f">Independent project, not affiliated with Hevy.</footer>';
    const hits = app.querySelector('.hits'); if (hits) hits.setAttribute('aria-hidden', 'true'); // the names under the figure do the same for keyboards and screen readers
    if (moved) { window.scrollTo(0, name === 'answer' ? scroll.answer || 0 : 0); const t = app.querySelector('h1'); if (t && shown) t.focus({ preventScroll: true }); }
    shown = name;
  }

  /* ---------- data ---------- */
  const use = d => { S.data = TL.normalise(d.workouts, d.templates, Date.now()); S.M = TL.build(S.data); setPeriod(S.period); };
  /** null: now, the last 10 weeks of each lift. Otherwise { from, to, name } in day numbers. */
  function setPeriod(p) { S.period = p; S.P = p ? TL.buildPeriod(S.data, p.from, p.to) : null; }
  const keep = on => { try { on ? sessionStorage.setItem('tl_demo', '1') : sessionStorage.removeItem('tl_demo'); } catch (e) { } };
  function demo() {
    const q = new URLSearchParams(location.search), g = window.TLDemo.generate(Date.now()), few = q.has('few') ? Math.max(0, parseInt(q.get('few'), 10) || 0) : null;
    S.demo = true; S.err = S.note = ''; S.title = S.period = S.P = null; keep(true); use({ workouts: few == null ? g.workouts : few ? g.workouts.slice(-few) : [], templates: g.templates }); draw(true);
  }
  function leave(err) { S.M = S.data = S.period = S.P = null; S.demo = S.busy = false; S.note = ''; S.err = err || ''; S.title = null; keep(false); scroll.answer = 0; history.replaceState(null, '', location.pathname + location.search.replace(/^\?demo.*/, '')); draw(true); }
  /** The saved answer first, then what changed in Hevy. */
  async function load() {
    const c = Hevy.cached(); S.demo = false; S.period = S.P = null; S.err = S.note = ''; S.busy = true; keep(false); if (c) use(c); draw(true);
    try { const d = await Hevy.sync(t => { S.say = t; const el = $('#say'); if (el) el.textContent = t; }); if (S.demo || !Hevy.connected()) return; S.busy = false; use(d); draw(); }
    catch (e) {
      if (S.demo) return;
      if (e.auth) { Hevy.disconnect(true); return leave('Your Hevy sign-in has ended. Please connect again.'); }
      if (c) { S.busy = false; S.note = 'Couldn’t update. Showing your last sync.'; } else S.err = 'The connection failed. What was already loaded is kept, so it carries on from there.';
      draw();
    }
  }

  /* ---------- events ---------- */
  function menu() {
    const m = $('.menu'); if (m) { m.remove(); $('[data-menu]').setAttribute('aria-expanded', 'false'); return; }
    $('.top-r').insertAdjacentHTML('beforeend', `<div class="menu"><button type="button" data-how>How this works</button><a href="privacy.html">Privacy</a>${S.M && S.demo ? '<button type="button" data-leave>Leave the demo</button>' : S.M ? '<button type="button" class="danger" data-off>Disconnect &amp; delete local data</button>' : ''}</div>`); $('[data-menu]').setAttribute('aria-expanded', 'true');
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('button,[data-muscle],[data-step]'), d = b ? b.dataset : {}; if ('menu' in d) return menu(); if ($('.menu')) menu();
    if (!b) { if (e.target === sheet) close(); return; }
    if (d.unit) { S.unit = d.unit; try { localStorage.setItem('tl_prefs', JSON.stringify({ ...prefs, unit: S.unit })); } catch (x) { } if (S.M) draw(); }
    else if (d.view) { S.view = d.view; draw(); $(`[data-view="${d.view}"]`).focus({ preventScroll: true }); }
    else if (d.chart) { S.chart = d.chart; draw(); $(`[data-chart="${d.chart}"]`).focus({ preventScroll: true }); }
    else if (d.step) { S.pick.i = +d.step; draw(); if (d.dir) { const n = $(`.sess [data-dir="${d.dir}"]`), t = n.disabled ? $(`.sess [data-dir="${-d.dir}"]`) : n; t.focus({ preventScroll: true }); } }
    else if (d.muscle) muscleSheet(d.muscle);
    else if (d.lift) { close(); scroll.answer = shown === 'answer' ? window.scrollY : scroll.answer; go('lift-' + encodeURIComponent(d.lift)); }
    else if (d.next) { S.title = d.next; go('next'); }
    else if (d.title) { S.title = d.title; draw(); const c = [...document.querySelectorAll('[data-title]')].find(x => x.dataset.title === d.title); if (c) c.focus({ preventScroll: true }); }
    else if (d.go) { if (d.go === shown) scroll.answer = 0; if (d.go === 'next') S.title = null; go(d.go); }
    else if ('period' in d) periodSheet(); else if (d.span) choose(d.span === 'now' ? null : JSON.parse(d.span)); else if ('dates' in d) chooseDates();
    else if ('demo' in d) demo(); else if ('connect' in d) Hevy.connect(); else if ('retry' in d) load();
    else if ('leave' in d) leave(); else if ('off' in d) open('Disconnect Hevy?', '<p>This deletes the sign-in and every copy of your workouts from this browser. Your Hevy account isn’t changed.</p><p>To take back the access itself, open your profile settings in Hevy, then Apps and AI plugins.</p><button type="button" class="btn pri" data-offnow>Disconnect and delete</button>');
    else if ('offnow' in d) { close(); Hevy.disconnect(); leave(); }
    else if ('how' in d) how(); else if ('close' in d) close();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('.menu')) { menu(); return $('[data-menu]').focus(); }
    if (sheet.hidden) return; if (e.key === 'Escape') return close(); if (e.key !== 'Tab') return;
    const f = [...sheet.querySelectorAll('button,a[href]')], i = f.indexOf(document.activeElement); // keep the focus inside the sheet
    if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  });
  window.addEventListener('hashchange', () => { close(); draw(true); });
  let wide = window.innerWidth, timer; window.addEventListener('resize', () => { if (window.innerWidth === wide) return; wide = window.innerWidth; clearTimeout(timer); timer = setTimeout(() => { if (shown.startsWith('lift-')) draw(); }, 150); }); // the chart is drawn at its real width

  (async () => {
    let back = false; try { back = await Hevy.handleCallback(); } catch (e) { S.err = e.auth || e instanceof TypeError || /Token request|_/.test(e.message) ? 'Hevy sign-in didn’t finish. Please try again.' : e.message; return draw(true); }
    let was = false; try { was = !!sessionStorage.getItem('tl_demo'); } catch (e) { }
    if (!back && (new URLSearchParams(location.search).has('demo') || was)) return demo();
    if (back || Hevy.connected()) return load();
    draw(true);
  })();
})();
