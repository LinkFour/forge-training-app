# Forge

**English** · [Polski](README.pl.md)

A mobile-first gym tracker that turns your sets into strength ranks, personal records and concrete coaching tips. It works without an account and without internet, and your data stays on your device. An optional account adds sync between phones and leaderboards with friends.

> The app interface is in Polish. Translations are welcome (see [CONTRIBUTING.md](CONTRIBUTING.md)).

## Features

- **Workout:** sets, weight, reps, set types (warm-up, failure, drop set), a rest timer with notifications, a plate calculator, repeat a workout. Each set shows how far you are from the next rank, and the Muscles button shows sets per muscle on the body model (secondary movers count as half). A bar at the bottom takes you back to the running workout from any tab.
- **Ranks:** 10 tiers (Iron to Legend) for 200+ exercises, calculated from estimated 1RM relative to body weight (Strength Level norms). Stack and plate-loaded versions of the same machine share one rank. Muscle ranks work like experience points: every exercise adds points, and different movements at a good level raise them the most.
- **Navigation:** four tabs: Body, Workout, Exercises (with Exercises, Charts and Plan sub-tabs) and Friends. Settings live under the gear on Body.
- **Exercises:** a library of 200+ animated exercises, sorting by rank, filters by group and muscle, per-exercise history. Search also knows English and slang names (from MoveKit). Each exercise shows which part of the muscle it emphasises most (e.g. upper chest, long head of the triceps), based on research, and you can pin a note to it (e.g. "seat on 4") that shows up in every workout.
- **Body:** a muscle model with readiness, volume and ranks, a level with XP in its level colour, a weekly card with your goal and streak flame, badges and a monthly challenge.
- **After a workout:** a multi-page summary: XP and level, records, new ranks with icons, muscles worked and per-exercise progress. Shareable graphics.
- **Plan and coach tips (optional):** ready-made cycles (full body 3x, PPL 3x, upper/lower 4x) with progression and a deload week, tips from volume and plateaus. Hidden by default, switch on in Settings.
- **Friends (with an account):** invite by code, per-exercise leaderboards, rank comparison, an activity feed with reactions and comments, a live "at the gym" status with cheering. On Android, push notifications for invites, comments, reactions and cheers even when the app is closed. Stats are visible only with mutual consent, never body weight, measurements or history. The database keeps leaderboards honest.
- **Account (optional):** sync between phones. Delete the account in the app or on the `usun-konto.html` page, with a clear list of what is removed.
- **History:** edit saved workouts (sets, exercises, date) and swap an exercise if you logged the wrong machine.
- **Updates:** the Android app prompts only for important releases (see [docs/RELEASING.md](docs/RELEASING.md), in Polish).
- **Data:** Hevy and Strong CSV import, CSV export, JSON backup, undo for deletions.

Conventions: dumbbell weight is the **total of both hands**. Bodyweight exercises are shown as a multiple of body weight (plus added load) and are excluded from e1RM.

## Run it

Node.js 20 or newer is required.

```bash
npm ci
npm run build      # dist/index.html: one self-contained file, open it in a browser
npm test           # quick test: builds every version, script syntax, no secrets or personal data
npm run test:browser  # browser tests: ranks, click-through, account and friends (docs/TESTING.md)
```

The app is a single HTML file. The source lives in `src/`, and `scripts/build.js` inlines the fonts and helper data.

## Android (APK)

The APK is built in GitHub Actions with [Capacitor](https://capacitorjs.com/). Signing and secrets are described in [docs/SIGNING.md](docs/SIGNING.md) (in Polish).

1. Go to **Actions, Build APK, Run workflow** (debug build), (file in Artifacts). A signed release is created automatically when the version in `package.json` changes on `main`.
2. Download the APK from the run artifacts or from **Releases**.
3. Install it on your phone (Android will ask to allow installs from outside the store).

Updates signed with the same key install over the existing version and keep your data.

## iPhone and browser

The web app lives at https://linkfour.github.io/forge-training-app/ and works offline.

On an iPhone, open it in Safari, tap **Share**, then **Add to Home Screen**. Forge then opens full screen like a regular app. Without an account, data stays on that phone only, so create an account or download a backup from time to time (Ustawienia, Kopia zapasowa i import).

iOS limitation: with the screen locked, the end-of-rest notification may not arrive. The timer still shows the correct time when you return to the app.

Local build: `npm run build:pwa` creates the `site/` folder.

## Privacy

Forge has no ads and no analytics. Without an account nothing leaves your phone. With an account, data is stored in the EU and only you can access it; friends see ranks only, and only with mutual consent. Details: [PRIVACY.md](PRIVACY.md) (in Polish).

## Documentation

- [docs/BRAND.md](docs/BRAND.md): colours, type, rewards, voice and graphics in short (in Polish).
- [docs/push.md](docs/push.md): push notifications via Firebase (in Polish).
- [docs/ROADMAP.md](docs/ROADMAP.md): roadmap (in Polish).

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the rules and [SECURITY.md](SECURITY.md) for reporting vulnerabilities.

## License

[MIT](LICENSE). The Barlow fonts are under the SIL OFL, see [THIRD_PARTY.md](THIRD_PARTY.md).

Rank norms come from publicly available lifting standards (Strength Level, ExRx) and are approximate. Forge is not affiliated with them. It is a training log, not medical advice.
