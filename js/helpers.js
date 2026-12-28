/* Words, units and small pieces of the interface. No DOM reads, so it can be tested in Node. */
(function (root) {
  'use strict';
  const TL = typeof module !== 'undefined' && module.exports ? require('./model.js') : root.TLModel;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const STATUS = {
    up: { label: 'Getting stronger', c: '#19D3A2' }, down: { label: 'Slipping', c: '#FF6B5A' }, steady: { label: 'About the same', c: '#A6B8C6' },
    unclear: { label: "Can't tell yet", c: '#9B8CFF' }, mixed: { label: 'Not confirmed', c: '#FF9F5A' }, early: { label: 'Too new to judge', c: '#6A8197' }, inactive: { label: 'Paused', c: '#5E7185' }, none: { label: 'No data', c: '#5E7185' }
  };
  const toU = (kg, unit) => unit === 'lb' ? kg / TL.KG_PER_LB : kg;
  const nf = (x, d) => (Math.round(x * 10 ** d) / 10 ** d).toLocaleString('en-US', { maximumFractionDigits: d });
  const fW = (kg, unit) => nf(toU(kg, unit), unit === 'lb' ? 0 : 1) + ' ' + unit;
  const sg = (x, d = 1) => { const r = Math.round(x * 10 ** d); return (r > 0 ? '+' : r < 0 ? '−' : '') + nf(Math.abs(x), d); };
  const plural = (n, w, p) => n + ' ' + (n === 1 ? w : (p || w + 's'));
  const defaultUnit = lang => /^en-(US|LR|MM)/.test(lang || '') ? 'lb' : 'kg';

  function rangeBar(lo, hi, pct, c, ax) {
    ax = ax || 8; const P = x => Math.max(0, Math.min(100, (x + ax) / (2 * ax) * 100));
    return `<div class="rangebar" role="img" aria-label="Estimate ${sg(pct)}% a month, 95% range ${sg(lo)}% to ${sg(hi)}%"><div class="axis"></div><div class="zero" style="left:50%"></div><div class="band" style="left:${P(lo)}%;width:${Math.max(1.5, P(hi) - P(lo))}%;background:${c}"></div><div class="dot" style="left:${P(pct)}%;background:${c};color:${c}"></div></div><div class="rb-l"><span>−${ax}%/mo</span><span>0</span><span>+${ax}%/mo</span></div>`;
  }

  /** The answer for a period the user chose, in the past tense. */
  function pastVerdict(O) {
    const V = { yes: ['up', 'Yes. You got stronger.'], no: ['down', 'No. Your strength slipped.'], steady: ['steady', 'You held steady.'], mixed: ['mixed', 'Maybe. It isn’t confirmed.'], unclear: ['unclear', 'Can’t tell for this period.'] }[O.verdict];
    if (V) return { k: V[0], h: V[1], p: '' };
    return O.reason === 'empty' ? { k: 'early', h: 'No strength workouts in this period.', p: 'Choose other dates.' }
      : { k: 'early', h: 'Not enough data in this period.', p: O.reason === 'no_weighted' ? 'It has no lifts with external weight.' : `It has ${plural(O.sessions, 'workout')}. An answer needs at least 4 sessions of the same lift, over 10 days or more, on two lifts. Try a longer period.` };
  }

  /** The answer in words: { h: headline, p: explanation (HTML), k: key of STATUS for the colour }. O = TLModel.overall(M) */
  function verdict(O) {
    const over = `Across ${plural(O.n, 'lift')}, over up to 10 weeks of each,`, range = O.lo != null ? `(95% range ${sg(O.lo)}% to ${sg(O.hi)}%)` : '';
    const V = {
      yes: ['up', "Yes. You're getting stronger.", `${over} your estimated strength is rising about <b>${sg(O.pct || 0)}% a month</b> ${range}. The whole range is above zero.`],
      no: ['down', 'No. Your strength is slipping.', `${over} your estimated strength is falling about <b>${sg(O.pct || 0)}% a month</b> ${range}. The whole range is below zero.`],
      steady: ['steady', "You're holding steady.", `${over} the monthly change is between ${sg(O.lo || 0)}% and ${sg(O.hi || 0)}%. There is no clear change. A slow gain, around 1% a month, could still be hiding in that range.`],
      mixed: ['mixed', 'Maybe. It isn’t confirmed.', `${over} the best guess is ${sg(O.pct || 0)}% a month ${range}, but your best sets and your average sets don't agree yet.`],
      unclear: ['unclear', "Can't tell yet, honestly.", `${over} the best guess is ${sg(O.pct || 0)}% a month, but the range runs from ${sg(O.lo || 0)}% to ${sg(O.hi || 0)}%. That includes zero, so it could be noise.`]
    };
    if (V[O.verdict]) { const [k, h, p] = V[O.verdict]; return { k, h, p: p + (O.daysSince >= 10 ? ` Your last workout was ${O.daysSince} days ago.` : '') }; }
    const E = {
      empty: ['No workouts yet.', 'Log your first strength workout in Hevy and come back. The first session of each lift is your baseline.'],
      paused: ['You’ve been away, so there is no current answer.', `Your last strength workout was ${O.daysSince} days ago. About 4 sessions of the same lifts will bring the answer back.`],
      no_weighted: ['We can’t answer this one for you yet.', 'Your log has no lifts with external weight. Bodyweight reps show in each lift, but they don’t give a strength estimate we can trust.'],
      one_lift: ['One lift isn’t the whole picture.', 'Only one lift has enough sessions for a trend. Open it to see how it is going. With a second one, you get an overall answer.'],
      few_sessions: ['Too early to tell, honestly.', `You have ${plural(O.sessions, 'workout')}. A trend needs at least 4 sessions of the same lift over 10 days or more, on two lifts.`]
    };
    let [h, p] = E[O.reason] || E.few_sessions;
    if (O.earlyMedian != null && O.reason === 'few_sessions') p += ` So far your lifts are ${sg(O.earlyMedian)}% versus their first session, ${Math.abs(O.earlyMedian) > 10 ? 'more than' : 'inside'} the normal swing between days.`;
    return { k: 'early', h, p };
  }

  const targetText = (plan, unit) => { const same = new Set(plan.reps).size === 1; return (plan.w > 0 ? `${nf(plan.w, 2)} ${unit} × ` : '') + (same ? `${plan.reps[0]} × ${plural(plan.reps.length, 'set')}` : plan.reps.join(' / ') + ' reps'); };

  /** One thing to do, taken from the log: a lift that is slipping, else one ready for more weight, else the one closest to an answer. */
  function nextAction(M, unit) {
    const live = M.exercises.filter(ex => ex.unit === 'kg' && ex.A.status !== 'inactive');
    const low = live.filter(ex => ex.A.status === 'down').sort((a, b) => a.A.hi - b.A.hi)[0];
    if (low) { const plan = TL.nextPlan(low, M, unit); return { ex: low, plan, title: `Start with ${low.name}`, why: `It is the lift slipping most clearly. Next time: ${targetText(plan, unit)}. ${plan.why}` }; }
    const n = TL.nextWorkout(M), W = n && TL.workoutPlan(M, n.guess, unit), up = W && W.items.find(it => it.plan.kind === 'up');
    if (up) return { ex: up.ex, plan: up.plan, title: `Add weight to ${up.name}`, why: `Next time: ${targetText(up.plan, unit)}. ${up.plan.why}` };
    const near = live.filter(ex => ['early', 'unclear', 'mixed'].includes(ex.A.status)).sort((a, b) => (a.A.need || 0) - (b.A.need || 0) || b.nSess - a.nSess)[0];
    if (near) return { ex: near, plan: TL.nextPlan(near, M, unit), title: `Keep ${near.name} in your plan`, why: near.A.need ? `${plural(near.A.need, 'more session')} and it gets a trend.` : 'It has a history, but the range is still too wide. More sessions will narrow it.' };
    return null;
  }

  /* ---------- what was really done: sessions of one lift with their work sets (warm-ups are already out) ---------- */
  const done = ex => ex.recs.filter(r => r.work.length);
  const fS = (kg, unit) => nf(toU(kg, unit), unit === 'lb' ? 1 : 2); // the exact weight: 41.25 kg stays 41.25
  const setText = (s, unit) => (s.w > 0 ? `${fS(s.w, unit)} ${unit} × ${s.r}` : plural(s.r, 'rep')) + (s.type === 'dropset' ? ' (drop set)' : '');
  /** Weight × reps over all work sets, in kg. For lifts logged with reps only: the total reps. */
  const volume = (r, ex) => TL.sum(r.work.map(s => ex.unit === 'kg' ? s.w * s.r : s.r));

  /** Options for TLCharts.time: volume per session, over the whole history. */
  function volumeChart(ex, unit, w) {
    const kg = ex.unit === 'kg', P = done(ex).map(r => ({ t: r.t, y: kg ? toU(volume(r, ex), unit) : volume(r, ex), r })), br = [];
    for (let i = 1; i < P.length; i++) if (P[i].t - P[i - 1].t > TL.CFG.gapDays) br.push([P[i - 1].t, P[i].t]);
    return { w, h: w < 760 ? 230 : 290, zero: true, label: `${ex.name}: ${kg ? 'volume in ' + unit : 'total reps'} per session`, fmt: v => nf(v, 0), points: P.map(p => ({ t: p.t, y: p.y, r: p.r, tip: nf(p.y, 0) })), line: P, lineC: '#8FB4C4', gap: TL.CFG.gapDays, breaks: br };
  }

  /** Options for TLCharts.time: the history of one lift, its trend and the 95% range of the trend (all three pass through the middle of the window). */
  function liftChart(ex, unit, w) {
    const A = ex.A, kg = ex.unit === 'kg', Y = y => kg ? toU(y, unit) : y, P = A.pts, br = [];
    for (let i = 1; i < P.length; i++) if (P[i].t - P[i - 1].t > TL.CFG.gapDays) br.push([P[i - 1].t, P[i].t]);
    const o = { w, h: w < 760 ? 230 : 290, label: `${ex.name}: ${kg ? 'estimated 1RM in ' + unit : 'reps'} per session`, fmt: v => nf(v, 1), points: P.map(p => ({ t: p.t, y: Y(p.y), r: p.r, tip: nf(Y(p.y), 1) })), line: P.map(p => ({ t: p.t, y: Y(p.y) })), lineC: '#8FB4C4', gap: TL.CFG.gapDays, breaks: br, trendC: STATUS[A.status].c };
    if (A.pct != null && A.status !== 'inactive') {
      const tm = TL.median(A.win.map(p => p.t)), ym = TL.median(A.win.map(p => p.y)), t0 = A.win[0].t, t1 = A.win[A.win.length - 1].t, at = (t, pct) => Y(ym * (1 + pct / 100 * (t - tm) / 30));
      o.trend = [t0, t1].map(t => ({ t, y: at(t, A.pct) }));
      o.band = [t0, tm, t1].map(t => ({ t, lo: Math.min(at(t, A.lo), at(t, A.hi)), hi: Math.max(at(t, A.lo), at(t, A.hi)) }));
    }
    return o;
  }

  const api = { esc, STATUS, toU, nf, fW, sg, plural, defaultUnit, rangeBar, verdict, pastVerdict, targetText, nextAction, liftChart, volumeChart, volume, done, setText, fS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TLHelpers = api;
})(typeof window !== 'undefined' ? window : globalThis);
