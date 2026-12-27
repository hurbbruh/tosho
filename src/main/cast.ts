import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import type { BrowserWindow } from 'electron'
import { networkInterfaces } from 'node:os'
import { randomBytes } from 'node:crypto'
import type { CastCommand, CastConnectInfo, CastDevice, CastInfo, CastState } from '../shared/types'
import { handleMediaRequest } from './navidrome'
import {
  CAST_DEFAULT_MEDIA_RECEIVER,
  CAST_NAMESPACE,
  CAST_RECEIVER,
  CastConnection,
  closeCastDiscovery,
  getCastDevices
} from './chromecast'

interface ChromecastSession {
  connection: CastConnection
  device: CastDevice
  transportId: string
  sessionId: string
  mediaSessionId: number | null
  loadedSongId: string | null
  tvState: string
  tvPosition: number
  tvPositionAt: number
  syncBusy: boolean
  syncAgain: boolean
  closed: boolean
}

interface CastSession {
  server: Server
  port: number
  token: string
  state: CastState
  commandTargets: () => BrowserWindow[]
  localPage: boolean
  chromecast: ChromecastSession | null
}

let cast: CastSession | null = null

const EMPTY_STATE: CastState = {
  songId: null,
  title: 'Nothing playing',
  artist: '',
  album: '',
  coverArt: null,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: 1,
  shuffleActive: false,
  repeatMode: 'off',
  upNext: [],
  accent: '#ffb454',
  accentInk: '#2a1608',
  surface: '#1a1226',
  text: '#f5eefb'
}

const ALLOWED_ACTIONS = new Set([
  'toggle',
  'next',
  'previous',
  'seek',
  'setVolume',
  'toggleShuffle',
  'cycleRepeat'
])

function lanUrls(port: number, token: string): string[] {
  const urls: string[] = []
  const net = networkInterfaces()
  for (const list of Object.values(net)) {
    for (const address of list ?? []) {
      if (address.family === 'IPv4' && !address.internal) {
        urls.push(`http://${address.address}:${port}/tv/${token}`)
      }
    }
  }
  if (urls.length === 0) urls.push(`http://127.0.0.1:${port}/tv/${token}`)
  return urls
}

export function getCastInfo(): CastInfo {
  if (!cast) return { running: false, port: 0, token: '', urls: [] }
  const running = cast.localPage || cast.chromecast !== null
  return {
    running,
    port: cast.port,
    token: cast.token,
    urls: cast.localPage ? lanUrls(cast.port, cast.token) : [],
    device: cast.chromecast?.device ?? null,
    page: cast.localPage
  }
}

export function updateCastState(state: CastState): void {
  if (!cast) return
  cast.state = { ...EMPTY_STATE, ...state }
  if (cast.chromecast) void syncChromecast(cast)
}

const mimeCache = new Map<string, string>()

function isIpv4(value: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(value)
}

function mediaHost(session: CastSession, cc: ChromecastSession): string {
  const local = cc.connection.localAddress
  if (local && isIpv4(local)) return local
  for (const url of lanUrls(session.port, session.token)) {
    try {
      const host = new URL(url).hostname
      if (isIpv4(host)) return host
    } catch {
    }
  }
  return '127.0.0.1'
}

function audioHeader(response: Response): string | null {
  const header = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  return header.startsWith('audio/') ? header : null
}

async function mediaContentType(id: string): Promise<string> {
  const cached = mimeCache.get(id)
  if (cached) return cached
  let type = 'audio/mpeg'
  try {
    const response = await handleMediaRequest(
      new Request(`tosho://stream/${encodeURIComponent(id)}`, {
        headers: { Range: 'bytes=0-0' },
        signal: new AbortController().signal
      })
    )
    const header = audioHeader(response)
    if (header) type = header
    void response.body?.cancel().catch(() => undefined)
  } catch {
  }
  mimeCache.set(id, type)
  return type
}

function applyMediaStatus(cc: ChromecastSession, reply: Record<string, unknown>): void {
  const statuses = Array.isArray(reply.status) ? reply.status : []
  const first = statuses[0]
  if (!first || typeof first !== 'object') return
  const item = first as Record<string, unknown>
  if (typeof item.mediaSessionId === 'number') cc.mediaSessionId = item.mediaSessionId
  if (typeof item.playerState === 'string') cc.tvState = item.playerState
  if (typeof item.currentTime === 'number') {
    cc.tvPosition = item.currentTime
    cc.tvPositionAt = Date.now()
  }
}

function chromecastMediaRequest(
  cc: ChromecastSession,
  data: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const payload = { ...data }
  if (cc.mediaSessionId !== null && payload.mediaSessionId === undefined) {
    payload.mediaSessionId = cc.mediaSessionId
  }
  return cc.connection.request(CAST_NAMESPACE.media, payload, cc.transportId, 15000)
}

async function applyChromecastState(session: CastSession, cc: ChromecastSession): Promise<void> {
  if (cc.closed) return
  const state = session.state
  const songId = state.songId
  if (!songId) return
  if (cc.loadedSongId !== songId) {
    const base = `http://${mediaHost(session, cc)}:${session.port}/tv/${session.token}`
    const audioUrl = `${base}/audio?id=${encodeURIComponent(songId)}`
    const contentType = await mediaContentType(songId)
    if (cc.closed) return
    const metadata: Record<string, unknown> = {
      metadataType: 0,
      title: state.title,
      artist: state.artist,
      albumName: state.album
    }
    if (state.coverArt) {
      metadata.images = [{ url: `${base}/cover?id=${encodeURIComponent(state.coverArt)}` }]
    }
    cc.loadedSongId = songId
    cc.mediaSessionId = null
    cc.tvState = state.isPlaying ? 'PLAYING' : 'PAUSED'
    cc.tvPosition = Math.max(0, state.currentTime || 0)
    cc.tvPositionAt = Date.now()
    const reply = await chromecastMediaRequest(cc, {
      type: 'LOAD',
      media: {
        contentId: audioUrl,
        contentUrl: audioUrl,
        streamType: 'BUFFERED',
        contentType,
        metadata
      },
      autoplay: state.isPlaying,
      currentTime: Math.max(0, state.currentTime || 0)
    })
    if (/^(LOAD_FAILED|LOAD_CANCELLED|INVALID_REQUEST|ERROR)$/.test(String(reply.type ?? ''))) {
      cc.loadedSongId = null
      return
    }
    applyMediaStatus(cc, reply)
    return
  }
  if (state.isPlaying && cc.tvState !== 'PLAYING' && cc.tvState !== 'LOADING' && cc.tvState !== 'BUFFERING') {
    const reply = await chromecastMediaRequest(cc, { type: 'PLAY' })
    applyMediaStatus(cc, reply)
  } else if (!state.isPlaying && cc.tvState === 'PLAYING') {
    const reply = await chromecastMediaRequest(cc, { type: 'PAUSE' })
    applyMediaStatus(cc, reply)
  }
  const expected =
    cc.tvState === 'PLAYING' ? cc.tvPosition + (Date.now() - cc.tvPositionAt) / 1000 : cc.tvPosition
  if (Math.abs(expected - (state.currentTime || 0)) > 2.5) {
    const target = Math.max(0, state.currentTime || 0)
    const reply = await chromecastMediaRequest(cc, { type: 'SEEK', currentTime: target })
    applyMediaStatus(cc, reply)
    cc.tvPosition = target
    cc.tvPositionAt = Date.now()
  }
}

async function syncChromecast(session: CastSession): Promise<void> {
  const cc = session.chromecast
  if (!cc || cc.closed) return
  if (cc.syncBusy) {
    cc.syncAgain = true
    return
  }
  cc.syncBusy = true
  try {
    do {
      cc.syncAgain = false
      await applyChromecastState(session, cc)
    } while (cc.syncAgain && !cc.closed)
  } catch {
  } finally {
    cc.syncBusy = false
  }
}

function handleChromecastLost(session: CastSession, cc: ChromecastSession): void {
  if (cc.closed) return
  cc.closed = true
  if (session.chromecast === cc) session.chromecast = null
  try {
    cc.connection.close()
  } catch {
  }
  if (!session.localPage && cast === session) void shutdownSession(session)
}

function openChromecast(session: CastSession, device: CastDevice): Promise<ChromecastSession> {
  return new Promise((resolve, reject) => {
    let settled = false
    let opened: ChromecastSession | null = null
    const connection = new CastConnection(device.host, device.port || 8009, {
      onMessage: (namespace, data) => {
        if (!opened) return
        if (namespace === CAST_NAMESPACE.receiver && data.type === 'RECEIVER_STATUS') {
          const status = data.status as Record<string, unknown> | undefined
          const apps = Array.isArray(status?.applications)
            ? (status?.applications as Array<Record<string, unknown>>)
            : []
          const running = apps.find((app) => app.appId === CAST_DEFAULT_MEDIA_RECEIVER)
          if (!running && opened.sessionId) handleChromecastLost(session, opened)
        }
      },
      onClose: () => {
        if (opened) handleChromecastLost(session, opened)
      }
    })
    connection
      .open()
      .then(() =>
        connection.request(
          CAST_NAMESPACE.receiver,
          { type: 'LAUNCH', appId: CAST_DEFAULT_MEDIA_RECEIVER },
          CAST_RECEIVER,
          20000
        )
      )
      .then((reply) => {
        if (reply.type === 'LAUNCH_ERROR') {
          throw new Error(String(reply.reason || 'The TV refused to open the player.'))
        }
        const status = reply.status as Record<string, unknown> | undefined
        const apps = Array.isArray(status?.applications)
          ? (status?.applications as Array<Record<string, unknown>>)
          : []
        const app = apps.find((item) => item.appId === CAST_DEFAULT_MEDIA_RECEIVER)
        if (!app || typeof app.transportId !== 'string') {
          throw new Error('The TV did not start the music player.')
        }
        connection.connectTo(app.transportId)
        opened = {
          connection,
          device,
          transportId: app.transportId,
          sessionId: app.sessionId != null ? String(app.sessionId) : '',
          mediaSessionId: null,
          loadedSongId: null,
          tvState: 'IDLE',
          tvPosition: 0,
          tvPositionAt: Date.now(),
          syncBusy: false,
          syncAgain: false,
          closed: false
        }
        settled = true
        resolve(opened)
      })
      .catch((error: unknown) => {
        connection.close()
        if (!settled) {
          settled = true
          const message = error instanceof Error ? error.message : ''
          reject(new Error(message || 'Could not connect to this TV.'))
        }
      })
  })
}

async function disconnectChromecast(session: CastSession): Promise<void> {
  const cc = session.chromecast
  if (!cc) return
  session.chromecast = null
  cc.closed = true
  try {
    if (cc.sessionId) {
      await cc.connection.request(
        CAST_NAMESPACE.receiver,
        { type: 'STOP', sessionId: cc.sessionId },
        CAST_RECEIVER,
        4000
      )
    }
  } catch {
  } finally {
    try {
      cc.connection.close()
    } catch {
    }
  }
}

function sendJson(res: ServerResponse, status: number, value: unknown): void {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  })
  res.end(body)
}

function sendText(res: ServerResponse, status: number, body: string, type = 'text/plain; charset=utf-8'): void {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' })
  res.end(body)
}

async function forwardMedia(
  req: IncomingMessage,
  res: ServerResponse,
  kind: 'stream' | 'cover',
  id: string
): Promise<void> {
  const url =
    kind === 'stream'
      ? `tosho://stream/${encodeURIComponent(id)}`
      : `tosho://cover/${encodeURIComponent(id)}?size=600`
  const headers = new Headers()
  if (req.headers.range) headers.set('Range', req.headers.range)
  let upstream: Response
  try {
    upstream = await handleMediaRequest(new Request(url, { method: 'GET', headers }))
  } catch {
    sendText(res, 502, 'Could not load the media.')
    return
  }
  if (!upstream.ok && upstream.status !== 206) {
    sendText(res, upstream.status, 'The media is not available.')
    return
  }
  const outHeaders: Record<string, string> = {}
  for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'cache-control']) {
    const value = upstream.headers.get(name)
    if (value) outHeaders[name] = value
  }
  res.writeHead(upstream.status, outHeaders)
  if (!upstream.body) {
    res.end()
    return
  }
  const reader = upstream.body.getReader()
  const stopReader = (): void => {
    void reader.cancel().catch(() => undefined)
  }
  res.on('error', stopReader)
  res.on('close', stopReader)
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (res.destroyed || res.writableEnded) {
        stopReader()
        return
      }
      if (value && !res.write(Buffer.from(value))) {
        await new Promise<void>((resolve) => {
          const wake = (): void => {
            res.off('drain', wake)
            res.off('close', wake)
            res.off('error', wake)
            resolve()
          }
          res.once('drain', wake)
          res.once('close', wake)
          res.once('error', wake)
        })
      }
    }
  } catch {
  } finally {
    res.off('error', stopReader)
    res.off('close', stopReader)
  }
  if (!res.writableEnded) res.end()
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let text = ''
    req.on('data', (chunk: Buffer) => {
      text += chunk.toString('utf8')
      if (text.length > 4096) req.destroy()
    })
    req.on('end', () => resolve(text))
    req.on('error', () => resolve(''))
  })
}

function tvPage(token: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>tosho TV</title>
<style>
  :root { --accent: #ffb454; --accent-ink: #2a1608; --surface: #1a1226; --text: #f5eefb; --bg: #0b0712; }
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; background: var(--bg); color: var(--text); font-family: "Segoe UI", system-ui, Arial, sans-serif; overflow: hidden; user-select: none; }
  body { display: flex; flex-direction: column; padding: 3vh 4vw; gap: 2.4vh;
    background: radial-gradient(60vw 60vh at 85% -10%, color-mix(in srgb, var(--accent) 22%, transparent), transparent 70%),
                radial-gradient(50vw 50vh at 5% 110%, color-mix(in srgb, var(--accent) 10%, transparent), transparent 70%), var(--bg); }
  header { display: flex; align-items: center; justify-content: space-between; font-size: 1.6vw; letter-spacing: 0.12em; text-transform: uppercase; color: var(--accent); font-weight: 700; }
  header span:last-child { color: color-mix(in srgb, var(--text) 60%, transparent); letter-spacing: 0.04em; text-transform: none; font-weight: 500; }
  main { flex: 1; display: grid; grid-template-columns: minmax(0, 42%) minmax(0, 1fr); gap: 4vw; min-height: 0; align-items: center; }
  .cover { width: 100%; aspect-ratio: 1; border-radius: 2.4vh; overflow: hidden; background: var(--surface); box-shadow: 0 3vh 8vh rgba(0,0,0,0.55); display: flex; align-items: center; justify-content: center; }
  .cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .cover .note { font-size: 10vh; color: var(--accent); opacity: 0.85; }
  .info { display: flex; flex-direction: column; gap: 2vh; min-width: 0; }
  h1 { margin: 0; font-family: Georgia, "Times New Roman", serif; font-size: clamp(2rem, 5vw, 5.6rem); line-height: 1.04; overflow-wrap: anywhere; }
  .artist { font-size: clamp(1.1rem, 2.2vw, 2.6rem); color: color-mix(in srgb, var(--text) 72%, transparent); margin: 0; }
  .album { font-size: clamp(0.9rem, 1.4vw, 1.5rem); color: color-mix(in srgb, var(--text) 50%, transparent); margin: 0; }
  .progress-row { display: flex; align-items: center; gap: 1.4vw; font-size: clamp(0.9rem, 1.5vw, 1.6rem); font-variant-numeric: tabular-nums; color: color-mix(in srgb, var(--text) 70%, transparent); }
  .track { flex: 1; height: 0.8vh; min-height: 6px; border-radius: 999px; background: color-mix(in srgb, var(--text) 18%, transparent); overflow: hidden; }
  .fill { height: 100%; width: 0%; border-radius: 999px; background: linear-gradient(90deg, var(--accent), #fff); transition: width 0.3s linear; }
  .controls { display: flex; align-items: center; gap: 1.6vw; }
  .ctl { width: clamp(56px, 5.6vw, 96px); height: clamp(56px, 5.6vw, 96px); border-radius: 50%; border: 0; background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--text); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
  .ctl svg { width: 46%; height: 46%; fill: currentColor; }
  .ctl:hover { background: color-mix(in srgb, var(--text) 16%, transparent); }
  .ctl.is-on { color: var(--accent); background: color-mix(in srgb, var(--accent) 18%, transparent); }
  .ctl.play { width: clamp(76px, 7.6vw, 128px); height: clamp(76px, 7.6vw, 128px); background: var(--accent); color: var(--accent-ink); box-shadow: 0 1.4vh 4vh color-mix(in srgb, var(--accent) 35%, transparent); }
  .ctl.play:hover { background: var(--accent); filter: brightness(1.06); }
  .badge { font-size: 0.8em; margin-left: 4px; font-weight: 700; }
  .upnext { display: flex; gap: 1.4vw; overflow: hidden; padding-top: 1.2vh; border-top: 1px solid color-mix(in srgb, var(--text) 12%, transparent); }
  .upnext .label { flex: none; font-size: clamp(0.8rem, 1.1vw, 1.1rem); letter-spacing: 0.14em; text-transform: uppercase; color: var(--accent); font-weight: 700; padding-top: 0.4vh; }
  .upnext .items { display: flex; gap: 1vw; overflow: hidden; flex: 1; }
  .upnext .item { flex: 0 0 auto; max-width: 22vw; padding: 1.2vh 1.4vw; border-radius: 1.4vh; background: color-mix(in srgb, var(--text) 6%, transparent); font-size: clamp(0.85rem, 1.25vw, 1.3rem); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .upnext .item small { display: block; opacity: 0.55; font-size: 0.82em; margin-top: 0.3vh; overflow: hidden; text-overflow: ellipsis; }
  .tap { position: fixed; inset: 0; display: none; align-items: center; justify-content: center; flex-direction: column; gap: 2vh; background: rgba(5, 3, 10, 0.78); z-index: 10; cursor: pointer; font-size: 2.2vw; font-weight: 600; }
  .tap.show { display: flex; }
  .tap small { font-size: 1.1vw; opacity: 0.7; font-weight: 400; }
  @media (max-aspect-ratio: 1/1) { main { grid-template-columns: 1fr; grid-template-rows: auto auto; gap: 3vh; align-content: center; } .cover { max-height: 42vh; width: auto; height: 42vh; margin: 0 auto; aspect-ratio: 1; } .controls { justify-content: center; } }
</style>
</head>
<body>
<header><span>tosho</span><span id="device">Connected device</span></header>
<main>
  <div class="cover" id="coverBox"><div class="note">♪</div></div>
  <div class="info">
    <h1 id="title">Nothing playing</h1>
    <p class="artist" id="artist"></p>
    <p class="album" id="album"></p>
    <div class="progress-row">
      <span id="timeNow">0:00</span>
      <div class="track"><div class="fill" id="fill"></div></div>
      <span id="timeEnd">0:00</span>
    </div>
    <div class="controls">
      <button class="ctl" id="shuffle" title="Shuffle"><svg viewBox="0 0 24 24"><path d="M3.5 7h3.2c3.8 0 5.8 10 10.1 10h3.2M17 14l3 3-3 3M3.5 17h3.2c1.3 0 2.5-1.1 3.7-2.6M13.9 9.4C15.1 8.1 16.3 7 17.8 7h2.5M17 4l3 3-3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <button class="ctl" id="prev" title="Previous"><svg viewBox="0 0 24 24"><path d="M18 6.2v11.6L9 12l9-5.8ZM6 5.5v13h2v-13z"/></svg></button>
      <button class="ctl play" id="play" title="Play or pause"><svg id="playIcon" viewBox="0 0 24 24"><path d="M8 5.2v13.6L19 12 8 5.2Z"/></svg></button>
      <button class="ctl" id="next" title="Next"><svg viewBox="0 0 24 24"><path d="M6 6.2v11.6L15 12 6 6.2ZM18 5.5v13h-2v-13z"/></svg></button>
      <button class="ctl" id="repeat" title="Loop"><svg viewBox="0 0 24 24"><path d="M17 3.2 20.3 6.5 17 9.8M4.5 11.5V10a3.5 3.5 0 0 1 3.5-3.5h12M7 20.8 3.7 17.5 7 14.2M19.5 12.5V14a3.5 3.5 0 0 1-3.5 3.5H4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="badge" id="repeatBadge"></span></button>
    </div>
  </div>
</main>
<div class="upnext"><span class="label">Up next</span><div class="items" id="upnext"></div></div>
<div class="tap" id="tap"><span>Tap anywhere to start casting</span><small>The TV plays the sound. Control it here, or from tosho on your computer.</small></div>
<script>
(function () {
  var TOKEN = ${JSON.stringify(token)};
  var BASE = '/tv/' + encodeURIComponent(TOKEN);
  var state = null;
  var audio = new Audio();
  audio.preload = 'auto';
  var currentId = null;
  var started = false;
  var tap = document.getElementById('tap');

  function el(id) { return document.getElementById(id); }
  function fmt(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function post(action, value) {
    fetch(BASE + '/cmd', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: action, value: value })
    }).catch(function () {});
  }

  el('play').addEventListener('click', function () { post('toggle'); });
  el('prev').addEventListener('click', function () { post('previous'); });
  el('next').addEventListener('click', function () { post('next'); });
  el('shuffle').addEventListener('click', function () { post('toggleShuffle'); });
  el('repeat').addEventListener('click', function () { post('cycleRepeat'); });

  function startAudio() {
    started = true;
    tap.classList.remove('show');
    if (state && state.isPlaying) audio.play().catch(function () {});
  }
  tap.addEventListener('click', startAudio);

  function sync() {
    if (!state) return;
    if (!state.songId) return;
    if (currentId !== state.songId) {
      currentId = state.songId;
      audio.src = BASE + '/audio?id=' + encodeURIComponent(state.songId);
      audio.load();
      if (state.isPlaying && started) audio.play().catch(function () {});
    }
    if (state.isPlaying) {
      if (started) {
        if (audio.paused) audio.play().catch(function () { showTap(); });
      } else {
        showTap();
      }
    } else if (!audio.paused) {
      audio.pause();
    }
    if (started && state.isPlaying && audio.readyState >= 1 && isFinite(state.currentTime)) {
      if (Math.abs(audio.currentTime - state.currentTime) > 2.2) audio.currentTime = state.currentTime;
    }
  }
  function showTap() {
    if (!started) tap.classList.add('show');
  }

  function render() {
    if (!state) return;
    var root = document.documentElement;
    if (state.accent) root.style.setProperty('--accent', state.accent);
    if (state.accentInk) root.style.setProperty('--accent-ink', state.accentInk);
    if (state.surface) root.style.setProperty('--surface', state.surface);
    if (state.text) root.style.setProperty('--text', state.text);

    el('title').textContent = state.title || 'Nothing playing';
    el('artist').textContent = state.artist || '';
    el('album').textContent = state.album || '';
    el('timeEnd').textContent = fmt(state.duration);
    el('shuffle').className = 'ctl' + (state.shuffleActive ? ' is-on' : '');
    el('repeat').className = 'ctl' + (state.repeatMode !== 'off' ? ' is-on' : '');
    el('repeatBadge').textContent = state.repeatMode === 'one' ? '1' : '';
    el('playIcon').innerHTML = state.isPlaying
      ? '<rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/>'
      : '<path d="M8 5.2v13.6L19 12 8 5.2Z"/>';

    var box = el('coverBox');
        var wanted = state.coverArt ? BASE + '/cover?id=' + encodeURIComponent(state.coverArt) : '';
    if (wanted) {
      if (box.getAttribute('data-cover') !== wanted) {
        box.setAttribute('data-cover', wanted);
        box.innerHTML = '';
        var img = document.createElement('img');
        img.alt = '';
        img.src = wanted;
        img.onerror = function () { box.innerHTML = '<div class="note">♪</div>'; };
        box.appendChild(img);
      }
    } else if (box.getAttribute('data-cover') !== '') {
      box.setAttribute('data-cover', '');
      box.innerHTML = '<div class="note">♪</div>';
    }

    var upNext = el('upnext');
    var items = state.upNext || [];
    if (items.length === 0) {
      upNext.innerHTML = '<div class="item">The queue is empty</div>';
    } else {
      upNext.innerHTML = items.map(function (item) {
        var t = document.createElement('div');
        t.className = 'item';
        t.textContent = item.title;
        var s = document.createElement('small');
        s.textContent = item.artist || '';
        t.appendChild(s);
        return t.outerHTML;
      }).join('');
    }
  }

  function updateProgress() {
    if (!state) return;
    var time = state.currentTime || 0;
    var dur = state.duration || 0;
    if (currentId === state.songId && audio.readyState >= 1 && !audio.paused && isFinite(audio.currentTime)) {
      time = audio.currentTime + (audio.currentTime - (state.currentTime || 0) > 0 ? 0 : 0);
      time = audio.currentTime;
    }
    if (started && !audio.paused && state.isPlaying) time = audio.currentTime;
    el('timeNow').textContent = fmt(time);
    var pct = dur > 0 ? Math.min(100, Math.max(0, (time / dur) * 100)) : 0;
    el('fill').style.width = pct.toFixed(2) + '%';
  }
  audio.addEventListener('timeupdate', updateProgress);
  setInterval(updateProgress, 250);

  function poll() {
    fetch(BASE + '/state', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (next) { state = next; render(); sync(); updateProgress(); })
      .catch(function () {});
  }
  poll();
  setInterval(poll, 800);
})();
</script>
</body>
</html>`
}

async function handleRequest(session: CastSession, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const parts = url.pathname.split('/').filter(Boolean)
  if (parts[0] !== 'tv' || parts[1] !== session.token) {
    sendText(res, 404, 'Not found.')
    return
  }
  const action = parts[2] ?? ''
  if (action === '') {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendText(res, 405, 'Method not allowed.')
      return
    }
    sendText(res, 200, tvPage(session.token), 'text/html; charset=utf-8')
    return
  }
  if (action === 'state' && req.method === 'GET') {
    sendJson(res, 200, session.state)
    return
  }
  if (action === 'cmd' && req.method === 'POST') {
    const raw = await readBody(req)
    try {
      const parsed = JSON.parse(raw) as { action?: unknown; value?: unknown }
      if (typeof parsed.action !== 'string' || !ALLOWED_ACTIONS.has(parsed.action)) {
        sendJson(res, 400, { ok: false })
        return
      }
      const command: CastCommand = { action: parsed.action as CastCommand['action'] }
      if (typeof parsed.value === 'number' && Number.isFinite(parsed.value)) command.value = parsed.value
      for (const window of session.commandTargets()) {
        if (!window.isDestroyed()) window.webContents.send('tosho:castCommand', command)
      }
      sendJson(res, 200, { ok: true })
    } catch {
      sendJson(res, 400, { ok: false })
    }
    return
  }
  if (action === 'audio' && (req.method === 'GET' || req.method === 'HEAD')) {
    const id = url.searchParams.get('id') ?? ''
    if (!id) {
      sendText(res, 400, 'Missing track id.')
      return
    }
    if (req.method === 'HEAD') {
      sendText(res, 200, '')
      return
    }
    await forwardMedia(req, res, 'stream', id)
    return
  }
  if (action === 'cover' && req.method === 'GET') {
    const id = url.searchParams.get('id') ?? ''
    if (!id) {
      sendText(res, 400, 'Missing cover id.')
      return
    }
    await forwardMedia(req, res, 'cover', id)
    return
  }
  sendText(res, 404, 'Not found.')
}

async function ensureSession(targets: () => BrowserWindow[]): Promise<CastSession> {
  if (cast) return cast
  const token = randomBytes(12).toString('hex')
  const session: CastSession = {
    server: createServer(),
    port: 0,
    token,
    state: { ...EMPTY_STATE },
    commandTargets: targets,
    localPage: false,
    chromecast: null
  }
  const server = session.server
  session.server.on('request', (req, res) => {
    void handleRequest(session, req, res).catch(() => {
      if (!res.headersSent) sendText(res, 500, 'Casting error.')
      else res.end()
    })
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '0.0.0.0', () => resolve())
  })
  const address = server.address()
  cast = session
  cast.port = address && typeof address === 'object' ? address.port : 0
  return session
}

async function shutdownSession(session: CastSession): Promise<void> {
  if (cast !== session) return
  const current = session.chromecast
  if (current) {
    session.chromecast = null
    current.closed = true
    try {
      current.connection.close()
    } catch {
    }
  }
  const server = session.server
  cast = null
  await new Promise<void>((resolve) => {
    server.close(() => resolve())
    server.closeAllConnections()
  })
  closeCastDiscovery()
}

export async function startCast(targets: () => BrowserWindow[]): Promise<CastInfo> {
  const session = await ensureSession(targets)
  if (session.chromecast) await disconnectChromecast(session)
  session.localPage = true
  return getCastInfo()
}

export async function connectCastDevice(device: CastDevice, targets: () => BrowserWindow[]): Promise<CastInfo> {
  const session = await ensureSession(targets)
  session.localPage = false
  if (session.chromecast) await disconnectChromecast(session)
  try {
    const cc = await openChromecast(session, device)
    session.chromecast = cc
    void syncChromecast(session)
    return getCastInfo()
  } catch (error) {
    if (cast === session && !session.localPage && !session.chromecast) await shutdownSession(session)
    throw error instanceof Error ? error : new Error('Could not connect to this TV.')
  }
}

export async function getCastConnectInfo(): Promise<CastConnectInfo> {
  const devices = await getCastDevices()
  return {
    devices,
    active: cast?.chromecast?.device ?? null,
    output: { name: 'This computer', kind: 'computer' }
  }
}

export async function stopCast(): Promise<CastInfo> {
  if (!cast) return { running: false, port: 0, token: '', urls: [] }
  const session = cast
  if (session.chromecast) await disconnectChromecast(session)
  await shutdownSession(session)
  return { running: false, port: 0, token: '', urls: [] }
}
