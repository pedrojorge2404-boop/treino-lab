/* TREINO.lab — models (pure functions, no DOM). Works in the browser (window.TLModel) and in Node (tests).
 *
 * Two questions, two models:
 *  Progress  — is each lift really going up, or is it noise?  (robust trend + honest margin)
 *  Next      — what should I lift next time?                  (double progression)
 *
 * Everything here is an estimate from logged sets. The UI says so, and says when there is not enough data.
 */
(function (root) {
  'use strict';
  const DAY = 864e5;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sum = a => a.reduce((s, x) => s + x, 0);
  const mean = a => (a.length ? sum(a) / a.length : null);
  const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const KG_PER_LB = 0.45359237;

  /** local calendar day number (days since 1970-01-01 in the user's time zone) */
  function dayNum(d) { const x = d instanceof Date ? d : new Date(d); return Math.floor((x.getTime() - x.getTimezoneOffset() * 6e4) / DAY); }
  /** Epley estimated one-rep max */
  const brz = () => CFG.formula === 'brzycki';
  function e1rm(w, r) { if (!(w > 0) || !(r > 0)) return null; return r === 1 ? w : brz() ? w * 36 / (37 - Math.min(r, 30)) : w * (1 + r / 30); }
  /** The same formula the other way round: reps you could do with w, and weight for r reps. */
  const repsFor = (max, w) => brz() ? 37 - 36 * w / max : 30 * (max / w - 1);
  const weightFor = (max, r) => max / e1rm(1, r);

  /* ------------------------------------------------------------------ muscles */
  // Hevy muscle groups → regions drawn on the body figure.
  const HEVY_TO_REGION = {
    chest: 'chest', shoulders: 'shoulders', biceps: 'biceps', forearms: 'forearms', abdominals: 'abs',
    quadriceps: 'quads', adductors: 'quads', triceps: 'triceps', lats: 'back', upper_back: 'back', traps: 'back', neck: 'back',
    lower_back: 'lowerback', glutes: 'glutes', abductors: 'glutes', hamstrings: 'hamstrings', calves: 'calves'
  };
  const REGION_LABEL = { chest: 'Chest', back: 'Back', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', abs: 'Abs', lowerback: 'Lower back', glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves' };
  const REGIONS = Object.keys(REGION_LABEL);

  // Fallback when a template has no muscle data (should be rare with Hevy's library).
  const NAME_RULES = [ // first match wins. Hevy muscle groups: main, secondary
    [/reverse (pec|fly)|rear delt|face pull/, 'shoulders', 'upper_back traps'], [/close.?grip bench|jm press/, 'triceps', 'chest shoulders'],
    [/(leg|hamstring) curl|nordic/, 'hamstrings', 'calves'], [/wrist curl|reverse (grip )?curl|farmer|hand grip/, 'forearms', ''], [/hip thrust|glute/, 'glutes', 'hamstrings'],
    [/abduct/, 'abductors', 'glutes'], [/adduct/, 'adductors', ''], [/calf/, 'calves', ''], [/hammer|curl|bicep/, 'biceps', 'forearms'],
    [/tricep|push.?down|skull|french press|kickback|overhead extension/, 'triceps', ''], [/romanian|rdl|stiff|straight.?leg|good morning/, 'hamstrings', 'glutes lower_back'],
    [/deadlift/, 'glutes', 'hamstrings lower_back quadriceps traps'], [/back extension|hyperextension|superman/, 'lower_back', 'glutes hamstrings'], [/leg extension/, 'quadriceps', ''],
    [/lunge|split squat|bulgarian|step.?up/, 'quadriceps', 'glutes adductors hamstrings'], [/squat|leg press|hack|pendulum/, 'quadriceps', 'glutes adductors'], [/shrug/, 'traps', ''],
    [/upright row|lateral raise|side raise|front raise/, 'shoulders', 'traps'], [/overhead press|shoulder press|military|arnold|\bohp\b/, 'shoulders', 'triceps'],
    [/pull.?over|straight.?arm/, 'lats', 'triceps'], [/archer/, 'upper_back', 'lats biceps'], [/\by.?raise|(internal|external).*rotation|rotator/, 'shoulders', 'upper_back traps'], [/pull.?down|pull.?up|chin.?up|lat pull/, 'lats', 'biceps upper_back'], [/meadows|\brows?\b/, 'upper_back', 'lats biceps'],
    [/fly|pec deck|butterfly|cross.?over/, 'chest', 'shoulders'], [/bench|chest press|push.?up|floor press/, 'chest', 'triceps shoulders'], [/dip/, 'chest', 'triceps shoulders'],
    [/crunch|sit.?up|(leg|knee) raise|plank|ab wheel|rollout|abdominal|twist|oblique|wood.?chop|side bend|pallof|hollow|toes to bar|dead bug|\babs?\b/, 'abdominals', '']
  ];
  const CARDIO = /treadmill|\brun(ning)?\b|cycling|\bbike\b|elliptical|walking|\bstair|rowing machine|swimming|hiking|jump rope|cardio|hiit|football|soccer|air bike|climbing/;
  const byName = name => { const n = String(name || '').toLowerCase(), r = NAME_RULES.find(x => x[0].test(n)); return r ? { p: [r[1]], s: r[2] ? r[2].split(' ') : [] } : { p: [], s: [] }; };
  const regionsOf = g => { const p = [...new Set(g.p.map(m => HEVY_TO_REGION[m]).filter(Boolean))]; return { p, s: [...new Set(g.s.map(m => HEVY_TO_REGION[m]).filter(m => m && !p.includes(m)))] }; };
  /** Hevy's own muscle groups (finer than the regions on the recovery figure), for volume, calendar and order analysis. */
  function hevyMuscles(tpl, name) {
    const fix = m => m === 'neck' ? 'traps' : m, known = m => HEVY_TO_REGION[m];
    if (!tpl || !(tpl.primary_muscle_group || (tpl.secondary_muscle_groups || []).length)) return byName(name);
    const p = [tpl.primary_muscle_group].filter(known).map(fix);
    return { p, s: [...new Set((tpl.secondary_muscle_groups || []).filter(known).map(fix))].filter(m => !p.includes(m)) };
  }
  const musclesOf = (tpl, name) => regionsOf(hevyMuscles(tpl, name));
  const isCardio = (e, tpl) => tpl && tpl.primary_muscle_group ? tpl.primary_muscle_group === 'cardio' : !(e.sets || []).some(s => s.weight_kg > 0 || s.reps > 0) && ((e.sets || []).some(s => s.distance_meters > 0) || CARDIO.test(String(e.title || '').toLowerCase()));

  /* ------------------------------------------------------------------ normalise Hevy data */
  /**
   * workouts: Hevy API workout objects. templates: map id → exercise template.
   * Returns the model input: sessions sorted by time, each with exercises and their sets.
   */
  function normalise(workouts, templates, now) {
    templates = templates || {};
    const sessions = (workouts || []).filter(w => w && w.start_time).map(w => {
      const start = new Date(w.start_time), end = new Date(w.end_time || w.start_time);
      return {
        id: w.id, title: (w.title || 'Workout').trim(), routineId: w.routine_id || null,
        start: start.getTime(), end: end.getTime(), t: dayNum(start), light: !!w.light,
        exercises: (w.exercises || []).filter(e => !isCardio(e, templates[e.exercise_template_id])).map((e, i) => {
          const tpl = templates[e.exercise_template_id];
          return {
            tid: e.exercise_template_id || e.title, name: (e.title || (tpl && tpl.title) || 'Exercise').trim(), order: e.index != null ? e.index : i,
            type: (tpl && tpl.type) || null, mus: musclesOf(tpl, e.title), hm: hevyMuscles(tpl, e.title), light: !!(e.light || w.light),
            sets: (e.sets || []).map((s, k) => ({ idx: s.index != null ? s.index : k, type: s.type || 'normal', w: s.weight_kg != null ? +s.weight_kg : 0, r: s.reps != null ? +s.reps : 0, rpe: s.rpe != null ? +s.rpe : null }))
          };
        })
      };
    }).filter(s => s.exercises.length).sort((a, b) => a.start - b.start); // cardio is not analysed, so a cardio-only workout is left out
    return { sessions, now: now || Date.now() };
  }

  /* ------------------------------------------------------------------ build per-exercise history */
  const CFG = { maxReps: 15, gapDays: 28, inactiveDays: 42, rpeBase: 8.5, windowDays: 70, steadyBand: 2.5, seFloor: 0.75, noise: 5, horizon: 56, formula: 'epley', useRpe: true, dropsets: false };
  const DEFAULTS = { ...CFG };
  /** Your settings on top of the defaults. Only known keys, and numbers inside a sane range. */
  const LIMITS = { maxReps: [5, 30], gapDays: [10, 90], inactiveDays: [14, 180], steadyBand: [0.5, 5], horizon: [14, 120] };
  function configure(o) {
    Object.assign(CFG, DEFAULTS); o = o || {};
    for (const k in LIMITS) if (o[k] != null && isFinite(o[k])) CFG[k] = clamp(+o[k], ...LIMITS[k]);
    if (o.formula === 'brzycki') CFG.formula = 'brzycki'; if (o.useRpe === false) CFG.useRpe = false; if (o.dropsets === true) CFG.dropsets = true;
  }

  const hasRpe = s => CFG.useRpe && s.rpe >= 6 && s.rpe <= 10;
  /** Reps you could have done: a set of 8 at RPE 8 had 2 more in the tank, so it counts as 10. usual = the RPE assumed when it isn't logged. */
  const effReps = (s, usual) => s.r + 10 - (hasRpe(s) ? s.rpe : usual);
  /** RPE for the sets of one session without it: the average of that day's logged sets, or else this lift's median. Never logged → 10, the plain formula. */
  function usualRpe(sets, exMedian) { const l = sets.filter(hasRpe).map(s => s.rpe); return l.length ? mean(l) : exMedian; }

  /** Three readings of the same session. y: best set · mean: average of all working sets · wmean: average weighted by each set's volume. */
  const METRICS = [['y', 'Best set', 0.25], ['mean', 'Average of your sets', 0.25], ['wmean', 'Volume-weighted average', 0.5]]; // last: share of the strength score
  function setMetrics(r, es, vol) { r.es = es; r.vol = vol; r.nValid = es.length; r.y = es.length ? Math.max(...es) : null; averages(r, es.length); }
  /** Both averages over the first n sets, so doing an extra set doesn't look like losing strength. */
  function averages(r, n) {
    const es = r.es.slice(0, n), vol = r.vol.slice(0, n);
    r.mean = es.length ? mean(es) : null;
    r.wmean = es.length ? sum(es.map((e, i) => e * vol[i])) / sum(vol) : null;
  }
  /** How many sets to compare: what nearly every recent session has (lower quartile), at least 2 if you usually do 2 or more. */
  function commonSets(win) { const n = win.map(p => p.r.nValid).sort((a, b) => a - b); return Math.max(n[Math.floor(n.length / 4)], Math.min(2, median(n))); }

  /** Warm-ups count in nothing, even when logged as normal sets. Leading sets under 60% of the day's top weight, without RPE 7.5+, are dropped.
   *  Leading sets under 90% that lead up to a heavier one are 'ramp': they stay as training volume, not as a strength reading or a target. */
  function workSets(sets) {
    const v = sets.filter(s => s.type !== 'warmup' && s.r > 0).sort((a, b) => a.idx - b.idx).map(s => ({ ...s })), top = Math.max(0, ...v.map(s => s.w || 0));
    while (v.length > 1 && top > 0 && v[0].w > 0 && v[0].w < top * 0.6 && !(v[0].rpe >= 7.5)) v.shift();
    for (let i = 0; i < v.length; i++) { if (top > 0 && v[i].w < top * 0.9 && v.slice(i + 1).some(s => s.w > v[i].w)) v[i].ramp = true; else break; }
    return v;
  }

  function build(data) {
    const today = dayNum(data.now), byEx = new Map();
    for (const ss of data.sessions) {
      for (const e of ss.exercises) {
        if (/assisted/.test(e.type || '') || /assisted/i.test(e.name)) continue; // less weight = harder; skip rather than mislead
        const work = workSets(e.sets);
        let ex = byEx.get(e.tid);
        if (!ex) { ex = { id: e.tid, name: e.name, mus: e.mus, hm: e.hm, recs: [], unit: null, added: e.type === 'bodyweight_weighted', off: e.off || 0, k: e.k || 0 }; byEx.set(e.tid, ex); }
        ex.name = e.name; // latest name wins
        ex.recs.push({ sid: ss.id, t: ss.t, end: ss.end, title: ss.title, work, nWork: work.length, light: !!e.light, via: e.via || null, nEx: ss.exercises.length });
      }
    }
    const exercises = [];
    for (const ex of byEx.values()) {
      ex.unit = ex.recs.some(r => r.work.some(s => s.w > 0)) ? 'kg' : (ex.recs.some(r => r.work.length) ? 'reps' : null);
      if (!ex.unit) continue;
      const logged = ex.recs.flatMap(r => r.work.filter(hasRpe).map(s => s.rpe));
      ex.rpe = ex.unit === 'kg' && logged.length ? median(logged) : null;
      for (const r of ex.recs) {
        if (ex.unit === 'reps') { setMetrics(r, r.work.map(s => s.r), r.work.map(s => s.r)); continue; }
        const cand = r.work.filter(s => s.w > 0 && !s.ramp && (CFG.dropsets || s.type !== 'dropset'));
        let valid = cand.filter(s => s.r <= CFG.maxReps); if (!valid.length) valid = cand;
        const usual = usualRpe(r.work, ex.rpe || 10);
        setMetrics(r, valid.map(s => e1rm(s.w + ex.off, effReps(s, usual))), valid.map(s => (s.w + ex.off) * s.r)); // with any bar the log leaves out
      }
      for (const r of ex.recs) if (r.light) r.y = r.mean = r.wmean = null; // lighter on purpose: sets still count as volume, but not as strength
      ex.recs.sort((a, b) => a.end - b.end);
      ex.first = ex.recs[0].t; ex.last = ex.recs[ex.recs.length - 1].t; ex.nSess = ex.recs.length;
      exercises.push(ex);
    }
    const M = { sessions: data.sessions, exercises, today, now: data.now };
    for (const ex of exercises) ex.A = progress(ex, M);
    return M;
  }

  /* ------------------------------------------------------------------ progress */
  // t quantiles (two-sided 95%) for the slope margin
  const T975 = [[1, 12.71], [2, 4.303], [3, 3.182], [4, 2.776], [5, 2.571], [6, 2.447], [8, 2.306], [10, 2.228], [15, 2.131], [20, 2.086], [30, 2.042], [60, 2.0], [1e9, 1.96]];
  function tq(df) { if (df < 1) df = 1; for (let i = 0; i < T975.length; i++) if (df <= T975[i][0]) { if (!i) return T975[0][1]; const [d0, v0] = T975[i - 1], [d1, v1] = T975[i]; return v0 + (v1 - v0) * (df - d0) / (d1 - d0); } return 1.96; }
  function ols(xs, ys) {
    const n = xs.length, xb = mean(xs), yb = mean(ys); let sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) { sxx += (xs[i] - xb) ** 2; sxy += (xs[i] - xb) * (ys[i] - yb); }
    const b = sxx > 0 ? sxy / sxx : 0, a = yb - b * xb; let rss = 0; for (let i = 0; i < n; i++) rss += (ys[i] - a - b * xs[i]) ** 2;
    const s = n > 2 ? Math.sqrt(rss / (n - 2)) : 0; return { a, b, n, s, xb, sxx, seB: sxx > 0 ? s / Math.sqrt(sxx) : Infinity };
  }

  const CLEAR = ['up', 'down', 'steady', 'mixed', 'unclear']; // statuses with a measured trend
  /** Robust monthly change of a series of points, with its 95% range. */
  function trend(win) {
    const f = ols(win.map(p => p.t), win.map(p => p.y)), mu = mean(win.map(p => p.y)), sl = [];
    for (let i = 0; i < win.length; i++) for (let j = i + 1; j < win.length; j++) if (win[j].t > win[i].t) sl.push((win[j].y - win[i].y) / (win[j].t - win[i].t));
    const slope = sl.length ? median(sl) : f.b; // Theil–Sen: one odd session can't drag the line
    const pct = slope * 30 / mu * 100, pm = isFinite(f.seB) ? tq(win.length - 2) * f.seB * 30 / mu * 100 : null; // ± margin (95%)
    return { slope, mu, fit: f, pct, pm, lo: pct - (pm || 0), hi: pct + (pm || 0), sure: pm != null };
  }
  /** What one range says on its own. */
  const call = x => x.sure !== false && x.lo > 0 ? 'up' : x.sure !== false && x.hi < 0 ? 'down' : x.lo > -CFG.steadyBand && x.hi < CFG.steadyBand ? 'steady' : 'unclear';
  /** Strength score: each metric adds its monthly change × its share. pm = margin of the blend. */
  function score(metrics, pm) {
    const pct = sum(metrics.map(x => x.share * x.pct));
    return { pct, pm, lo: pct - (pm || 0), hi: pct + (pm || 0), sure: pm != null };
  }
  /** The score decides, and at least two of the three metrics must clearly say the same on their own, with none clearly saying the opposite. If not: 'mixed', not confirmed. */
  function decide(sc, metrics) {
    const c = call(sc), n = k => metrics.filter(x => x.call === k).length;
    if (c === 'up' || c === 'down') return n(c) >= 2 && !n(c === 'up' ? 'down' : 'up') ? c : 'mixed';
    return c === 'unclear' && n('up') + n('down') > 0 ? 'mixed' : c;
  }
  /**
   * Status of one lift, from the strength score of the last ~10 weeks.
   *  up / down — the whole 95% range of the score is above / below zero, at least two metrics clearly agree on their own and none says the opposite
   *  steady    — the whole 95% range of the score sits inside ±2.5%
   *  mixed     — a rise or a drop shows up, but it isn't confirmed
   *  unclear   — enough sessions, but the ranges are too wide to call
   *  early     — fewer than 4 sessions (or under 10 days): compare first vs last against normal day-to-day noise (±5%)
   *  inactive  — not trained for 6 weeks
   */
  function progress(ex, M) {
    const pts = ex.recs.filter(r => r.y != null).map(r => ({ t: r.t, y: r.y, r }));
    const A = { n: pts.length, pts, status: 'none', unit: ex.unit };
    if (!pts.length) return A;
    let s0 = 0; for (let i = 1; i < pts.length; i++) if (pts[i].t - pts[i - 1].t > CFG.gapDays) s0 = i; // a long break restarts the trend
    const seg = pts.slice(s0), last = pts[pts.length - 1];
    A.seg = seg; A.last = last; A.daysSince = M.today - last.t;
    A.best = pts.reduce((b, p) => (p.y >= b.y ? p : b), pts[0]);
    let win = seg.filter(p => p.t >= last.t - CFG.windowDays); if (win.length < 4) win = seg.slice(-6);
    A.win = win;
    A.nSets = commonSets(win); ex.recs.forEach(r => { if (!r.light) averages(r, A.nSets); });
    A.extra = win.some(p => p.r.nValid > A.nSets);
    if (win.length >= 4 && win[win.length - 1].t - win[0].t >= 10) {
      A.metrics = METRICS.map(([k, label, share]) => { const T = trend(win.map(p => ({ t: p.t, y: p.r[k] }))); return { k, label, share, ...T, call: call(T) }; });
      const b = A.metrics[0].slope; // the chart and the goal follow the best set, the number is the score
      A.slope = b;
      const S = trend(win.map(p => ({ t: p.t, y: sum(A.metrics.map(x => x.share * p.r[x.k] / x.mu)) }))); // the three blended session by session: gives the margin
      Object.assign(A, score(A.metrics, S.pm));
      A.single = win.filter(p => p.r.nValid > 1).length < win.length / 2; // mostly one set a session: the three are the same number
      A.status = decide(A, A.metrics);
      // line for charts: Theil–Sen line through the median point of the window
      const tm = median(win.map(p => p.t)), ym = median(win.map(p => p.y));
      A.line = t => ym + b * (t - tm);
    } else {
      const first = seg[0];
      A.status = 'early';
      A.need = Math.max(0, 4 - seg.length); // 0: enough sessions, but too close together
      if (seg.length >= 2) {
        A.change = (last.y / first.y - 1) * 100;
        A.beyondNoise = Math.abs(A.change) > 2 * CFG.noise; // two typical day-to-day swings
      }
    }
    if (A.daysSince > CFG.inactiveDays) A.status = 'inactive';
    return A;
  }

  /** Strength score of a group of lifts. Steadier lifts weigh more (inverse variance, with a floor on the error so one lucky lift can't dominate).
   *  Every metric uses the same lift weights, so the three contributions still add up to the score.
   *  Lifts are not independent (same person, same sleep), so the ranges are widened ×1.5. */
  function poolAll(list) {
    const one = list.length === 1, se = x => Math.max(CFG.seFloor, (x.pm != null ? x.pm : 10) / 2), w = list.map(ex => 1 / se(ex.A) ** 2), W = sum(w);
    const blend = get => {
      const xs = list.map(ex => get(ex.A)), pct = sum(xs.map((x, i) => w[i] * x.pct)) / W;
      const pm = one ? xs[0].pm : 1.96 * Math.sqrt(sum(xs.map((x, i) => (w[i] * se(x)) ** 2))) / W * 1.5;
      return { pct, pm, lo: pct - (pm || 0), hi: pct + (pm || 0), sure: pm != null };
    };
    const metrics = METRICS.map(([k, label, share], i) => { const P = blend(A => A.metrics[i]); return { k, label, share, ...P, call: call(P) }; }), S = blend(A => A);
    return { ...S, metrics, status: decide(S, metrics) };
  }

  /** "Am I actually getting stronger?" — pooled answer across lifts with a measurable trend. */
  function overall(M) {
    const act = M.exercises.filter(ex => ex.A && CLEAR.includes(ex.A.status) && ex.unit === 'kg' && !ex.added); // added weight alone (+5 → +10 kg) would read as +100%
    const counts = { up: 0, down: 0, steady: 0, mixed: 0, unclear: 0, early: 0, inactive: 0 };
    for (const ex of M.exercises) if (counts[ex.A.status] != null) counts[ex.A.status]++;
    const out = { counts, n: act.length, sessions: M.sessions.length };
    if (M.sessions.length) out.daysSince = M.today - M.sessions[M.sessions.length - 1].t;
    if (act.length < 2) {
      out.verdict = 'early';
      const kg = M.exercises.filter(ex => ex.unit === 'kg' && !ex.added);
      out.reason = !M.sessions.length ? 'empty' : out.daysSince > CFG.inactiveDays ? 'paused' : !kg.length ? 'no_weighted' : act.length === 1 ? 'one_lift' : 'few_sessions';
      const early = M.exercises.filter(ex => ex.A.status === 'early' && ex.A.change != null && ex.unit === 'kg' && !ex.added);
      if (early.length) { out.earlyMedian = median(early.map(ex => ex.A.change)); out.earlyN = early.length; }
      return out;
    }
    Object.assign(out, poolAll(act));
    out.verdict = { up: 'yes', down: 'no' }[out.status] || out.status;
    return out;
  }

  /** The same question per muscle, for the figure (same keys as figure.js): every kg lift with a measured trend whose PRIMARY muscle it is. null = no answer, leave it grey. */
  function muscleTrends(M) {
    const out = {};
    for (const g of Object.keys(HEVY_TO_REGION).filter(k => k !== 'neck')) { const list = M.exercises.filter(ex => ex.unit === 'kg' && !ex.added && CLEAR.includes(ex.A.status) && ex.hm.p.includes(g)); out[g] = list.length ? { ...poolAll(list), lifts: list } : null; }
    return out;
  }

  /** The same answers for the days from..to (day numbers), chosen by the user: every session in between counts, so a break doesn't restart the trend and nothing is 'paused'.
   *  Over a longer time the same total change is a smaller one per month, so "steady" gets narrower in proportion, and the floor on a lift's error more slowly (square root). */
  function buildPeriod(data, from, to) {
    const keep = { ...CFG }, k = Math.min(1, CFG.windowDays / Math.max(1, to - from));
    try {
      Object.assign(CFG, { windowDays: Infinity, gapDays: Infinity, inactiveDays: Infinity, steadyBand: CFG.steadyBand * k, seFloor: CFG.seFloor * Math.sqrt(k) });
      const M = build({ sessions: data.sessions.filter(s => s.t >= from && s.t <= to), now: data.now });
      return Object.assign(M, { period: { from, to }, O: overall(M), T: muscleTrends(M) }); // both depend on the settings above
    } finally { Object.assign(CFG, keep); }
  }

  /* ------------------------------------------------------------------ next workout */
  function inferStep(ws, unit) {
    const u = [...new Set(ws.map(w => Math.round(w * 100) / 100))].sort((a, b) => a - b), cnt = {};
    const lo = unit === 'lb' ? 1 : 0.5, hi = unit === 'lb' ? 25 : 10;
    for (let i = 1; i < u.length; i++) { const d = Math.round((u[i] - u[i - 1]) * 100) / 100; if (d >= lo && d <= hi) cnt[d] = (cnt[d] || 0) + 1; }
    const ds = Object.keys(cnt).map(Number).sort((a, b) => a - b);
    const top = u.length ? u[u.length - 1] : 0;
    if (!ds.length) return unit === 'lb' ? (top < 60 ? 2.5 : 5) : (top < 30 ? 1 : 2.5);
    const rep = ds.find(d => cnt[d] >= 2);
    return clamp(rep != null ? rep : ds[0], lo, unit === 'lb' ? 10 : 5);
  }
  function repRange(ex) {
    if (ex.range) return ex.range; // set by you
    const reps = ex.recs.slice(-6).flatMap(r => r.work.filter(s => s.r > 0 && !s.ramp && s.type !== 'dropset').map(s => s.r)).sort((a, b) => a - b);
    if (!reps.length) return { lo: 8, hi: 12 };
    const q = f => reps[Math.min(reps.length - 1, Math.floor(f * reps.length))], med = q(0.5);
    return { lo: Math.max(3, Math.min(q(0.25), med - 2)), hi: Math.max(q(0.75), med + 2) };
  }
  const modeOf = a => { const c = new Map(); a.forEach(x => c.set(x, (c.get(x) || 0) + 1)); let b = null, n = -1; for (const [k, v] of c) if (v > n || (v === n && k > b)) { b = k; n = v; } return b; };
  const toUnit = (kg, unit) => unit === 'lb' ? kg / KG_PER_LB : kg;
  const r2 = x => Math.round(x * 100) / 100;

  /** Target for the next session of one exercise. unit: 'kg' | 'lb' (display unit). */
  function nextPlan(ex, M, unit) {
    unit = unit || 'kg';
    const A = ex.A, done = ex.recs.filter(r => r.work.some(s => s.r > 0)).reverse(), last = done.find(r => !r.light && !r.via) || done[0]; if (!last) return null;
    const rr = repRange(ex), days = M.today - done[0].t;
    const U = kg => unit === 'lb' ? Math.round(toUnit(kg, unit) * 2) / 2 : r2(kg); // lb: Hevy stores kg, round back to the half pound
    const work = last.work.filter(s => s.r > 0 && !s.ramp && s.type !== 'dropset').map(s => ({ ...s, w: U(s.w) }));
    if (!work.length) return null;
    const nSets = Math.min(6, work.length);
    if (ex.unit === 'reps' || work.every(s => !(s.w > 0))) { // also a weighted exercise last done with bodyweight only
      const lastReps = work.slice(0, nSets).map(s => s.r), reps = lastReps.map(r => r + 1);
      return { kind: 'reps', w: 0, reps, rr, last, days, lastW: 0, lastReps, why: 'Bodyweight: one more rep per set. Past 20 reps, add load.' };
    }
    const allW = ex.recs.flatMap(r => r.work.filter(s => s.w > 0).map(s => U(s.w)));
    const step = inferStep(allW, unit), rnd = w => Math.max(step, Math.round(w / step) * step);
    const W = modeOf(work.map(s => s.w)), atW = work.filter(s => Math.abs(s.w - W) < 1e-6);
    const ys = ex.recs.filter(r => r.y != null).slice(-3).map(r => r.y);
    const declining = ys.length === 3 && ys[2] < ys[1] && ys[1] < ys[0];
    const f = n => `${+n.toFixed(2)} ${unit}`;
    let kind, w, reps, why;
    if (days > 21) {
      kind = 'return'; w = rnd(W * 0.92); reps = Array(nSets).fill(Math.min(rr.hi, rr.lo + 1));
      why = `${days} days since you last did this. Come back ~8% lighter and rebuild over 2–3 sessions.`;
    } else if (A.status === 'down' && declining) {
      kind = 'deload'; w = rnd(W * 0.9); reps = Array(nSets).fill(rr.hi - 1);
      why = 'Three sessions in a row going down. Take 10% off, do clean reps, let it recover, then climb again.';
    } else if (atW.length >= Math.min(3, nSets) && atW.every(s => s.r >= rr.hi)) {
      const o = (ex.off || 0) / (unit === 'lb' ? KG_PER_LB : 1), eq = Math.floor(repsFor(e1rm(W + o, Math.min(...atW.map(s => s.r))), W + step + o) + 1e-9); // reps worth the same with the new weight
      if (eq >= rr.lo) {
        kind = 'up'; w = r2(W + step); reps = Array(nSets).fill(Math.min(eq, Math.round((rr.lo + rr.hi) / 2)));
        why = `You hit ${rr.hi}+ reps on every set at ${f(W)}. Go up to ${f(w)} for ${reps[0]} reps${reps[0] === eq ? ', worth about the same as last time' : ', the middle of your range'}.`;
      } else {
        kind = 'reps'; w = W; reps = Array.from({ length: nSets }, (_, i) => (atW[i] || atW[atW.length - 1]).r + 1);
        why = `Top of your range, but ${f(step)} more would leave you near ${Math.max(0, eq)} reps, under your ${rr.lo}. Add reps at ${f(W)} until the jump fits.`;
      }
    } else if (atW.every(s => s.r < rr.lo - 1)) {
      kind = 'lower'; w = rnd(W - step); reps = Array(nSets).fill(rr.lo);
      why = `At ${f(W)} you're below ${rr.lo} reps. Drop one step and work inside your range.`;
    } else {
      kind = 'reps'; w = W;
      reps = Array.from({ length: nSets }, (_, i) => { const s = atW[i] || atW[atW.length - 1]; const r = s ? s.r : rr.lo; return r >= rr.hi ? r : r + 1; });
      why = `Same weight, one more rep per set. When every set reaches ${rr.hi}, add ${f(step)}.`;
    }
    const lastTop = Math.max(...work.map(s => s.w)), top = a => Math.max(...a.filter(x => x > 0)), kg = unit === 'lb' ? KG_PER_LB : 1;
    const ob = ex.off || 0, implied = top(reps.map(r => e1rm(w * kg + ob, r))), was = top(work.map(s => e1rm(s.w * kg + ob, s.r))), ever = top(ex.recs.filter(r => !r.light).flatMap(r => r.work.map(s => e1rm(s.w + ob, s.r)))); // reps as written, no RPE, so the three compare
    return { kind, w, reps, why, rr, step, last, days, lastW: W, implied, vs: (implied / was - 1) * 100, record: implied > ever * 1.001, lastTop, lastReps: atW.map(s => s.r) };
  }

  /** Which workout comes next? Rotation guess: of the workouts you did in the last 4 weeks, the one you haven't done for longest. */
  function nextWorkout(M) {
    const recent = M.sessions.filter(s => s.t >= M.today - 28);
    if (!recent.length) { const l = M.sessions[M.sessions.length - 1]; return l ? { guess: l.title, options: [l.title] } : null; }
    const lastOf = new Map(); for (const s of M.sessions) if (s.t >= M.today - 60) lastOf.set(s.title, s);
    const titles = [...new Set(recent.map(s => s.title))];
    const options = titles.sort((a, b) => lastOf.get(a).start - lastOf.get(b).start);
    const dow = t => (((t + 3) % 7) + 7) % 7, same = M.sessions.filter(s => s.t < M.today && s.t >= M.today - 84 && dow(s.t) === dow(M.today)).map(s => s.title), usual = same.length ? modeOf(same) : null;
    return { guess: options[0], options, usual: usual && same.filter(t => t === usual).length >= 2 ? usual : null };
  }
  function workoutPlan(M, title, unit) {
    const ss = [...M.sessions].reverse().find(s => s.title === title); if (!ss) return null;
    const exMap = new Map(M.exercises.map(e => [e.id, e]));
    const items = ss.exercises.slice().sort((a, b) => a.order - b.order).map(e => {
      const ex = exMap.get(e.tid); if (!ex) return { name: e.name, skip: true };
      return { ex, name: ex.name, plan: nextPlan(ex, M, unit) };
    }).filter(x => !x.skip && x.plan);
    const regions = {}; for (const it of items) it.ex.mus.p.forEach(m => regions[m] = true);
    return { title, from: ss, items, regions: Object.keys(regions) };
  }

  const api = { workSets, muscleTrends, ols, tq, poolAll, trend, call, score, decide, CLEAR, METRICS, mean, sum, clamp, dayNum, e1rm, repsFor, weightFor, configure, DEFAULTS, regionsOf, normalise, build, buildPeriod, progress, overall, nextPlan, nextWorkout, workoutPlan, inferStep, repRange, musclesOf, REGIONS, REGION_LABEL, HEVY_TO_REGION, CFG, KG_PER_LB, toUnit, median };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TLModel = api;
})(typeof window !== 'undefined' ? window : globalThis);
