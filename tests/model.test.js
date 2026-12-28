// Run: node tests/model.test.js   (no dependencies)
const assert = require('assert');
const TL = require('../js/model.js'), D = require('../js/demo.js');
const now = Date.UTC(2026, 11, 21, 12), DAY = 864e5, g = D.generate(now);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const T = (id, type, primary) => ({ id, title: id, type, primary_muscle_group: primary, secondary_muscle_groups: [] });
/** sets: per session, a list of [kg, reps, type?, rpe?]; the last session is `ago` days before now, one every `gap` days */
const log = (list, templates, ago = 2, gap = 4) => TL.build(TL.normalise(list[0].sets.map((_, i, a) => { const at = now - (ago + (a.length - 1 - i) * gap) * DAY; return { id: 'w' + i, title: 'A', start_time: new Date(at).toISOString(), end_time: new Date(at + 36e5).toISOString(),
  exercises: list.map((e, k) => ({ index: k, title: e.id, exercise_template_id: e.id, sets: e.sets[i].map(([w, r, type, rpe], j) => ({ index: j, type: type || 'normal', weight_kg: w, reps: r, rpe })) })) }; }), templates, now));

// demo history: every state is there
const M = TL.build(TL.normalise(g.workouts, g.templates, now)), by = name => M.exercises.find(e => e.name.startsWith(name));
ok(by('Bench Press (Barbell)').A.status === 'up', 'bench (built to rise) reads as up');
ok(by('Overhead Press').A.status === 'down', 'overhead press (built to drop) reads as down');
ok(['steady', 'unclear'].includes(by('Romanian').A.status), 'RDL (built flat) is not called up or down');
ok(by('Bent Over Row').A.status === 'unclear', 'very noisy row: can\'t tell yet');
ok(by('Incline Bench').A.status === 'early', 'two sessions only: too new');
const O = TL.overall(M); ok(O.verdict === 'yes' && O.lo > 0, 'overall: whole range above zero');
const F = TL.muscleTrends(M); ok(F.chest && F.chest.status === 'up' && F.forearms === null, 'figure: chest up, forearms (secondary only) no answer');

// empty account, one workout, paused, bodyweight only, one lift
const M0 = TL.build(TL.normalise([], {}, now)), O0 = TL.overall(M0); ok(O0.verdict === 'early' && O0.reason === 'empty' && TL.nextWorkout(M0) === null, 'empty account');
const M1 = TL.build(TL.normalise(g.workouts.slice(-1), g.templates, now)), O1 = TL.overall(M1); ok(O1.verdict === 'early' && O1.reason === 'few_sessions' && M1.exercises.every(e => e.A.need === 3), 'one workout: three more needed');
ok(TL.workoutPlan(M1, M1.sessions[0].title, 'kg').items.length > 0, 'one workout already gives next targets');
const late = now + 60 * DAY; ok(TL.overall(TL.build(TL.normalise(g.workouts, g.templates, late))).reason === 'paused', 'nothing for 60 days: paused, not "too early"');
const bw = log([{ id: 'push', sets: Array(8).fill([[null, 12], [null, 10]]) }], { push: T('push', 'reps_only', 'chest') }); ok(TL.overall(bw).reason === 'no_weighted', 'bodyweight only has its own reason');
const one = log([{ id: 'bench', sets: Array.from({ length: 8 }, (_, i) => [[80 + i, 8], [80 + i, 8]]) }], { bench: T('bench', 'weight_reps', 'chest') }); ok(TL.overall(one).reason === 'one_lift' && one.exercises[0].A.status === 'up', 'one lift has a trend but gives no overall verdict');

// warm-ups and ramp sets
const S = a => a.map(([w, r, type, rpe], idx) => ({ w, r, type: type || 'normal', rpe: rpe || null, idx }));
ok(TL.workSets(S([[50, 12], [160, 10], [160, 10]])).length === 2, 'an unlabelled warm-up is dropped');
ok(TL.workSets(S([[50, 12, 'normal', 9], [160, 10]])).length === 2, 'a hard light set is kept');
ok(TL.workSets(S([[100, 8], [80, 10], [60, 12]])).every(s => !s.ramp), 'back-off sets are not ramp sets');
const lp = log([{ id: 'legpress', sets: Array(5).fill([[50, 12], [120, 10], [160, 9], [160, 9], [160, 9]]) }], { legpress: T('legpress', 'weight_reps', 'quadriceps') }).exercises[0];
ok(lp.recs[0].nValid === 3 && lp.recs[0].nWork === 4, 'ramp set: volume yes, strength no');
const pl = TL.nextPlan(lp, { today: TL.dayNum(now) }, 'kg'); ok(pl.reps.length === 3 && pl.w === 160, 'the target ignores warm-up and ramp sets');

// double progression: raise only if the equivalent reps still fit the range
const plan = (w, r, range) => { const m = log([{ id: 'x', sets: Array(5).fill([[w, r], [w, r], [w, r]]) }], { x: T('x', 'weight_reps', 'biceps') }), e = m.exercises[0]; e.range = range; return TL.nextPlan(e, m, 'kg'); };
const a = plan(80, 12, { lo: 8, hi: 12 }); ok(a.kind === 'up' && a.w === 82.5 && a.reps[0] === 10, 'adds a step after the top of the range');
const b = plan(6, 10, { lo: 8, hi: 10 }); ok(b.kind === 'reps' && b.w === 6 && b.reps[0] === 11, 'a jump too big for the range: one more rep instead');

// kg / lb: the verdict can't depend on the display unit, and lb targets land on half pounds
const p = TL.workoutPlan(M, 'Push', 'lb'); ok(p.items.every(it => Math.abs(it.plan.w * 2 - Math.round(it.plan.w * 2)) < 1e-9), 'lb targets on half pounds');
const lb = log([{ id: 'bench', sets: Array(5).fill([[185 * TL.KG_PER_LB, 8], [185 * TL.KG_PER_LB, 8]]) }], { bench: T('bench', 'weight_reps', 'chest') }); ok(TL.nextPlan(lb.exercises[0], lb, 'lb').w === 185, '185 lb comes back as 185 lb');

// words: every state has a headline, no "undefined" or "NaN" anywhere, and one action
const H = require('../js/helpers.js');
for (const X of [M, M0, M1, bw, one, lp && TL.build(TL.normalise(g.workouts, g.templates, late))]) { const v = H.verdict(TL.overall(X)), t = v.h + v.p + JSON.stringify((H.nextAction(X, 'lb') || {}).why || ''); ok(v.h && H.STATUS[v.k] && !/undefined|NaN|null/.test(t), 'copy for ' + (TL.overall(X).reason || TL.overall(X).verdict)); }
ok(/^Start with Overhead Press/.test(H.nextAction(M, 'kg').title), 'the action starts with the lift that is slipping');
ok(H.defaultUnit('en-US') === 'lb' && H.defaultUnit('pt-PT') === 'kg', 'default unit');
const lc = H.liftChart(by('Bench Press (Barbell)'), 'lb', 390); ok(lc.band.every(p => p.lo <= p.hi) && lc.trend[1].y > lc.trend[0].y, 'chart: trend and range');

// the real sets of a session: warm-ups out, exact weights, volume
const real = log([{ id: 'smith', sets: [[[20, 10, 'warmup'], [50, 11], [45, 10], [41.25, 12, 'dropset']]] }], { smith: T('smith', 'weight_reps', 'chest') }).exercises[0], rs = H.done(real)[0];
ok(rs.work.map(s => H.setText(s, 'kg')).join(' | ') === '50 kg × 11 | 45 kg × 10 | 41.25 kg × 12 (drop set)', 'sets as logged'); ok(H.volume(rs, real) === 1495, 'volume without the warm-up');
ok(H.volumeChart(real, 'kg', 390).points[0].y === 1495 && H.setText({ w: 0, r: 9 }, 'kg') === '9 reps', 'volume chart, and sets with reps only');

// a chosen period: only its sessions, breaks included, and the settings come back as they were
const raw = TL.normalise(g.workouts, g.templates, now), before = JSON.stringify(TL.CFG), t0 = raw.sessions[0].t, whole = TL.buildPeriod(raw, t0, TL.dayNum(now)), old = TL.buildPeriod(raw, t0, t0 + 60);
ok(JSON.stringify(TL.CFG) === before && TL.CFG.gapDays === 28, 'period: settings restored'); ok(whole.O.lo != null && whole.exercises.every(e => e.A.status !== 'inactive'), 'period: whole log answered, nothing paused');
ok(old.exercises.every(e => e.recs.every(r => r.t <= t0 + 60)) && old.exercises[0].A.win.length === old.exercises[0].A.n, 'period: only its sessions, and all of them');
for (const X of [whole, old, TL.buildPeriod(raw, t0 - 40, t0 - 20), TL.buildPeriod(raw, t0, t0 + 10)]) { const v = H.pastVerdict(X.O); ok(v.h && H.STATUS[v.k] && !/undefined|NaN/.test(v.h + v.p), 'period: copy'); }
ok(TL.buildPeriod(raw, t0 - 40, t0 - 20).O.reason === 'empty', 'period without workouts');

console.log(`ok: ${n} checks passed`);
