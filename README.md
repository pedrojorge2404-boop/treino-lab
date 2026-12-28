# TREINO.lab: am I actually getting stronger?

An honest answer from your [Hevy](https://www.hevyapp.com/) log: which lifts are really going up, which are just noise, and what to do next. Made for Hevy Labs 2026, category **Best Insight**.

**Open it:** https://pedrojorge2404-boop.github.io/treino-lab/ ([demo with made-up workouts, no account needed](https://pedrojorge2404-boop.github.io/treino-lab/?demo))

## What it does

1. **Connect** Hevy with read-only access, or open the demo.
2. **Answer:** yes, no or can't tell yet, with the % change a month, its 95% range and one thing to do next.
3. **Lift:** the trend, and a chart you can switch between estimated 1-rep max, every set and volume, with the real sets of each session.
4. **Next workout:** a weight and reps for each lift, with the reason.

You can also choose a period, between any two dates, and see whether you got stronger in it: overall, by muscle and by lift.

When the data isn't enough, the app says so instead of guessing.

## How it works

- **Strength** is an estimated one-rep max (Epley formula, adjusted for RPE when logged). It is not a tested max. Warm-ups and drop sets are left out.
- **Each lift's trend** covers its last 10 weeks and restarts after a break of more than 4 weeks. The slope is a Theil–Sen estimate of three readings: best set (25%), average (25%) and volume-weighted average (50%). It needs at least 4 sessions over 10 days.
- **Up or down** is only said when the whole 95% range is on one side of zero and at least two of the three readings agree.
- **The overall answer** combines at least two lifts, with a wider margin because one person's lifts are not independent.

The details are in [`js/model.js`](js/model.js). The studies used, and which numbers are our own choices, are in the app under "How this works".

## How often is it right?

Tested on **synthetic** accounts only: 600 per row, 6 lifts, 3 sets, 4% noise per session and 1.5% shared by the day unless stated. Reproduce with `node tests/sim.js`.

| True change | Sessions | The app's overall answer | 95% range holds the true value |
|---|---|---|---|
| None | 10, weekly | wrong ("yes" or "no") in 3.2% | 96.8% |
| None | 20, every 3.5 days | wrong in 2.0%, "steady" in 72% | 98.0% |
| None, very noisy days (4% shared) | 10, weekly | wrong in 12.3% | 87.7% |
| None | 5, weekly | wrong in 8.1% | 91.0% |
| +1% a month | 20, every 3.5 days | "yes" in 13%, "steady" in 43% | 97.5% |
| +2% a month | 10, weekly | "yes" in 28%, "can't tell" in 68% | 96.8% |
| +4% a month | 10, weekly | "yes" in 87% | 96.3% |
| −3% a month | 10, weekly | "no" in 67% | 96.8% |

An answer needs at least 4 sessions of the same lift, over 10 days or more, on two lifts. It would rather say "can't tell yet" than be wrong. It has not been validated on other people's real training.

## Limits

- Hevy doesn't know about sleep, food, injuries or technique. The app says what changed, not why.
- Assisted lifts and cardio are left out. Lifts logged with reps only show reps, not an estimated max.
- The trend is not a forecast, and the next-workout targets are suggestions, not coaching or medical advice.

## Privacy

Workouts go from Hevy straight to your browser and stay there. The only server is a small [Cloudflare Worker](worker/token-proxy.js) that finishes the sign-in, because Hevy's client secret can't live in a web page. It never sees workouts and stores nothing. See the [privacy page](https://pedrojorge2404-boop.github.io/treino-lab/privacy.html).

## Run it yourself

Plain HTML, CSS and JavaScript, with nothing to install or build.

```sh
python3 -m http.server 8000     # then open http://localhost:8000/?demo
node tests/model.test.js        # model checks
node tests/hevy.test.mjs        # sign-in and sync checks, against a simulated Hevy
```

To connect your own copy, create an OAuth app at [developers.hevy.com](https://developers.hevy.com/apps) with `read-workout` and `read-exercise`, deploy the Worker with your page's address in `wrangler.jsonc`, add `HEVY_CLIENT_SECRET` as a secret in Cloudflare, and fill in `clientId` and `tokenUrl` in `js/config.js`.

## Credits

Typeface: [Space Grotesk](https://github.com/floriankarsten/space-grotesk), under the [SIL Open Font License](img/SpaceGrotesk-LICENSE.txt). The body figure was generated with AI and is not a real person.

TREINO.lab is an independent project and is not affiliated with Hevy.
