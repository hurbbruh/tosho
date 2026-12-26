# tosho Data Consent and Security

Last updated: 18 December 2026

## 1. Your consent

tosho asks for your explicit consent at the end of the welcome tour on first start. Consent covers the local data described in the Privacy Policy: the saved sign-in, settings, local playlists, listening stats and backups in Documents\Tosho\Backup.

tosho asks for no consent for data that it does not collect. There are no tosho accounts, no analytics and no telemetry.

You can withdraw consent at any time in Settings › Delete local data and sign out. This removes the local settings, playlists, play stats, installed-file records and saved sign-in from this device. On the desktop it does not remove music files that you installed in your music folder. In the iPhone app it also removes downloaded music and the backup kept in app storage. You can also turn off individual features: lyrics lookup, server scrobbling, automatic backup and Spotify import.

## 2. How tosho protects your data

- Your Navidrome password is encrypted at rest with Electron safe storage. On Windows this uses the Data Protection API (DPAPI) that is tied to your Windows user account. On Linux it uses your system keyring when one is available.
- If secure storage is not available (for example a phone without a keychain), tosho does not write the password to disk. It keeps the password in memory for the current session only, and you sign in again next time.
- The renderer screen never sees your password. All Navidrome API requests and streams run in the Electron main process, and the screen receives media through the tosho:// address.
- The renderer runs with context isolation, sandboxing and no Node.js access. It can call only the small typed bridge in the preload script.
- The app window blocks navigation to outside pages and opens no popup windows.
- API requests use the Subsonic token method: a random salt and an MD5 hash of the password plus the salt. The password itself is not sent in the request URL.
- Local data files are written with owner-only permissions where the operating system supports them.

## 3. What leaves your device

tosho talks to the network only when a feature needs it:

- Your Navidrome server, for sign-in, browsing, streaming, cover art and optional scrobbles.
- Enabled lyric websites, with the track title, artist and album name, when you press Lyrics.
- Spotify, with the link you paste and your own developer keys, when you import a Spotify link.
- Radio station streams that you play.

All network requests to these services are made by the Electron main process, not by the screen.

## 4. Installed music and backups

- Install saves audio files from your Navidrome server into the music folder that you choose. The default is Music\Tosho. These files are not encrypted and are ordinary music files that other apps can play.
- The backup folder Documents\Tosho\Backup holds copies of settings, playlists, stats, installed-file records and the encrypted sign-in. The settings file can contain your Spotify keys and your music folder path. Backups are not encrypted beyond the encrypted sign-in, so keep them in a private Windows or Linux account and delete them if you do not want them.
- The Windows installer lets you choose where the app files go. App data is stored in your user profile and backed up to Documents\Tosho\Backup.

## 5. Limits

No app can be perfectly secure. Someone with access to your unlocked device or account, or to your encrypted backup and your sign-in, may be able to read local files. Keep your device locked, use a strong password and keep your system updated. Third-party sites can change how they work at any time.

## 6. Reporting a security problem

Please report security problems privately to tosho.contact.hq@gmail.com instead of posting them publicly. Include steps to reproduce the problem and the version of tosho.
