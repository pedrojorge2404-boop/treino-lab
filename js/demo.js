/* Demo data in the same shape as the Hevy API (GET /v1/workouts, /v1/exercise_templates).
 * About 8 months of push / pull / legs with a 5-week break in the middle, with lifts that rise, hold, slip, are noisy, one whose metrics disagree, and one that is brand new,
 * so every state of the app can be seen without an account. Deterministic (seeded). */
(function (root) {
  'use strict';
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  const T = (id, title, primary, secondary, equipment) => ({ id, title, type: 'weight_reps', primary_muscle_group: primary, secondary_muscle_groups: secondary, equipment, is_custom: false });
  const TEMPLATES = [
    T('demo-bench', 'Bench Press (Barbell)', 'chest', ['triceps', 'shoulders'], 'barbell'),
    T('demo-ohp', 'Overhead Press (Barbell)', 'shoulders', ['triceps'], 'barbell'),
    T('demo-incline', 'Incline Bench Press (Dumbbell)', 'chest', ['shoulders', 'triceps'], 'dumbbell'),
    T('demo-lateral', 'Lateral Raise (Dumbbell)', 'shoulders', [], 'dumbbell'),
    T('demo-pushdown', 'Triceps Pushdown', 'triceps', [], 'machine'),
    T('demo-pulldown', 'Lat Pulldown (Cable)', 'lats', ['biceps', 'upper_back'], 'machine'),
    T('demo-pulldown-m', 'Lat Pulldown (Machine)', 'lats', ['biceps', 'upper_back'], 'machine'),
    T('demo-row', 'Bent Over Row (Barbell)', 'upper_back', ['lats', 'biceps', 'lower_back'], 'barbell'),
    T('demo-facepull', 'Face Pull', 'shoulders', ['upper_back', 'traps'], 'machine'),
    T('demo-curl', 'Bicep Curl (Dumbbell)', 'biceps', ['forearms'], 'dumbbell'),
    T('demo-squat', 'Squat (Barbell)', 'quadriceps', ['glutes', 'adductors', 'lower_back'], 'barbell'),
    T('demo-rdl', 'Romanian Deadlift (Barbell)', 'hamstrings', ['glutes', 'lower_back'], 'barbell'),
    T('demo-legpress', 'Leg Press (Machine)', 'quadriceps', ['glutes'], 'machine'),
    T('demo-legcurl', 'Lying Leg Curl (Machine)', 'hamstrings', [], 'machine'),
    T('demo-calf', 'Standing Calf Raise (Machine)', 'calves', [], 'machine'),
    T('demo-crunch', 'Cable Crunch', 'abdominals', [], 'machine')
  ];
  // start e1RM (kg), monthly change, day-to-day noise, step, rep target, sets
  const LIFTS = {
    'demo-bench': [92, 0.035, 0.025, 2.5, 8, 3], 'demo-ohp': [58, -0.03, 0.025, 2.5, 7, 3], 'demo-incline': [60, 0, 0.03, 2, 10, 3],
    'demo-lateral': [14, 0.0, 0.03, 1, 14, 3], 'demo-pushdown': [38, 0.03, 0.03, 2.5, 12, 3],
    'demo-pulldown': [70, 0.03, 0.025, 2.5, 10, 3], 'demo-row': [75, 0.015, 0.07, 2.5, 8, 3], 'demo-facepull': [33, 0.0, 0.03, 2.5, 15, 3], 'demo-curl': [16, 0.025, 0.035, 1, 10, 3],
    'demo-squat': [118, 0.03, 0.025, 2.5, 6, 3], 'demo-rdl': [112, 0.0, 0.025, 2.5, 8, 3], 'demo-legpress': [180, 0.04, 0.03, 5, 12, 3],
    'demo-legcurl': [48, 0.02, 0.03, 2.5, 12, 3], 'demo-calf': [95, 0.01, 0.04, 5, 14, 3], 'demo-crunch': [50, 0.02, 0.04, 2.5, 15, 3]
  };
  const DAYS = { Push: ['demo-bench', 'demo-ohp', 'demo-incline', 'demo-lateral', 'demo-pushdown'], Pull: ['demo-pulldown', 'demo-row', 'demo-facepull', 'demo-curl'], Legs: ['demo-squat', 'demo-rdl', 'demo-legpress', 'demo-legcurl', 'demo-calf', 'demo-crunch'] };

  const PRE_COST = 0.015; // built in: every earlier set for the same muscle costs 1.5% (the order analysis should find it)
  const tplOf = id => TEMPLATES.find(t => t.id === id);
  const setsBefore = (ids, i) => { const m = tplOf(ids[i]).primary_muscle_group; return ids.slice(0, i).reduce((n, id) => { const t = tplOf(id), k = LIFTS[id][5]; return n + (t.primary_muscle_group === m ? k : t.secondary_muscle_groups.includes(m) ? k / 2 : 0); }, 0); };

  function generate(now) {
    now = now || Date.now();
    const r = rng(20261216), DAY = 864e5;
    const today = new Date(now); today.setHours(0, 0, 0, 0);
    // walk back from yesterday: Legs (yesterday), Pull (2 days ago), Push (3 days ago), ... with 1–2 rest days between rounds
    const order = ['Legs', 'Pull', 'Push'], dates = []; let d = 1, k = 0;
    while (d < 112) { dates.push({ d, title: order[k % 3] }); d += (k % 3 === 2) ? 2 + (r() < 0.3 ? 1 : 0) : 1; k++; }
    // before that: a 5-week break, and 12 weeks of training before the break. Own random stream, so the recent weeks don't depend on it.
    const r2 = rng(77), r3 = rng(5); d += 35; k = 0;
    while (d < 235) { dates.push({ d, title: order[k % 3], old: true }); d += (k % 3 === 2) ? 2 + (r2() < 0.4 ? 1 : 0) : 1; k++; }
    dates.reverse();
    const pushSessions = dates.filter(x => x.title === 'Push');
    const workouts = dates.map((x, wi) => {
      const rnd = x.old ? r2 : r;
      const start = new Date(today.getTime() - x.d * DAY); start.setHours(18, 10 + Math.floor(rnd() * 40), 0, 0);
      const end = new Date(start.getTime() + (55 + Math.floor(rnd() * 25)) * 6e4);
      const monthsAgo = x.d / 30.4;
      const exs0 = DAYS[x.title].filter(id => id !== 'demo-incline' || pushSessions.indexOf(x) >= pushSessions.length - 2);
      const usual = exs0.slice(); // sometimes a machine is taken: two neighbours swap places
      if (r2() < 0.45) { const a = Math.floor(r2() * (exs0.length - 1)); [exs0[a], exs0[a + 1]] = [exs0[a + 1], exs0[a]]; }
      if (r2() < 0.25) { exs0.push(exs0.shift()); }
      const exs = usual.map(id => {
        const i = exs0.indexOf(id);
        const [base, rate, noise, step, target, nSets] = LIFTS[id];
        const months = 112 / 30.4 - monthsAgo;
        const strength = base * Math.pow(1 + rate, months) * (1 + noise * gauss(rnd)) * (x.old ? 1.03 : 1) * (1 - PRE_COST * (setsBefore(exs0, i) - setsBefore(usual, usual.indexOf(id))));
        const w = Math.max(step, Math.round(strength / (1 + target / 30) / step) * step);
        const reps = Math.max(3, Math.min(20, Math.round(30 * (strength / w - 1))));
        const sets = [];
        if (/bench|squat|rdl|row|ohp/.test(id)) sets.push({ index: 0, type: 'warmup', weight_kg: Math.round(w * 0.5 / step) * step, reps: 10, rpe: null });
        for (let s = 0; s < nSets; s++) sets.push({ index: sets.length, type: 'normal', weight_kg: w, reps: Math.max(3, reps - (s === nSets - 1 && rnd() < 0.5 ? 1 : 0) - (s > 0 && rnd() < 0.25 ? 1 : 0)), rpe: rnd() < 0.15 ? 8 + (rnd() < 0.5 ? 0.5 : 1) : null });
        // pushdown: over the last weeks the sets after the first get lighter and lighter, so the best set rises and the other metrics don't confirm it
        if (id === 'demo-pushdown' && x.d < 75) sets.slice(1).forEach((q, j) => { q.weight_kg = Math.max(step, w - step * Math.round((75 - x.d) / 75 * (j + 2))); });
        const tpl = TEMPLATES.find(t => t.id === id);
        if (id === 'demo-pulldown' && x.old && Math.floor(wi / 3) % 2) { // before the break, every other time on another machine whose plates read lighter: a variant you can join, and a conversion to learn
          sets.forEach(q => { q.weight_kg = Math.round(q.weight_kg * 0.8 / 2.5) * 2.5; });
          return { index: i, title: 'Lat Pulldown (Machine)', notes: '', exercise_template_id: 'demo-pulldown-m', superset_id: null, sets };
        }
        return { index: i, title: tpl.title, notes: '', exercise_template_id: id, superset_id: null, sets };
      }).sort((a, b) => a.index - b.index);
      return { id: 'demo-w' + wi, title: x.title, routine_id: 'demo-r-' + x.title, description: '', start_time: start.toISOString(), end_time: end.toISOString(), updated_at: end.toISOString(), created_at: end.toISOString(), exercises: exs };
    });
    const templates = {}; TEMPLATES.forEach(t => templates[t.id] = t);
    return { workouts, templates };
  }
  const api = { generate, TEMPLATES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TLDemo = api;
})(typeof window !== 'undefined' ? window : globalThis);
