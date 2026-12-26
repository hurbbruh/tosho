# Tosho on iPhone (iOS)

Tosho on the desktop uses Electron. Electron cannot run on iPhone. So the iPhone app uses a different shell: **Capacitor** wraps the same React screens in a native iOS WebView. The screens and designs stay the same where they can.

This work is in progress. Read the status list before you start.

## How it fits together

- `capacitor.config.ts`: the iOS app shell. App ID `app.tosho.ios`, name `Tosho`, web folder `out/renderer` (the renderer build from `npm run build`).
- `ios/`: the Xcode project. It loads the built screens from `ios/App/App/public`.
- `src/renderer/src/main.tsx`: on start it checks for `window.tosho`. The desktop app gets it from the Electron preload script. On iPhone it is missing, so the renderer loads the iPhone bridge.
- `src/renderer/src/ios/bridge.ts`: the iPhone bridge. It builds the same `window.tosho` API inside the WebView with web requests and `localStorage`. It also points cover, stream and radio addresses at the Navidrome server, because the `tosho://` addresses only exist in Electron.
- `src/renderer/src/ios/md5.ts`: MD5 for the Subsonic token. The desktop app uses Node's `crypto` module instead.
- `src/renderer/src/format.ts`: has a small hook (`setMediaUrlBuilder`) so the bridge can replace the `tosho://` media addresses.

## What works in the bridge now (not yet tried on a device)

Shared code for the desktop app and the iPhone app lives in `src/shared/` (`lyrics.ts`, `podcastFeed.ts`, `imports.ts`, `genreLookup.ts`, `songInfoLookup.ts`, `artistInfo.ts`, `http.ts`, `sha1.ts`), so both apps run the same logic.

- Sign in, saved session, sign out, local data reset.
- Albums, artists, artist pages (bio and picture from Spotify, Wikipedia and the server's artist info), genres, tracks, search, favorites, star and unstar, folders, radio stations.
- Server playlists: list, open, delete, reorder, rename, public/private.
- Local playlists: list, create, edit, delete, smart rules, custom pictures (chosen with the iPhone file picker and stored as data URLs).
- Settings (all of them), taste stats, Auto DJ data, excluded tracks.
- Cover, stream and radio addresses point at the server.
- **Podcasts**: add by RSS address, refresh, follow/unfollow, remove, episode progress (shared parser and SHA-1 ids).
- **Lyrics**: all six lyric sites, with the same provider switches as the desktop app.
- **Song card** (Wikipedia) and **artist profile** (Spotify with user keys, Wikipedia, Last.fm via Navidrome).
- **CSV and text imports**: match against the library and save a local playlist.
- **Genre matching online**: iTunes and Deezer lookup, cache in `localStorage`, progress events.
- **Downloads (Install music)**: audio files are stored in IndexedDB inside the app sandbox and play from `blob:` addresses; download progress, cancel and uninstall work. The folder shown is "On this iPhone".
- App icon, launch screen, background audio mode, local network access, HTTP server addresses (Info.plist).

## Saved listening place (desktop and iPhone)

The player keeps the listening place in the app's local storage (`tosho.playback.v1`), tied to the server address and user name. It saves the queue, the current song, the position in the song, shuffle, loop and volume. It saves when the queue or a player setting changes, every few seconds while a song plays, on pause, on seek, and when the window closes or the app goes to the background. When the app opens again, the saved queue and song come back paused at the saved position. The listener presses play to continue. A queue is deleted from storage when it is cleared or emptied.

## iPhone-only features

- **Cast (AirPlay)**: `ios/App/App/CastPlugin.swift` is a small native Capacitor plugin. It shows the system AirPlay route picker (`AVRoutePickerView`) in an overlay, so the iPhone sends audio to an Apple TV, HomePod or AirPlay speaker. `ToshoBridgeViewController` in `ios/App/App/CapacitorView.swift` registers it. `startCast` returns `airplay: true`, and `CastDialog` shows AirPlay text instead of the TV web address from the desktop app. The desktop local-server cast (`src/main/cast.ts`) is still desktop only.
- **Miniplayer**: the desktop mini window cannot exist on iOS (single window). On iPhone the player uses background audio (`UIBackgroundModes: audio`): when the app goes to the background while a song plays, the audio continues and the lock screen / Control Center show controls through the Media Session API (see `App.tsx`). When the user comes back, `PhoneMiniPlayer` opens as a small card with cover, title, play/pause, next and previous. The miniplayer button in the player bar opens the same card.
- **External links**: `openExternal` opens the Capacitor Browser plugin (`@capacitor/browser`) in an in-app Safari view.
- **Folders and backup**: the music folder, backup folder and "Open music folder" buttons are hidden on iPhone (`SettingsView.tsx` checks the `is-ios` class that the bridge sets on `<html>`). Downloads stay in IndexedDB and backup stays in app storage; the dialog text says so.
- **Back navigation and page layout**: every child page has a Back button, and a swipe right from the left edge goes back one page. The More sheet closes with the same swipe. All phone pages follow the rules in `docs/PHONE_LAYOUT.md`.
- **Not a floating picture-in-picture window**: a YouTube-style floating video over other apps needs native PiP code. The iPhone miniplayer here is the in-app card plus lock screen controls.

## Other limits

- **Audio output with the Web Audio graph.** The player sends sound through a Web Audio graph (gain, equalizer, visualizer) on desktop. On iPhone the player skips this graph and plays through the `<audio>` element directly. Web Audio gives silence for cross-origin streams and stops in the background, and background audio is needed for the miniplayer and lock screen controls. Result: playback, podcasts, radio and background audio work without CORS headers, but the equalizer, spatial audio and visualizer do not run on iPhone. This needs a native audio path or a local proxy. Not done yet.
- **Saved password**: the bridge stores the session in `localStorage`. On the desktop the password is encrypted with the system key ring. On iPhone it should use the Keychain. Not done yet.
- **Phone layout**: on a phone-sized screen in the app (`html.is-ios`), the shell becomes one column with safe-area padding: the sidebar is hidden, a bottom tab bar shows Home, Search, Albums, Artists, Playlists and More (a full-screen sheet with the other pages and settings), and grids use two columns. The phone layout uses the real safe-area insets from the iOS window (pushed into CSS variables by `ToshoBridgeViewController` in `ios/App/App/CapacitorView.swift`), so content stays clear of the status bar on every iPhone size. Inputs use 16px text so iOS does not zoom the page when a field gets focus. The player bar is a compact Spotify-style bar: a song row (cover, title, artist, sleep timer) that opens a full-screen Now Playing card, the progress row with the chosen progress bar style, and shuffle / previous / play-pause / next / loop. The desktop app and iPad keep the wide layout.
- **Now Playing card**: tapping the song title, artist or cover on the phone player bar opens a full-screen card (`NowPlayingCard.tsx`): large cover, title and artist, favorite button, seek bar, pinned shuffle / previous / play / next / loop footer, lyrics, and an "About the artist" card under the lyrics. The top bar with the down arrow, Cast and Queue stays on screen at all times, below the status bar. Cast and queue open from that bar.
- **Tosho mascot**: `ToshoMascot.tsx` draws Tosho, the witch cat, as code-made SVG (no image files) in three sizes. It shows on the iPhone login screen, the home hero and the Now Playing card header. On iPhone the placeholder toggles (header artwork placeholder, mascot placeholder) are hidden.
- **Downloads on iPhone**: the album and playlist pages have a Download button. It saves the tracks into the app storage (IndexedDB) and the Download button turns into Remove downloads when all tracks are saved. Per-song download buttons in track rows stay hidden on iPhone.
- **Phone gestures**: pull the page down from the top on the Home, Playlists and other pages to refresh it. On the Now Playing card, swipe down to close it, or use the arrow at the top. A tap on a song row in a playlist plays it right away on iPhone; the song card opens from the menu button. On iPhone the track starts in the same tap, because iOS only lets a page start sound inside a tap.
- **Hidden on iPhone**: the visualizer section (it cannot work without the Web Audio graph), keyboard shortcuts and the shortcut list, screen reader announcements, the Audio section (equalizer, spatial audio, mono audio, gain), the Imports and local files section, playlist import buttons, per-song download buttons, and the Player bar position setting (the phone bar is always at the bottom). The Play bar style and Progress bar style settings do work on the phone bar.
- **Secure transport**: the Info.plist allows HTTP server addresses. Before an App Store release, review this setting.
- **Not yet tested on a simulator or device**: the new podcast, lyric, import, genre, song card and download code passes typecheck, build and local unit checks of the shared logic only.

## Build on a Mac

You need a Mac with Xcode 15 or newer and Node.js 20.19 or newer.

```bash
npm install
npm run icons        # also writes the iOS icon and launch screen
npm run ios:sync     # builds the screens and copies them into ios/
npm run ios:open     # opens ios/App/App.xcodeproj in Xcode
```

Then pick an iPhone simulator or a device in Xcode and press Run. Signing needs your Apple Developer team in Xcode.

On Windows, `npx cap add ios` creates the project and copies the screens, but the last sync step fails because Windows does not let the tool make symlinks. Run `npm run ios:sync` on the Mac to finish that step.

The project has a shared Xcode scheme named `App`, so `xcodebuild -scheme App` works without opening Xcode first.

## Build and test with Codemagic

`codemagic.yaml` at the project root has the workflow `ios-simulator`. It runs on a Codemagic Apple M2 Mac build machine (`mac_mini_m2`) with Node.js 24 and the latest Xcode (Capacitor 9 needs Xcode 27 or newer).

The workflow does these steps:

1. `npm ci`, `npm run typecheck`, `npm run icons` and `npm run build`.
2. `npx cap sync ios`, to copy the screens into `ios/App/App/public`.
3. `xcodebuild` for the iPhone Simulator (no signing needed).
4. `scripts/ios-smoke-test.sh`: boots an iPhone simulator, installs the app, starts it, waits 15 seconds, checks that it is still running and takes a screenshot.

The build page has these files to download: `out/Tosho-simulator.zip` (the simulator app), `build/ios-smoke.png` (the screenshot) and `build/ios-smoke.log` (the start output).

To start a build:

1. Put the project in a Git repository on GitHub, GitLab or Bitbucket.
2. Sign in to Codemagic and add the repository as a new app. Codemagic reads `codemagic.yaml` from the repository. If the app was added with the Flutter workflow editor, switch it to `codemagic.yaml` in the app settings.
3. Press **Start new build** and pick the workflow `Tosho iPhone build and smoke test`.

## Upload to TestFlight

`codemagic.yaml` also has the workflow `ios-release` ("Tosho TestFlight upload"). It builds a signed App Store package and uploads it to TestFlight. It runs on tags that start with `ios-v`, or when you start it by hand in Codemagic.

Before the first run:

1. Create the app in App Store Connect: platform iOS, name Tosho, bundle ID `app.tosho.ios`, SKU `apptoshoios`. The app's numeric Apple ID is in App Information; it is set as `APP_STORE_APPLE_ID` in `codemagic.yaml` (currently `6852199049`).
2. Create an App Store Connect API key in App Store Connect (Users and Access > Integrations > App Store Connect API) with App Manager access. Download the `.p8` file once and note the Issuer ID and Key ID.
3. In Codemagic, open Team settings > Developer Portal > Manage keys and add the key with the name `tosho_app_store_connect`. The name in `codemagic.yaml` must match it.
4. Make an RSA 2048 private key for the distribution certificate: `ssh-keygen -t rsa -b 2048 -m PEM -f ios_distribution_private_key -q -N ""`. In the Codemagic app settings > Environment variables, add a secret variable with the name `CERTIFICATE_PRIVATE_KEY` and the full contents of the file (with the BEGIN and END lines) in the variable group `ios_signing`. The workflow imports this group. Keep the key file safe.

The workflow runs `app-store-connect fetch-signing-files --create` to make the App Store distribution certificate and profile on the first run, sets the build number to the last TestFlight build number plus one, builds the IPA with `xcode-project build-ipa`, and publishes it with `submit_to_testflight: true`. Apple must process the build before it shows in TestFlight. Then add testers to the build in TestFlight.

## Starting a build from the command line

With a Codemagic API token and the app ID, you can start a build from the command line:

```bash
curl -X POST https://api.codemagic.io/builds \
  -H "x-auth-token: $CODEMAGIC_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"appId":"YOUR_APP_ID","workflowId":"ios-simulator","branch":"main"}'
```
