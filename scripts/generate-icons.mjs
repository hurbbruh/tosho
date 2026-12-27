import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import pngToIco from 'png-to-ico'
import sharp from 'sharp'

const logoPath = fileURLToPath(new URL('../src/renderer/src/assets/logo.png', import.meta.url))
const buildDir = fileURLToPath(new URL('../build/', import.meta.url))
const artDir = fileURLToPath(new URL('../build/installer/', import.meta.url))

await mkdir(buildDir, { recursive: true })
await mkdir(artDir, { recursive: true })
const logo = await readFile(logoPath)
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const VERSION = pkg.version

await writeFile(
  new URL('icon.svg', new URL('../build/', import.meta.url)),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><image width="1024" height="1024" href="data:image/png;base64,${logo.toString('base64')}"/></svg>\n`
)
await writeFile(
  new URL('icon.png', new URL('../build/', import.meta.url)),
  await sharp(logo).resize(1024, 1024).png().toBuffer()
)

const icoSizes = [256, 128, 64, 48, 32, 16]
const icoBuffers = await Promise.all(
  icoSizes.map((size) => sharp(logo).resize(size, size).png().toBuffer())
)
await writeFile(new URL('icon.ico', new URL('../build/', import.meta.url)), await pngToIco(icoBuffers))

async function roundedLogo(size, radius) {
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="#fff"/></svg>`
  )
  return sharp(logo)
    .resize(size, size)
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer()
}

const SERIF = "Georgia, 'Times New Roman', serif"
const UI = "'Segoe UI', Arial, sans-serif"

const PLUM = '#0f0b16'
const CREAM = '#f5eefb'
const AMBER = '#ffb454'
const MUTED = '#b3a5c6'
const DIM = '#8b7d9d'
const INK = '#2a1608'

function encodeBmp24(width, height, pixels) {
  const rowSize = Math.ceil((width * 3) / 4) * 4
  const imageSize = rowSize * height
  const buffer = Buffer.alloc(54 + imageSize)
  buffer.write('BM', 0)
  buffer.writeUInt32LE(54 + imageSize, 2)
  buffer.writeUInt32LE(54, 10)
  buffer.writeUInt32LE(40, 14)
  buffer.writeInt32LE(width, 18)
  buffer.writeInt32LE(height, 22)
  buffer.writeUInt16LE(1, 26)
  buffer.writeUInt16LE(24, 28)
  buffer.writeUInt32LE(0, 30)
  buffer.writeUInt32LE(imageSize, 34)
  buffer.writeInt32LE(2835, 38)
  buffer.writeInt32LE(2835, 42)
  for (let y = 0; y < height; y += 1) {
    const destRow = 54 + (height - 1 - y) * rowSize
    const srcRow = y * width * 3
    for (let x = 0; x < width; x += 1) {
      buffer[destRow + x * 3] = pixels[srcRow + x * 3 + 2]
      buffer[destRow + x * 3 + 1] = pixels[srcRow + x * 3 + 1]
      buffer[destRow + x * 3 + 2] = pixels[srcRow + x * 3]
    }
  }
  return buffer
}

async function renderBmp(name, svgText, width, height, flattenBg = PLUM, mark = null) {
  let image = await sharp(Buffer.from(svgText), { density: 72 })
    .resize(width, height, { fit: 'fill' })
    .png()
    .toBuffer()
  if (mark) {
    const pic = await roundedLogo(mark.size, Math.round(mark.size * 0.22))
    image = await sharp(image)
      .composite([{ input: pic, left: mark.left, top: mark.top }])
      .png()
      .toBuffer()
  }
  const { data } = await sharp(image)
    .flatten({ background: flattenBg })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  await writeFile(join(artDir, name), encodeBmp24(width, height, data))
}


function backdrop(body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="#2e1b4b"/>
      <stop offset="0.45" stop-color="#1b1129"/>
      <stop offset="1" stop-color="#110c1a"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.9" cy="0.02" r="0.62">
      <stop offset="0" stop-color="#ffb454" stop-opacity="0.30"/>
      <stop offset="1" stop-color="#ffb454" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="violet" cx="0.05" cy="0.05" r="0.55">
      <stop offset="0" stop-color="#6b41ad" stop-opacity="0.28"/>
      <stop offset="1" stop-color="#6b41ad" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="640" height="420" fill="url(#bg)"/>
  <rect width="640" height="420" fill="url(#violet)"/>
  <rect width="640" height="420" fill="url(#glow)"/>
  <g fill="#ffe7b6">
    <path d="M508 44c1.4 5.6 2.8 7 8.4 8.4-5.6 1.4-7 2.8-8.4 8.4-1.4-5.6-2.8-7-8.4-8.4 5.6-1.4 7-2.8 8.4-8.4Z" opacity="0.85"/>
    <path d="M572 84c1 4 2 5 6 6-4 1-5 2-6 6-1-4-2-5-6-6 4-1 5-2 6-6Z" opacity="0.6"/>
    <circle cx="590" cy="40" r="2.2" opacity="0.55"/>
    <circle cx="466" cy="96" r="1.6" opacity="0.45"/>
    <circle cx="612" cy="150" r="1.8" opacity="0.4"/>
    <circle cx="38" cy="96" r="1.6" opacity="0.3"/>
  </g>
  <text x="97" y="66" font-family="${SERIF}" font-size="34" fill="${CREAM}" letter-spacing="0.4">tosho</text>
  <text x="600" y="60" text-anchor="end" font-family="${UI}" font-size="11" fill="${DIM}" letter-spacing="0.6">v${VERSION}</text>
  ${body}
</svg>`
}

const heading = (text, y, size = 30) =>
  `<text x="40" y="${y}" font-family="${SERIF}" font-size="${size}" fill="${CREAM}">${text}</text>`
const sub = (text, y, fill = MUTED) =>
  `<text x="40" y="${y}" font-family="${UI}" font-size="12.5" fill="${fill}">${text}</text>`

const panel = (x, y, w, h) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#191024" stroke="#35254f" stroke-width="1"/>`

const checkBadge = `<g transform="translate(560 120)">
  <circle r="24" fill="${AMBER}" opacity="0.16"/>
  <circle r="16" fill="${AMBER}"/>
  <path d="M-7 0.5l5 5 9-10" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
</g>`

const progressTrack = `<rect x="40" y="246" width="560" height="8" rx="4" fill="#241834"/>`
const keepOpen = `<text x="320" y="384" text-anchor="middle" font-family="${UI}" font-size="11" fill="${DIM}">Please keep this window open.</text>`


const screens = {
  'bg-setup.bmp': backdrop(`
    ${heading('Welcome to tosho.', 150, 31)}
    ${sub('This installs tosho for you only. Your music stays on your own Navidrome server.', 180)}
    <text x="40" y="222" font-family="${UI}" font-size="10" fill="${AMBER}" letter-spacing="1.7">INSTALL LOCATION</text>
    <rect x="40" y="232" width="468" height="36" rx="10" fill="#1a1128" stroke="#3b2a58" stroke-width="1"/>
  `),
  'bg-warning.bmp': backdrop(`
    ${heading('Flashing lights and the visualizer.', 142, 26)}
    ${sub('Please read this before you use the visualizer.', 170)}
    <rect x="40" y="190" width="560" height="144" rx="10" fill="#1a1128" stroke="#3b2a58" stroke-width="1"/>
  `),
  'bg-installing.bmp': backdrop(`
    ${heading('Installing tosho...', 158)}
    ${sub('Copying files to your computer. This only takes a moment.', 190)}
    ${progressTrack}
    ${keepOpen}
  `),
  'bg-error.bmp': backdrop(`
    ${heading('Something went wrong.', 152)}
    ${sub('tosho did not finish. Close this window and try again.', 184)}
    ${panel(40, 214, 400, 36)}
  `),
  'bg-done.bmp': backdrop(`
    ${heading('All set. Enjoy the music.', 152)}
    ${sub('tosho is installed. Open it from the Start menu or your desktop.', 184)}
    ${checkBadge}
  `),
  'bg-uninstall.bmp': backdrop(`
    ${heading('Remove tosho?', 148)}
    ${sub('This removes the app from your computer.', 180)}
    ${sub('Your music stays on your Navidrome server. Your settings and downloads stay on this PC.', 200)}
  `),
  'bg-removing.bmp': backdrop(`
    ${heading('Removing tosho...', 158)}
    ${sub('Cleaning up files, shortcuts and Start menu entries.', 190)}
    ${progressTrack}
    ${keepOpen}
  `),
  'bg-removed.bmp': backdrop(`
    ${heading('tosho has been removed.', 152)}
    ${sub('Thanks for listening. Your music is still on your Navidrome server.', 184)}
    <g transform="translate(560 120)">
      <circle r="24" fill="${AMBER}" opacity="0.14"/>
      <circle r="16" fill="none" stroke="${AMBER}" stroke-width="1.6"/>
      <path d="M-5 0.5l3.5 3.5 6.5-7" fill="none" stroke="${AMBER}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
  `)
}

for (const [name, body] of Object.entries(screens)) {
  await renderBmp(name, body, 640, 420, PLUM, { left: 40, top: 30, size: 44 })
}


const BTN_BG = '#120d1c'

function primarySvg(w, h, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="p" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffc873"/>
      <stop offset="1" stop-color="#ffb454"/>
    </linearGradient>
  </defs>
  <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="10.5" fill="url(#p)"/>
  <text x="${w / 2}" y="${h / 2 + 4.8}" text-anchor="middle" font-family="${UI}" font-size="13.5" font-weight="600" fill="${INK}">${label}</text>
</svg>`
}

function ghostSvg(w, h, label, fill = '#1c1229') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="10.5" fill="${fill}" stroke="#46325f" stroke-width="1"/>
  <text x="${w / 2}" y="${h / 2 + 4.5}" text-anchor="middle" font-family="${UI}" font-size="13" fill="${CREAM}">${label}</text>
</svg>`
}

function linkSvg(w, h, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <path d="M8 1.5 L14.5 13 H1.5 Z" fill="none" stroke="${AMBER}" stroke-width="1.4" stroke-linejoin="round"/>
  <rect x="7.3" y="5.4" width="1.4" height="4" rx="0.7" fill="${AMBER}"/>
  <circle cx="8" cy="11" r="0.9" fill="${AMBER}"/>
  <text x="20" y="${h / 2 + 4}" font-family="${UI}" font-size="11.5" fill="${AMBER}" text-decoration="underline">${label}</text>
</svg>`
}

const buttons = [
  ['btn-install.bmp', primarySvg(150, 40, 'Install tosho'), 150, 40, BTN_BG],
  ['btn-finish.bmp', primarySvg(130, 40, 'Finish'), 130, 40, BTN_BG],
  ['btn-close.bmp', primarySvg(150, 40, 'Close'), 150, 40, BTN_BG],
  ['btn-remove.bmp', primarySvg(166, 40, 'Remove tosho'), 166, 40, BTN_BG],
  ['btn-cancel.bmp', ghostSvg(104, 40, 'Cancel'), 104, 40, BTN_BG],
  ['btn-back.bmp', ghostSvg(104, 40, 'Back'), 104, 40, BTN_BG],
  ['btn-folder.bmp', ghostSvg(122, 40, 'Open folder'), 122, 40, BTN_BG],
  ['btn-browse.bmp', ghostSvg(84, 36, 'Browse', '#1a1128'), 84, 36, '#170f23'],
  ['btn-warning.bmp', linkSvg(180, 20, 'Photosensitivity warning'), 180, 20, BTN_BG]
]

for (const [name, art, w, h, bg] of buttons) {
  await renderBmp(name, art, w, h, bg)
}


const TOGGLE_BG = '#170f23'

function toggleSvg(on, w, label) {
  const h = 38
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="10.5" fill="#191024" stroke="#35254f" stroke-width="1"/>
  <rect x="12.75" y="10.75" width="16.5" height="16.5" rx="5" fill="${on ? AMBER : '#191024'}" stroke="${on ? AMBER : '#55406f'}" stroke-width="1.5"/>
  ${on ? `<path d="M16.6 19.3l3 3 5.6-6.2" fill="none" stroke="${INK}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
  <text x="42" y="24" font-family="${UI}" font-size="12.5" fill="${CREAM}">${label}</text>
</svg>`
}
const toggles = [
  ['tgl-desktop', 256, 'Create a desktop shortcut'],
  ['tgl-run', 220, 'Open tosho now'],
  ['tgl-delete', 320, 'Also delete my settings and downloads']
]
for (const [name, w, label] of toggles) {
  await renderBmp(`${name}-on.bmp`, toggleSvg(true, w, label), w, 38, TOGGLE_BG)
  await renderBmp(`${name}-off.bmp`, toggleSvg(false, w, label), w, 38, TOGGLE_BG)
}


const FRAMES = 18
for (let i = 0; i < FRAMES; i += 1) {
  const t = i / (FRAMES - 1)
  const segW = 170
  const x = -segW + t * (560 + segW)
  const art = `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="8" viewBox="0 0 560 8">
  <defs>
    <clipPath id="clip"><rect width="560" height="8" rx="4"/></clipPath>
    <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffb454" stop-opacity="0"/>
      <stop offset="0.5" stop-color="#ffcf85"/>
      <stop offset="1" stop-color="#ffb454" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <g clip-path="url(#clip)">
    <rect width="560" height="8" fill="#241834"/>
    <rect x="${x.toFixed(1)}" y="0" width="${segW}" height="8" fill="url(#bar)"/>
  </g>
</svg>`
  await renderBmp(`prog-${String(i).padStart(2, '0')}.bmp`, art, 560, 8, '#241834')
}

await writeFile(join(buildDir, 'empty-uninstaller.bin'), Buffer.from('MZ'))


const iosAssets = fileURLToPath(new URL('../ios/App/App/Assets.xcassets/', import.meta.url))
try {
  await access(iosAssets)
  await writeFile(
    join(iosAssets, 'AppIcon.appiconset', 'AppIcon-512@2x.png'),
    await sharp(logo).resize(1024, 1024).flatten({ background: '#0f0b16' }).png().toBuffer()
  )
  const logoPng = await roundedLogo(420, 92)
  const splash = await sharp({
    create: { width: 2732, height: 2732, channels: 3, background: '#0f0b16' }
  })
    .composite([{ input: logoPng, gravity: 'center' }])
    .png()
    .toBuffer()
  for (const name of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
    await writeFile(join(iosAssets, 'Splash.imageset', name), splash)
  }
} catch {
}

console.log(
  'Generated build/icon.svg, build/icon.png, build/icon.ico and the installer art in build/installer/'
)
