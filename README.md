# tosho

A desktop music player for a Navidrome server. It uses Electron, React and TypeScript, and works on Windows and Linux.

An iPhone (iOS) app is in progress. Electron cannot run on iPhone, so it uses a Capacitor shell around the same React screens. See `docs/IOS.md` for the status and the build steps.

The app icon, the logo and the on-screen artwork in this build are plain placeholders. Earlier designs, such as the hat logo, the animated ASCII art and the mascot drawing, are not shipped. The mascot and decoration settings stay in the app and show placeholders until the final artwork arrives. tosho is free and open source under the MIT License (see `LICENSE`).

## What it does

### Sign in and library

- Signs in to Navidrome with your server address, username and password.
- Saves your session so you do not need to sign in again at each start. Signs out and removes the saved session.
- **Home** page with recommended tracks from your listening history on this computer, recently added albums, albums you played recently, most played albums and genre shortcuts.
- **Search** page with a search bar for songs, artists and albums in your library.
- **Albums** with sort by recently added, recently played, most played, album name or artist name.
- **Tracks**: all songs in your library.
- **Artists** and artist pages with their albums. Each artist page shows a photo, biography, genres and a link to the official page when they can be found: from Spotify (when you add your Spotify keys), from Wikipedia, and from your Navidrome server's artist info (Last.fm).
- **Genres** and genre pages with the tracks in each genre.
- **Folders**: browse the music folders as they are stored on the server.
- **Radio Stations**: internet radio stations from your server (when the server supports them). Radio plays live and cannot be installed.
- **Podcasts**: a Podcasts page in the sidebar for podcasts that you add by their RSS feed address.
  - Paste a feed address and press **Add podcast**. Tosho reads the show name, creator, cover, categories and episodes from the feed. A podcast page opens with a Follow button, a search box, a newest/oldest sort and an About column.
  - Press **Refresh episodes** on a podcast page to get new episodes from the feed. Press **Follow** or **Following** to move a show between the Following list and the Not followed list.
  - Press **Play** on an episode to play it in the player bar. Tosho saves your place in each episode and marks it **Finished** when you reach 95% of it.
  - **Automatic podcast flags**: every episode gets a **Podcast** flag, plus **New**, **In progress** or **Finished** when they apply. Each creator gets a creator page with its own flags: **Podcast creator**, **New episodes** (an unplayed episode from the last 14 days), **Multiple shows** and **Explicit**.

### Playlists

- Shows playlists that already exist on your Navidrome server (for example playlists made in Navidrome or Feishin).
- **Local playlists** stored on this computer.
- **New playlist**: press the **+** button in the Playlists section. Choose **New empty playlist** and give it a name to make a normal playlist, or choose **New smart playlist** to build one from rules. To add songs to an empty playlist later, right-click a song and choose **Add to playlist**.
- **Smart playlists** that build themselves from rules. You choose whether a track must match all rules or any rule. Rule fields: genre, artist, album, track title, year, duration, times played here, times skipped here, taste score and favorite. Operators: contains, does not contain, equals, is, greater than, at least, less than, at most.
- **Import** button in the Playlists section:
  - **Feishin / Navidrome**: copies a server playlist into tosho as a local playlist. Your original playlist is not changed.
  - **CSV file**: choose a CSV file with a title column and an artist column, for example a playlist export from Spotify or Exportify. tosho matches each row with the songs already on your Navidrome server and adds the matches to a new playlist. After the import, tosho lists the songs that are not on your server, and you can copy that list. No internet connection is needed. Your own free Spotify Client ID and Client Secret in Settings › Imports are only used for Spotify photos, genres and follower counts on artist pages.
  - **Text list**: paste one track per line as `Title - Artist`, or paste JSON with title and artist fields.

### Shuffle mixes

- **Random mix** button on playlists, albums, genres, favorites, tracks and Home: drops you at a random track and shuffles the rest of the list.
- **Shuffle** button in the player bar: reshuffles the playlist while you are listening. The current track keeps playing.
- Both buttons can be turned on or off in Settings › Playback.

### Player

- Play and pause, previous and next, seek and volume. The shuffle and loop buttons sit next to previous and next, like Spotify. Loop cycles: off, playlist loop, song loop.
- **Connect to a device**: the cast button starts a small local web server. Open the shown address in the browser on a TV, phone or tablet on the same Wi-Fi network. The device shows a TV layout with big album art, title, progress and controls, and plays the sound itself. The computer is muted while casting. Bluetooth speakers and TVs use the system Bluetooth sound output; pair them in the system sound settings.
- **Miniplayer**: opens a small always-on-top window. Drag it by its top edge, resize it freely, and it switches between compact, wide and tall layouts. It has cover art, title, progress, seek, volume, shuffle, loop and playback controls, and stays in step with the main window.
- **Downloaded mark**: a song shows a green check mark when it is downloaded. A song that is not downloaded shows a download arrow.
- **Queue panel**: see what is playing and what comes next. Move tracks up or down, remove tracks, jump to any track and clear the queue.
- **Right-click menu on songs**: right-click a track row, a queue row or the track in the player bar. The menu has Play now, Play next, Add to queue, Add to playlist, Add or remove favorite, Exclude from taste profile, Sleep timer, Go to artist, Go to album, Play song radio, View credits and Copy track info.
- **Reorder playlist songs**: open a static local playlist or a server playlist and drag a song up or down. A gold line shows where it will land. Hover a song and use the **up** and **down** arrow buttons for the same change without a drag. The order is saved to the playlist. Smart playlists follow their rules, so you cannot reorder them. When another sort is active, set **Sort by** to **Default** to change the order.
- **Search in a playlist**: open a playlist and type in the **Search in playlist…** box next to the sort buttons. Tosho shows only songs whose title, artist, album or genre contains your words. Press **Play** on a song to play the matching songs from that point. Press the **X** or **Clear search** to show all songs again. Drag reorder works when the search box is empty.
- **Rename a playlist**: open the playlist and click its title. Type a new name and press **Save** (or Enter). Press **Cancel** (or Esc) to keep the old name. This works for local, smart and server playlists.
- **Public server playlists**: open a server playlist and press **Make public** to let every user on your Navidrome server see and play it. The button then shows **Make private**, and the page shows a **Public** mark. Press it again to hide the playlist from other users. Only the owner or an administrator of the server can change this.
- **Playlist pictures**: open any playlist and press **Set picture** to choose a custom image. Press **Change picture** or **Remove picture** to update it. You can also right-click a playlist in the sidebar and choose **Set picture…**, **Change picture…** or **Remove picture**. This works for local, smart and server playlists. The picture shows as the playlist cover and as a small thumbnail in the sidebar. Supported files: PNG, JPG, WEBP, GIF, BMP and AVIF.
- **Organize playlists**: drag a playlist in the sidebar to change its order. Right-click a playlist for **Pin to top**, **Move up**, **Move down** and **Delete playlist**. Tosho asks you to confirm before it deletes a playlist. Press the pin button on a playlist (or right-click and choose **Pin to top**) to keep it at the top of the list. Pinned playlists stay above the other playlists. The order works for local, smart and server playlists, and tosho remembers it.
- **Playbar links**: click the song title in the player bar or in a list to open its song card, or click the artist name to open the artist page. Artist names are also links in the queue.
- **Heart button**: the heart at the left of the player bar adds the current song to favorites or removes it.
- **Song card**: click a song title to see the track facts and background information found online. Niche songs without a confident match show only the track facts. The lookup is on Wikipedia and the result is cached on this computer.
- **Auto DJ**: when the queue ends, picks the next track from your library. It uses a taste score kept on this computer: tracks you finish get a higher score, tracks you skip get a lower score. Tracks you heard recently in the same session are picked less often. Auto DJ can be turned off in Settings.
- **Sleep timer**: pauses playback after 15, 30, 45 or 60 minutes, or at the end of the current track. Can be turned off in Settings › Playback.
- **Audio options** in Settings › Audio:
  - Equalizer presets: Flat, Bass boost, Vocal, Rock, Electronic, Spatial and a custom equalizer with bass, mid and treble sliders (-12 to +12 dB). You can save your own presets and pick or delete them later.
  - 360° spatial audio: moves the sound around your head with HRTF. Use headphones for the best result.
  - Mono audio: mixes both channels into one.
  - Overall gain: changes the loudness of all sound in the app. Use the − and + buttons (hold to repeat) to move it from -40 dB to +12 dB in 1 dB steps, or press **Reset** to return to 0 dB. Lower it when the volume slider is still too loud near the bottom. 0 dB keeps the normal level.
- **Taskbar controls**: hover over the Tosho icon on the Windows taskbar to see the thumbnail preview. It has Rewind (previous track), Play or Pause, and Skip (next track) buttons. The buttons work while the main window is open.
- **Song settings** button at the bottom right of the player bar:
  - Crossfade (0 to 12 seconds, step 0.5): fades the end of a song out over the chosen length and fades the next song in. Tosho has one audio player, so the songs do not overlap. When crossfade is Off, songs change as before.
  - Playback speed (0.5× to 2×, step 0.05): changes the speed and keeps the pitch.
  - Pitch (-12 to +12 semitones): changes the pitch and the speed together, like a record player.
  - **Reset song settings** sets crossfade to Off, speed to 1× and pitch to 0. Tosho remembers these values.
- **Visualizer**: live bars, wave or mirrored bars drawn from the audio. The **Butterchurn** style is a full screen music visualizer with a long list of about 470 presets. Pick a preset, let Auto change it every 28 seconds, or click the canvas for a random next preset. Toggle and style are in Settings › Visualizer.
- **Lyrics**: asks several public lyric sites for the current track. You choose which sites are used in Settings › Lyrics. The built-in sources are LRCLIB, Lyrics.ovh, Genius, Musixmatch, AZLyrics and Letras.mus.br.
- **Install music locally**: the Install button on albums and playlists downloads the tracks to a folder on your computer. The default folder is `Music/Tosho`; you can change it in Settings › Imports. tosho keeps a list of installed tracks. Radio streams cannot be installed. A progress bar shows each download for a single song or a whole playlist. When a song is downloaded, tosho also saves its genre, lyrics, artist and artist biography locally in one `tosho-metadata.json` file in the music folder; repeat downloads replace the old entry and the old audio file, so no duplicate files are made.

### First start

- On first start, a short walkthrough tour shows the new features and where each setting lives. The last step asks for consent to the EULA and the Privacy Policy.
- You can replay the tour from Settings at any time.

## Photosensitivity and flash warning

The full screen visualizer shows moving patterns, bright colors and flashing lights. Some Butterchurn presets flash more than others. A small number of people can get seizures or black out from flashing lights, even when they have never had a seizure before. Stop the visualizer and take a break if you feel dizzy, confused, sick or have trouble seeing. Keep the room light on, sit away from the screen, take breaks, turn on Reduce motion in Settings › Accessibility, or pick a calmer visualizer style. The Windows installer shows this warning before installation (first screen: **Photosensitivity warning**), and it is in the EULA and in Settings › Legal.

## Requirements

- Node.js 20.19 or newer (Node 22 or 24 is recommended).
- A Navidrome server that you can reach from the same computer.
- Your Navidrome username and password.
- Optional: a Spotify Client ID and Client Secret for Spotify imports.
- Optional: internet access for lyrics and Spotify imports.

You do not need to install ffmpeg to use this app. Navidrome needs ffmpeg on the server side.

## Run the app in development

```bash
npm install
npm run icons
npm run dev
```

`npm run icons` makes `build/icon.svg`, `build/icon.png` and `build/icon.ico` from the SVG logo, the installer pictures in `build/installer/` (window screens, buttons, switches and progress frames), and the small stub file `build/empty-uninstaller.bin`. The installer pictures show the app version. Run it again if you change the logo, the version or the installer pictures.

## Build and package

```bash
npm run typecheck   # TypeScript check for the main and renderer code
npm run build       # Builds the app into out/
npm run dist:win    # Windows NSIS installer, built on Windows
npm run dist:linux  # Linux AppImage, built on Linux
npm run ios:sync    # iPhone app: build the screens and copy them into ios/ (sync on a Mac)
npm run ios:open    # iPhone app: open the Xcode project (Mac only)
```

Build the Linux package on Linux. Build output goes to `release/` (Windows: `release/Tosho-<version>-win-x64.exe`). Run `npm run icons` once before the first `npm run dist:win`: the installer pictures and `build/empty-uninstaller.bin` are generated, not stored in git.

## GitHub Actions

`.github/workflows/windows.yml` builds the Windows installer on a GitHub `windows-latest` machine. It runs on a push to `master`, on a pull request, and by hand from the Actions tab.

- On a branch or pull request, the workflow uploads the installer as a build artifact. Download `Tosho-windows-installer` from the workflow run.
- On a `v*` tag (for example `v1.0.1`), the workflow also makes a GitHub Release and attaches `Tosho-<version>-win-x64.exe` to it.

The workflow needs no secrets. Linux is not built on GitHub: build the AppImage on Linux from the source code with `npm run dist:linux`.

The Windows installer is made with NSIS and uses its own window, drawn by `build/installer.nsi` with pictures from `build/installer/`. It uses the same plum, amber and cream colours as the app, with the tosho placeholder logo and a dark title bar. It installs for the current user only into `%LOCALAPPDATA%\Programs\Tosho`. You can type another folder (spaces are fine) or pick one with **Browse**, which opens the Windows folder picker. Any old copy is removed first. The first screen has a **Photosensitivity warning** link that opens the full flash warning, and a switch row for the desktop shortcut (on by default; click anywhere on the row). Turning it off also removes an old desktop shortcut. Then the window shows the copy progress and a **Done** screen with an **Open tosho now** switch row (on by default), **Open folder** and **Finish**. A Start menu shortcut named `tosho` is always made. The installer writes the uninstaller in one pass and adds an entry in Windows **Apps**. The window stays open while a silent copy of the executable does the work. For silent use it accepts `/S`, `/currentuser`, `--no-desktop-shortcut` and `--delete-app-data`. The uninstaller has its own window with **Remove tosho** / **Cancel** and a switch **Also delete my settings and downloads** (off by default). It stops a running tosho before it removes the files. The app data folder (installed music) can be changed in Settings › Imports; by default it is `Music/Tosho`. The installer includes `LICENSE.txt` from `LICENSE`. The installer script and `build/nsis/uninstaller.nsh` (based on the electron-builder template) are hand-written source files. `build/installer/*.bmp` and `build/empty-uninstaller.bin` come from `npm run icons`.

## How it connects to Navidrome

The app uses the Subsonic API that Navidrome provides, including:

- `ping` to check the server address and account.
- `getAlbumList2` for album lists, `getArtists`, `getArtist`, `getAlbum`, `search3`, `getRandomSongs` and `getSongsByGenre` for the library.
- `getGenres`, `getStarred2`, `star` and `unstar` for genres and favorites.
- `getIndexes` and `getMusicDirectory` for folders.
- `getInternetRadioStations` for radio stations.
- `getPlaylists`, `getPlaylist` and `deletePlaylist` for server playlists.
- `stream` for audio, `getCoverArt` for images and `scrobble` when server scrobbling is turned on in Settings.

API requests run in the Electron main process. They use the Subsonic token method: the app sends a random salt and an MD5 hash of the password plus that salt. The password itself is not sent in the request URL.

Audio and cover images also pass through the main process. The screen uses `tosho://stream/...`, `tosho://cover/...`, `tosho://radio/...` and `tosho://image/...` addresses. Spotify, lyric and artist profile requests also run in the main process, not in the screen. The screen cannot read the password or build requests for other servers.

## Data and privacy summary

See `src/renderer/src/legal/` for the full documents. In the app, open Settings › Legal. In short:

- **Stored on this computer** in Electron's user data folder: session (`session.json`), settings (`settings.json`), local playlists (`playlists.json`), listening stats (`stats.json`), installed track list (`installed.json`).
- **Password**: encrypted with the operating system safe storage (DPAPI on Windows; system keyring on Linux when available). If secure storage is not available, the password stays in memory only and is not written to disk. Sign out removes `session.json`.
- **Taste scores and play counts** from Auto DJ and Home stay on this computer unless you turn on server scrobbling in Settings.
- **Spotify**: the app sends your Client ID and Secret only to Spotify's token service, and the link you paste only to Spotify's Web API.
- **Lyrics**: the app sends the track title and artist name to the lyric sites you enable.
- **Backups**: when backups are on (default), copies of the local data files go to `Documents/Tosho/Backup`. The saved session is not copied.
- **Local data removal**: Settings › Privacy lets you delete the local data files and sign out.
- The app has no analytics, no ads and no tosho account. It does not collect data on any tosho server.

## Legal documents

- `LICENSE` (project root): MIT License for the tosho source code. tosho is open source.
- `src/renderer/src/legal/PRIVACY.md`: Privacy Policy.
- `src/renderer/src/legal/EULA.md`: End User License Agreement (terms of service).
- `src/renderer/src/legal/INTELLECTUAL_PROPERTY.md`: Intellectual Property and trademark notice.
- `src/renderer/src/legal/DATA_SECURITY.md`: Data Consent and Security.
- `src/renderer/src/legal/THIRD_PARTY_LICENSES.md`: Third-Party Licenses.

The same documents are shown in the app under Settings › Legal.

## Project layout

```text
src/
  main/
    index.ts          Window, IPC handlers, custom protocol
    navidrome.ts      Subsonic client, session storage, media proxy, downloads
    store.ts          Settings, local playlists, stats, installed list, backups
    podcasts.ts       Podcast RSS feed fetch, parse and saved episode progress
    lyrics.ts         Lyric site plugins (best-effort web lookup)
    spotify.ts        Spotify link import and text list import
  preload/            Small bridge that exposes the typed window.tosho API
  renderer/src/
    App.tsx           App shell, navigation, sidebar
    usePlayer.ts      Queue, shuffle mixes, Auto DJ, sleep timer, audio effects, analyser
    smart.ts          Smart playlist rule logic
    views/            Home, Favorites, Albums, Tracks, Artists, Genres, Folders, Radio,
                      podcasts, creators, playlists, settings, legal
    components/       Player bar, queue, lyrics, visualizer, onboarding, import, track rows
    legal/            Policy and licence documents shown in the app
  shared/types.ts     Types shared by main, preload and renderer
build/                App icons, installer UI script (build/installer.nsi, build/nsis/) and installer art (build/installer/)
scripts/              Icon and installer art generator
```

## Current limits

- Lyrics come from public web pages. Sites change their markup or block automated access, so a source can fail or return nothing at times. Each source can be turned off in Settings › Lyrics.
- Spotify import needs your own Spotify Client ID and Client Secret, and the playlist or album must be public.
- Radio streams play live and cannot be installed for offline use.
- Podcasts load new episodes only when you press Refresh episodes on the podcast page. Crossfade fades the end and start of songs and does not overlap two songs at the same time. A pitch change also changes the playback speed.
- Home recommendations, taste scores and Auto DJ use listening stats stored on this computer only. Another computer has its own stats.
- The library list loads up to 500 albums and up to 5000 tracks from the server. Tracks view shows the first 500 rows, but Play all uses the full list.
- The app does not change your Navidrome library, except for deleting a server playlist when you choose Delete on its page, and scrobbling when you turn it on.
- HTTPS servers need a certificate that the operating system trusts.
- The Windows installer is not code-signed, so Windows SmartScreen may show a warning.
- The Linux AppImage build has not been tested on Windows; build and test it on Linux.
