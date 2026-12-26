# tosho Privacy Policy

Last updated: 18 December 2026

tosho is a phone music player that connects to a Navidrome server that you choose. tosho is open source software. The tosho project does not run any servers that collect your data. This policy explains what data tosho handles on your device and what leaves your device.

## 1. Data tosho stores on your computer

- Server sign-in: the Navidrome server address, your username and your password. The password is encrypted with the operating system safe storage (DPAPI on Windows, a system keyring on Linux). If safe storage is not available, tosho keeps the password in memory only and does not write it to disk.
- Settings: your playback options, audio options, lyric site choices, Spotify keys (if you add them) and music folder path, in the file settings.json.
- Playlists: playlists that you create, import or build as smart playlists, in the file playlists.json.
- Listening data: per-track play counts, skips, completions and a local taste score used by Auto DJ and recommendations, in the file stats.json.
- Installed tracks: a list of music files that you installed with tosho, in the file installed.json.
- Backups: copies of the data above in Documents\Tosho\Backup when backup is enabled (desktop), or in app storage (iPhone). The saved sign-in is left out.
- Installed music: audio files that you choose to install, in your music folder.

tosho does not collect analytics, telemetry, crash reports, advertising identifiers or location data. tosho has no user accounts of its own and no servers of its own.

## 2. Data that leaves your computer

Your computer contacts other services only for the features you use:

- Your Navidrome server: when you sign in, browse your library, play music, load cover art or send scrobbles (if you enable that setting). Your server is operated by you or your provider under their own privacy rules.
- Lyrics websites: when you press the Lyrics button, tosho sends the current track title, artist and album name to the lyric sites that you enabled in Settings. The sites that can be enabled are LRCLIB, Lyrics.ovh, Genius, Musixmatch, AZLyrics and Letras.mus.br. Their own privacy policies apply.
- Spotify: when you import a Spotify link, tosho sends the link and uses the Spotify Client ID and Secret that you added to request the track list from the Spotify Web API. The keys are stored on your computer and sent only to Spotify. If you added Spotify keys, artist pages also send the artist name to the Spotify Web API to find a photo, genres and follower count.
- Artist information: when you open an artist page, tosho sends the artist name to Wikipedia and asks your own Navidrome server for artist info (which Navidrome may get from Last.fm). Wikipedia and Last.fm apply their own privacy policies. No Spotify keys are needed for Wikipedia or Navidrome artist info.
- Radio stations: when you play an internet radio station, tosho connects to the stream address from your Navidrome server.
- Updates and websites: tosho does not check for updates automatically. Links that open a website open in your normal browser.

tosho does not sell, rent or share personal data. tosho does not use data for advertising.

## 3. Legal bases and your rights

Depending on where you live, data protection laws such as the GDPR (European Union and United Kingdom) and the CCPA/CPRA (California) give you rights over personal data. Because tosho keeps your data on your own computer and the tosho project never receives it, you can exercise these rights directly:

- Access and portability: your settings, playlists and stats are plain JSON files in the data folder shown in Settings. Copy them at any time.
- Correction: change settings in the app or edit your library on Navidrome.
- Deletion: use Settings › Delete local data and sign out. This removes the local settings, playlists, stats, installed-file records and saved sign-in from this device. In the iPhone app it also removes downloaded music and the backup kept in app storage. On the desktop you can also delete the tosho data folder, the backup folder and installed music files yourself.
- Withdrawal of consent: delete local data or turn off the related feature in Settings (lyrics, scrobbling, Spotify import, backups).
- Objection and restriction: turn off the feature that contacts a third party, or do not use that feature.

tosho is not directed to children under 13 (or the age required in your country), and the tosho project does not knowingly collect personal data from children. A parent or guardian can delete local data as described above.

## 4. Third parties

Your Navidrome server operator, Spotify, Wikipedia, Last.fm, the lyric websites and radio station operators process data under their own policies. tosho is not affiliated with or endorsed by any of them. See the Third-party licenses document for the full list.

## 5. Retention

tosho keeps local data until you delete it in Settings, delete the files yourself, or uninstall and remove the data folder. The tosho project keeps no copy.

## 6. Changes to this policy

The maintainers may update this policy with a new release. The date at the top shows the latest change. Important changes are described in the release notes.

## 7. Contact

Questions about this policy: tosho.contact.hq@gmail.com.
