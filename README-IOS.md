# Ten Thousand Things - iOS app (scaffold)

Status: **scaffold committed and pushed 2026-12-06; enrollment, signing,
and upload still pending (all Matt-side steps).** The app ships the dial
tracker (the build Matt uses in Muse) with its own on-device counts for
v1 — see "Decisions" below. The web tracker in Muse stays live and
keeps its own separate count.

## What this scaffold is

- A Capacitor wrap of the dial tracker UI: the Muse space's React
  client (`web-src/src/App.tsx`) bundled with a local action engine
  (`web-src/src/local-actions.ts`) into `www/` by `npm run build:web`.
  Same dial, exercise colors, Undo bar, rest days, and pace math as the
  space build; state is stored on-device in localStorage.
- Bundle ID: **`io.curiouser.tenthousandthings`** (confirmed by Matt
  2026-12-06). It is not registered anywhere yet; it becomes permanent
  when the app record is created in App Store Connect.
- **Not a Phixi app.** The app is Matt's personal project, deliberately
  kept separate from Phixi so the company carries no exposure for it.
  The Apple Developer enrollment is Matt's individual enrollment, and
  the bundle ID is under his personal domain (curiouser.io).
- Builds run entirely on GitHub Actions macOS runners
  (`.github/workflows/ios.yml`) and upload to TestFlight via fastlane
  (`fastlane/Fastfile`, lane `beta`). No local Mac is needed.
- Signing uses fastlane match in readonly mode in CI: the distribution
  certificate and provisioning profile live in a separate private git
  repo, created once from any machine with the commands below.

## Decisions (Matt, 2026-12-06)

- **Ship target is the dial build** — the tracker Matt actually uses in
  Muse (thumb dial, per-exercise colors, Undo bar, "Crushed it" pace
  state), ported to run standalone. Not the old slider `tracker.html`.
- **v1 keeps separate counts, on purpose.** The app stores its data in
  the WebView's local storage; the phone and the Muse tracker do not
  share a count in v1. The standalone HTTPS API in
  `../API_AND_SYNC_SPEC.md` remains the plan for a later sync version,
  not a v1 blocker.
- **Enrollment is individual**, under Matt's own Apple ID — not the
  Phixi organization (see above).

## Accounts needed

1. **Apple Developer Program** membership ($99/yr) on Matt's own Apple
   ID, enrolled as an **individual** (not as Phixi). Matt enrolls
   himself; nobody else can do this step.
2. **App Store Connect** access under that membership (comes with it):
   used to create the app record and to issue the API key below.
3. **GitHub** account `HamHockHQ` (already owns this repo). Muse's
   GitHub connector has verified READ access to this repo as of
   2026-11-16; write/push access has not been tested or assumed.
4. A **new private GitHub repo** for fastlane match certificates
   (for example `HamHockHQ/ios-certificates`). It holds encrypted
   signing material and must stay private forever.

## Secrets needed (names only - never commit real values)

Create these as GitHub Actions secrets on this repo
(Settings -> Secrets and variables -> Actions):

| Secret | What it is | Where it comes from |
| --- | --- | --- |
| `ASC_KEY_ID` | App Store Connect API key ID | App Store Connect -> Users and Access -> Integrations -> App Store Connect API |
| `ASC_ISSUER_ID` | Issuer ID for that API key | Same page as above |
| `ASC_KEY_CONTENT_BASE64` | The `.p8` key file, base64-encoded | Downloaded once when the key is created; store the original in the Secure Vault |
| `MATCH_GIT_URL` | URL of the private certificates repo | Created in the accounts step above |
| `MATCH_GIT_BASIC_AUTHORIZATION` | base64 of `user:token` with write access to the certificates repo | A GitHub token Matt creates; CI uses it to clone the match repo |
| `MATCH_PASSWORD` | Passphrase encrypting the match repo | Chosen once at match setup; store in the Secure Vault |

Also fill in the real Team ID in `fastlane/Appfile` after enrollment
(it is a placeholder right now). Team IDs are identifiers, not secrets.

## One-time signing setup (after enrollment)

Run once, from any machine with Ruby (or a first manual workflow run
adapted for it):

```sh
bundle install
bundle exec fastlane match appstore   # creates cert + profile, asks for MATCH_PASSWORD
```

Then add the six secrets above to GitHub and fill in `fastlane/Appfile`.

## Building

GitHub -> Actions -> "iOS (TestFlight)" -> Run workflow. The build runs
on a macOS runner, syncs the Capacitor project, builds with the match
profile, and uploads to TestFlight. Matt then installs the build from
the TestFlight app on his iPhone. TestFlight builds expire after 90
days; shipping a fresh build resets the clock.

## Order of operations (who does what)

Matt-only steps are listed in the prep report that accompanies this
scaffold. In short: (1) enroll in Apple Developer, (2) create the app
record with the confirmed bundle ID, (3) create the API key and the
certificates repo, (4) hand the key material to the Secure Vault /
GitHub secrets, (5) install via TestFlight. Everything else (API build,
UI rewiring, workflow) is Everest-side work.
