/* The one body figure of the app: the holographic images, with each Hevy muscle drawn over them so it can be tinted, lit up or tapped. Returns HTML. */
(function (root) {
  'use strict';
  const IMG = { front: 'img/twin_front.webp', back: 'img/twin_back.webp' }, W = 460, H = 965, AXIS = { front: 230, back: 230 };
  // Outlines on the left half of each image, in image pixels. The right half is the mirror.
  const FRONT = [
    ['traps', [206, 112, 200, 128, 178, 140, 152, 149, 190, 152, 226, 153, 214, 134]],
    ['shoulders', [152, 150, 122, 154, 104, 176, 102, 204, 107, 226, 120, 216, 134, 207, 146, 196, 154, 178, 166, 162]],
    ['chest', [168, 160, 198, 153, 229, 157, 229, 226, 208, 236, 180, 232, 160, 220, 148, 204, 154, 180]],
    ['biceps', [147, 206, 128, 214, 114, 236, 107, 264, 104, 290, 114, 296, 128, 280, 140, 258, 149, 230]],
    ['triceps', [106, 230, 98, 250, 94, 274, 98, 288, 105, 264, 113, 236]],
    ['forearms', [100, 292, 84, 312, 72, 348, 62, 388, 54, 416, 72, 422, 88, 388, 106, 352, 121, 320, 126, 292, 112, 300]],
    ['abdominals', [204, 250, 229, 246, 229, 442, 214, 424, 201, 380, 197, 320, 198, 280]],
    ['abdominals', [156, 238, 176, 244, 196, 262, 192, 310, 194, 350, 190, 380, 172, 354, 170, 310, 164, 270]],
    ['abductors', [167, 354, 156, 380, 148, 420, 144, 466, 152, 462, 160, 424, 174, 388, 178, 370]],
    ['adductors', [188, 392, 206, 414, 228, 444, 227, 478, 219, 520, 213, 500, 209, 462, 200, 424]],
    ['quadriceps', [180, 386, 166, 418, 154, 466, 146, 512, 150, 552, 162, 588, 176, 604, 192, 600, 208, 574, 215, 540, 208, 484, 198, 430]],
    ['calves', [158, 640, 145, 676, 144, 700, 154, 738, 164, 762, 169, 720, 169, 670]],
    ['calves', [194, 642, 206, 668, 209, 694, 200, 732, 188, 762, 184, 716, 186, 672]]
  ];
  const BACK = [
    ['traps', [214, 108, 204, 126, 176, 142, 150, 150, 182, 160, 192, 184, 206, 220, 229, 282, 229, 96]],
    ['shoulders', [146, 151, 122, 155, 105, 176, 103, 206, 108, 226, 122, 214, 140, 204, 160, 180, 180, 166]],
    ['upper_back', [184, 170, 164, 184, 144, 208, 156, 232, 180, 234, 206, 234, 200, 212, 190, 190]],
    ['lats', [154, 238, 182, 238, 208, 238, 224, 276, 206, 310, 192, 350, 178, 346, 167, 310, 160, 272]],
    ['triceps', [143, 208, 122, 218, 108, 242, 98, 272, 96, 304, 108, 324, 122, 306, 134, 278, 146, 244]],
    ['forearms', [94, 300, 80, 326, 70, 366, 60, 404, 54, 424, 76, 430, 90, 396, 106, 360, 114, 334, 102, 324]],
    ['lower_back', [228, 288, 212, 314, 198, 350, 212, 362, 228, 392]],
    ['abductors', [176, 356, 163, 372, 158, 404, 160, 422, 172, 396, 192, 378, 206, 372, 194, 358]],
    ['glutes', [210, 376, 184, 386, 166, 410, 158, 436, 170, 456, 196, 463, 218, 454, 228, 436, 228, 396]],
    ['hamstrings', [160, 462, 152, 506, 154, 552, 163, 598, 176, 608, 192, 600, 208, 620, 213, 584, 214, 532, 206, 478, 186, 468]],
    ['adductors', [210, 466, 228, 452, 226, 486, 217, 530, 213, 494]],
    ['calves', [180, 612, 162, 624, 147, 672, 146, 700, 160, 718, 176, 710, 190, 730, 204, 706, 208, 680, 200, 640, 194, 618]]
  ];
  const SHAPES = { front: FRONT, back: BACK };
  /** Closed smooth curve through the points (Catmull–Rom). */
  function curve(p) {
    const n = p.length / 2, at = i => [p[((i + n) % n) * 2], p[((i + n) % n) * 2 + 1]], f = v => v.toFixed(1); let d = 'M' + at(0).join(' ');
    for (let i = 0; i < n; i++) { const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${c[0]} ${c[1]}`; }
    return d + 'Z';
  }
  const D = {}; for (const v in SHAPES) D[v] = SHAPES[v].map(([m, p]) => [m, curve(p), curve(p.map((q, i) => i % 2 ? q : 2 * AXIS[v] - q))]);
  /** Where a muscle is, in image pixels: which side shows it best, its middle and its size. */
  const BEST = { chest: 'front', shoulders: 'front', biceps: 'front', forearms: 'front', abdominals: 'front', quadriceps: 'front', adductors: 'front', abductors: 'back', triceps: 'back', lats: 'back', upper_back: 'back', traps: 'back', lower_back: 'back', glutes: 'back', hamstrings: 'back', calves: 'back' };
  function spot(m) {
    const v = BEST[m], xs = [], ys = []; SHAPES[v].forEach(([k, p]) => { if (k === m) p.forEach((q, i) => (i % 2 ? ys : xs).push(q)); });
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); return { view: v, x0, x1, y0, y1, y: (y0 + y1) / 2 };
  }
  let uid = 0;
  // url() inside a stylesheet would resolve against the stylesheet, so the mask is set inline with an absolute URL
  const mask = v => { const u = new URL(IMG[v], location.href).href; return `-webkit-mask-image:url('${u}');mask-image:url('${u}')`; };
  /**
   * fills: { muscle: colour } · lit: [muscles] keeps those bright and dims the rest · pick: 'data-…' attribute name that makes muscles tappable
   * names: { muscle: label } for the tappable ones · sel: outlined muscle
   */
  function fig(view, fills, o = {}) {
    const id = 'fg' + ++uid, S = D[view], both = (m, l, r, a) => `<path ${a} d="${l}"/><path ${a} d="${r}"/>`;
    const paint = S.filter(s => fills[s[0]]).map(([m, l, r]) => both(m, l, r, `fill="${fills[m]}"`)).join(''), lit = o.lit && S.filter(s => o.lit.includes(s[0]));
    const svg = (cls, inner, extra = '') => `<svg class="${cls}" viewBox="0 0 ${W} ${H}" aria-hidden="true"${extra}>${inner}</svg>`;
    return `<div class="fig"${o.lit ? ' data-dim' : ''}><img src="${IMG[view]}" alt="Muscle figure, ${view}" width="${W}" height="${H}">
      ${svg('plain', S.map(([m, l, r]) => both(m, l, r, `fill="${fills[m] || 'rgba(120,190,220,.1)'}"`)).join(''))}
      ${lit && lit.length ? svg('lit', `<defs><clipPath id="${id}">${lit.map(([m, l, r]) => both(m, l, r, '')).join('')}</clipPath></defs><image href="${IMG[view]}" width="${W}" height="${H}" clip-path="url(#${id})"/>`) : ''}
      ${paint ? `<div class="tint" style="${mask(view)}">${svg('', paint)}</div><div class="glow" style="${mask(view)}">${svg('', paint)}</div>` : ''}
      ${o.pick || o.sel ? `<svg class="hits" viewBox="0 0 ${W} ${H}"${o.pick ? '' : ' aria-hidden="true"'}>${S.map(([m, l, r]) => both(m, l, r, `class="hit${o.sel === m ? ' sel' : ''}"${o.pick ? ` ${o.pick}="${m}"` : ''}`).replace('<path', `<path${o.names ? ` aria-label="${o.names[m]}"` : ''}`)).join('')}</svg>` : ''}</div>`;
  }
  /** Front and back side by side. */
  const pair = (fills, o = {}) => `<div class="figs${o.small ? ' small' : ''}"><figure>${fig('front', fills, o)}<figcaption>Front</figcaption></figure><figure>${fig('back', fills, o)}<figcaption>Back</figcaption></figure></div>`;
  // Without the picture, the muscle outlines are drawn instead. (Image errors don't bubble, so listen on the way down; inline handlers are blocked by the page's security policy.)
  if (root.document) root.document.addEventListener('error', e => { const f = e.target.parentNode; if (e.target.tagName === 'IMG' && f && f.classList.contains('fig')) f.classList.add('no-img'); }, true);

  /** The muscles drawn on one side. */
  const side = view => [...new Set(SHAPES[view].map(s => s[0]))];

  root.TLFigure = { fig, pair, spot, side, W, H };
})(window);
