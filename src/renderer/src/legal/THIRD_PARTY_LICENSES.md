# tosho Third-Party Licences

Last updated: 18 December 2026

tosho is built with open-source software. This document lists the main packages and tools. Each package stays under its own licence, and the full licence text ships with the package in node_modules and in the packaged app resources. This list is a summary, not a replacement for the licence texts.

## Runtime packages included in the packaged app

- Electron (MIT License) - desktop application framework. Electron bundles Chromium (BSD-style licence and other open-source licences), Node.js (MIT License) and other libraries; their notices ship with Electron.
- React (MIT License) - user interface library.
- React DOM (MIT License) - web renderer for React.

## Build, packaging and development packages

These packages build the app or prepare its assets. Some are included in the packaged app as support files, and none change the licence of the tosho code.

- Electron (MIT License)
- electron-vite (MIT License)
- Vite (MIT License)
- @vitejs/plugin-react (MIT License)
- TypeScript (Apache License 2.0)
- electron-builder (MIT License)
- sharp (Apache License 2.0)
- png-to-ico (MIT License)
- @types/node, @types/react, @types/react-dom (MIT License)

## Fonts, icons and images

- The tosho app icon, logo and on-screen artwork in this build are plain placeholders. No third-party icon library is bundled. Final artwork will replace the placeholders later.
- The interface uses fonts that are already installed on your operating system (for example Segoe UI, Palatino Linotype, Georgia on Windows). tosho does not bundle font files.

## External services used at runtime (not bundled)

tosho does not include these services. It connects to them at your request, and their own terms and privacy policies apply.

- Navidrome server (Subsonic API) - the music server that you or your provider operate.
- Spotify Web API - used for importing a link that you paste and for artist photos, genres and follower counts on artist pages, with your own Spotify developer keys.
- Wikipedia REST API - used to look up an artist biography and photo when you open an artist page. Artist names are sent to Wikipedia.
- Last.fm artist info through Navidrome - the getArtistInfo2 call from your own Navidrome server, used as a fallback for artist biography and image.
- Lyric websites: LRCLIB, Lyrics.ovh, Genius, Musixmatch, AZLyrics and Letras.mus.br - used only when you press Lyrics, and only for the sites you enable.
- Internet radio stations - streamed only when you press Play.
- Electron safe storage - uses Windows DPAPI or a Linux system keyring to encrypt the saved password.

## Names and trademarks

All product and company names, including Navidrome, Spotify, Feishin, Wikipedia, Last.fm, Genius, Musixmatch, AZLyrics and Letras.mus.br, are trademarks of their owners. tosho is not affiliated with or endorsed by any of them.

## Licence questions

Questions about licences: tosho.contact.hq@gmail.com.
