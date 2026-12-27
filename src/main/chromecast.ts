import { createSocket } from 'node:dgram'
import type { Socket } from 'node:dgram'
import { networkInterfaces } from 'node:os'
import { connect as tlsConnect } from 'node:tls'
import type { TLSSocket } from 'node:tls'
import type { CastDevice } from '../shared/types'

export const CAST_NAMESPACE = {
  connection: 'urn:x-cast:com.google.cast.tp.connection',
  heartbeat: 'urn:x-cast:com.google.cast.tp.heartbeat',
  receiver: 'urn:x-cast:com.google.cast.receiver',
  media: 'urn:x-cast:com.google.cast.media'
}

export const CAST_SENDER = 'sender-0'
export const CAST_RECEIVER = 'receiver-0'
export const CAST_DEFAULT_MEDIA_RECEIVER = 'CC1AD845'

const SERVICE = '_googlecast._tcp.local'
const MDNS_ADDRESS = '224.0.0.251'
const MDNS_PORT = 5353
const FORGET_AFTER_MS = 120000
const IDLE_AFTER_MS = 25000

interface DnsRecord {
  name: string
  type: number
  ttl: number
  data: unknown
}

interface PartialDevice {
  name: string
  target: string | null
  host: string | null
  port: number
  txt: Record<string, string>
  lastSeen: number
}

const known = new Map<string, PartialDevice>()
const addresses = new Map<string, string>()
let socket: Socket | null = null
let queryTimer: NodeJS.Timeout | null = null
let idleTimer: NodeJS.Timeout | null = null
let boundPort = 0

function dnsName(name: string): string {
  return name.replace(/\.$/, '').toLowerCase()
}

function encodeName(name: string): Buffer {
  const parts = name.replace(/\.$/, '').split('.').filter(Boolean)
  const chunks: Buffer[] = []
  for (const part of parts) {
    const value = Buffer.from(part, 'utf8')
    chunks.push(Buffer.from([value.length]), value)
  }
  chunks.push(Buffer.from([0]))
  return Buffer.concat(chunks)
}

function buildQuery(unicast: boolean): Buffer {
  const header = Buffer.alloc(12)
  header.writeUInt16BE(1, 4)
  const tail = Buffer.alloc(4)
  tail.writeUInt16BE(12, 0)
  tail.writeUInt16BE(unicast ? 0x8001 : 1, 2)
  return Buffer.concat([header, encodeName(SERVICE), tail])
}

function readName(buffer: Buffer, start: number): { name: string; next: number } {
  let offset = start
  let next = -1
  let jumps = 0
  const labels: string[] = []
  for (;;) {
    if (offset >= buffer.length) throw new Error('Truncated name')
    const length = buffer[offset]
    if (length === 0) {
      offset += 1
      break
    }
    if ((length & 0xc0) === 0xc0) {
      if (offset + 1 >= buffer.length) throw new Error('Truncated pointer')
      if (next < 0) next = offset + 2
      offset = ((length & 0x3f) << 8) | buffer[offset + 1]
      jumps += 1
      if (jumps > 20) throw new Error('Name loop')
      continue
    }
    offset += 1
    if (offset + length > buffer.length) throw new Error('Truncated label')
    labels.push(buffer.subarray(offset, offset + length).toString('utf8'))
    offset += length
  }
  return { name: labels.join('.'), next: next < 0 ? offset : next }
}

function parseMessage(buffer: Buffer): DnsRecord[] {
  if (buffer.length < 12) return []
  const questions = buffer.readUInt16BE(4)
  const answers = buffer.readUInt16BE(6)
  const authority = buffer.readUInt16BE(8)
  const additional = buffer.readUInt16BE(10)
  let offset = 12
  for (let index = 0; index < questions; index += 1) {
    const parsed = readName(buffer, offset)
    offset = parsed.next + 4
  }
  const records: DnsRecord[] = []
  const total = answers + authority + additional
  for (let index = 0; index < total; index += 1) {
    if (offset >= buffer.length) break
    const parsed = readName(buffer, offset)
    offset = parsed.next
    if (offset + 10 > buffer.length) break
    const type = buffer.readUInt16BE(offset)
    const ttl = buffer.readUInt32BE(offset + 4)
    const length = buffer.readUInt16BE(offset + 8)
    offset += 10
    if (offset + length > buffer.length) break
    const rdata = buffer.subarray(offset, offset + length)
    let data: unknown = null
    if (type === 1 && length === 4) {
      data = Array.from(rdata).join('.')
    } else if (type === 12) {
      data = readName(buffer, offset).name
    } else if (type === 16) {
      const entries: string[] = []
      let position = 0
      while (position < rdata.length) {
        const size = rdata[position]
        position += 1
        entries.push(rdata.subarray(position, position + size).toString('utf8'))
        position += size
      }
      data = entries
    } else if (type === 33 && length >= 6) {
      data = { port: rdata.readUInt16BE(4), target: readName(buffer, offset + 6).name }
    }
    records.push({ name: parsed.name, type, ttl, data })
    offset += length
  }
  return records
}

function txtMap(value: unknown): Record<string, string> {
  const map: Record<string, string> = {}
  const entries = Array.isArray(value) ? value : []
  for (const entry of entries) {
    const text = String(entry ?? '')
    const at = text.indexOf('=')
    if (at > 0) map[text.slice(0, at).toLowerCase()] = text.slice(at + 1)
  }
  return map
}

function absorb(records: DnsRecord[]): void {
  for (const record of records) {
    if (record.type === 1 && typeof record.data === 'string' && record.name) {
      if (record.ttl === 0) addresses.delete(dnsName(record.name))
      else addresses.set(dnsName(record.name), record.data)
    }
  }
  for (const record of records) {
    const name = dnsName(record.name)
    let instance: string | null = null
    if (record.type === 12 && name === dnsName(SERVICE) && typeof record.data === 'string') {
      instance = record.data
    } else if ((record.type === 33 || record.type === 16) && name.endsWith(`.${dnsName(SERVICE)}`)) {
      instance = record.name
    }
    if (!instance) continue
    const id = dnsName(instance)
    if (record.ttl === 0) {
      known.delete(id)
      continue
    }
    const entry: PartialDevice = known.get(id) ?? {
      name: instance.replace(/\.$/, ''),
      target: null,
      host: null,
      port: 8009,
      txt: {},
      lastSeen: Date.now()
    }
    if (record.type === 33 && record.data && typeof record.data === 'object') {
      const srv = record.data as { port?: number; target?: string }
      entry.target = srv.target ? dnsName(srv.target) : null
      entry.port = srv.port || 8009
    } else if (record.type === 16) {
      entry.txt = txtMap(record.data)
    }
    entry.lastSeen = Date.now()
    known.set(id, entry)
    if (entry.target) {
      const host = addresses.get(entry.target)
      if (host) entry.host = host
    }
  }
}

function interfaceAddresses(): string[] {
  const list: string[] = []
  for (const group of Object.values(networkInterfaces())) {
    for (const item of group ?? []) {
      if (item.family === 'IPv4' && !item.internal) list.push(item.address)
    }
  }
  return list
}

function openSocket(port: number): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const created = createSocket({ type: 'udp4', reuseAddr: true })
    const onError = (error: Error): void => {
      created.close()
      reject(error)
    }
    created.once('error', onError)
    created.bind(port, () => {
      created.removeListener('error', onError)
      resolve(created)
    })
  })
}

function query(): void {
  if (!socket) return
  const packet = buildQuery(boundPort !== MDNS_PORT)
  const list = interfaceAddresses()
  if (list.length === 0) {
    try {
      socket.send(packet, MDNS_PORT, MDNS_ADDRESS)
    } catch {
    }
    return
  }
  for (const address of list) {
    try {
      socket.setMulticastInterface(address)
      socket.send(packet, MDNS_PORT, MDNS_ADDRESS)
    } catch {
    }
  }
}

function scheduleIdle(): void {
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = setTimeout(() => {
    closeCastDiscovery()
  }, IDLE_AFTER_MS)
  idleTimer.unref?.()
}

function prune(): void {
  const now = Date.now()
  for (const [key, entry] of known) {
    if (now - entry.lastSeen > FORGET_AFTER_MS) known.delete(key)
  }
}

async function ensureDiscovery(): Promise<void> {
  if (socket) {
    scheduleIdle()
    return
  }
  let created: Socket | null = null
  for (const port of [MDNS_PORT, 0]) {
    try {
      created = await openSocket(port)
      boundPort = port
      break
    } catch {
      created = null
    }
  }
  if (!created) return
  socket = created
  for (const address of interfaceAddresses()) {
    try {
      created.addMembership(MDNS_ADDRESS, address)
    } catch {
    }
  }
  created.on('message', (message) => {
    try {
      absorb(parseMessage(message))
    } catch {
    }
  })
  created.on('error', () => {
    closeCastDiscovery()
  })
  created.on('close', () => {
    if (socket === created) socket = null
  })
  query()
  queryTimer = setInterval(query, 2500)
  queryTimer.unref?.()
  scheduleIdle()
}

export function closeCastDiscovery(): void {
  if (idleTimer) {
    clearTimeout(idleTimer)
    idleTimer = null
  }
  if (queryTimer) {
    clearInterval(queryTimer)
    queryTimer = null
  }
  const active = socket
  socket = null
  if (active) {
    try {
      active.close()
    } catch {
    }
  }
}

export async function getCastDevices(): Promise<CastDevice[]> {
  await ensureDiscovery()
  scheduleIdle()
  prune()
  const list: CastDevice[] = []
  for (const [key, entry] of known) {
    if (!entry.host || !entry.port) continue
    const txt = entry.txt
    const caps = Number(txt.ca) || 0
    if (txt.ca != null && (caps & 4) === 0 && (caps & 32) === 0) continue
    const model = txt.md || ''
    const kind: CastDevice['kind'] =
      (caps & 32) !== 0 || /group/i.test(model) || entry.port !== 8009
        ? 'group'
        : (caps & 1) !== 0
          ? 'tv'
          : 'speaker'
    list.push({
      id: txt.id || key,
      name: txt.fn || entry.name,
      model,
      host: entry.host,
      port: entry.port,
      kind
    })
  }
  const order = { tv: 0, speaker: 1, group: 2 }
  return list.sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name))
}

function varint(value: number): Buffer {
  const bytes: number[] = []
  let current = value >>> 0
  while (current > 0x7f) {
    bytes.push((current & 0x7f) | 0x80)
    current >>>= 7
  }
  bytes.push(current)
  return Buffer.from(bytes)
}

function field(number: number, wireType: number): Buffer {
  return varint((number << 3) | wireType)
}

function stringField(number: number, text: string): Buffer {
  const data = Buffer.from(String(text), 'utf8')
  return Buffer.concat([field(number, 2), varint(data.length), data])
}

function encodeCastMessage(source: string, destination: string, namespace: string, payload: string): Buffer {
  return Buffer.concat([
    field(1, 0),
    varint(0),
    stringField(2, source),
    stringField(3, destination),
    stringField(4, namespace),
    field(5, 0),
    varint(0),
    stringField(6, payload)
  ])
}

function readVarint(buffer: Buffer, start: number): { value: number; offset: number } {
  let result = 0
  let shift = 0
  let offset = start
  for (;;) {
    if (offset >= buffer.length) throw new Error('Truncated varint')
    const byte = buffer[offset]
    offset += 1
    result += (byte & 0x7f) * 2 ** shift
    if ((byte & 0x80) === 0) return { value: result, offset }
    shift += 7
    if (shift > 35) throw new Error('Varint too long')
  }
}

function decodeCastMessage(buffer: Buffer): { source: string; destination: string; namespace: string; payload: string } {
  const message = { source: '', destination: '', namespace: '', payload: '' }
  let offset = 0
  while (offset < buffer.length) {
    const key = readVarint(buffer, offset)
    offset = key.offset
    const number = key.value >>> 3
    const wireType = key.value & 7
    if (wireType === 0) {
      const value = readVarint(buffer, offset)
      offset = value.offset
    } else if (wireType === 2) {
      const length = readVarint(buffer, offset)
      offset = length.offset
      const end = offset + length.value
      if (end > buffer.length) throw new Error('Truncated field')
      const text = buffer.subarray(offset, end).toString('utf8')
      offset = end
      if (number === 2) message.source = text
      else if (number === 3) message.destination = text
      else if (number === 4) message.namespace = text
      else if (number === 6) message.payload = text
    } else if (wireType === 1) {
      offset += 8
    } else if (wireType === 5) {
      offset += 4
    } else {
      throw new Error('Unknown wire type')
    }
  }
  return message
}

export interface CastConnectionHandlers {
  onMessage: (namespace: string, data: Record<string, unknown>) => void
  onClose: (reason: string) => void
}

export class CastConnection {
  private socket: TLSSocket | null = null
  private pendingBuffer: Buffer<ArrayBufferLike> = Buffer.alloc(0)
  private nextRequestId = 1
  private pending = new Map<
    number,
    { resolve: (data: Record<string, unknown>) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }
  >()
  private connected = new Set<string>()
  private heartbeat: NodeJS.Timeout | null = null
  private closed = false
  private lastHeard = 0
  private handlers: CastConnectionHandlers
  private host: string
  private port: number
  private timeoutMs: number
  localAddress: string | null = null

  constructor(host: string, port: number, handlers: CastConnectionHandlers, timeoutMs = 10000) {
    this.host = host
    this.port = port || 8009
    this.handlers = handlers
    this.timeoutMs = timeoutMs
  }

  open(): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false
      const socket = tlsConnect({
        host: this.host,
        port: this.port,
        rejectUnauthorized: false,
        servername: undefined
      })
      this.socket = socket
      const fail = (error: Error): void => {
        if (!settled) {
          settled = true
          reject(error)
        }
        this.shutdown(error.message || 'Connection error')
      }
      socket.setTimeout(this.timeoutMs, () => {
        fail(new Error(`${this.host} did not answer.`))
      })
      const ready = (): void => {
        if (settled) return
        settled = true
        socket.setTimeout(0)
        const raw = socket.localAddress
        if (raw) {
          const ip = raw.replace(/^::ffff:/i, '')
          if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) this.localAddress = ip
        }
        this.lastHeard = Date.now()
        this.connectTo(CAST_RECEIVER)
        this.heartbeat = setInterval(() => this.tick(), 5000)
        this.heartbeat.unref?.()
        resolve()
      }
      socket.once('secureConnect', ready)
      socket.on('data', (chunk) => {
        try {
          this.receiveChunk(chunk)
        } catch (error) {
          fail(error instanceof Error ? error : new Error('Bad message'))
        }
      })
      socket.on('error', fail)
      socket.on('close', () => this.shutdown('closed'))
    })
  }

  private tick(): void {
    if (this.closed) return
    if (Date.now() - this.lastHeard > 15000) {
      this.shutdown('The device stopped answering.')
      return
    }
    this.send(CAST_NAMESPACE.heartbeat, { type: 'PING' })
  }

  connectTo(destination: string): void {
    if (this.connected.has(destination)) return
    this.connected.add(destination)
    this.send(CAST_NAMESPACE.connection, { type: 'CONNECT', userAgent: 'Tosho', origin: {} }, destination)
  }

  send(namespace: string, data: Record<string, unknown>, destination = CAST_RECEIVER): boolean {
    if (this.closed || !this.socket) return false
    const body = encodeCastMessage(CAST_SENDER, destination, namespace, JSON.stringify(data))
    const head = Buffer.alloc(4)
    head.writeUInt32BE(body.length, 0)
    try {
      this.socket.write(Buffer.concat([head, body]))
      return true
    } catch {
      return false
    }
  }

  request(
    namespace: string,
    data: Record<string, unknown>,
    destination = CAST_RECEIVER,
    timeoutMs = this.timeoutMs
  ): Promise<Record<string, unknown>> {
    const requestId = this.nextRequestId
    this.nextRequestId += 1
    return new Promise((resolve, reject) => {
      if (this.closed) {
        reject(new Error('Not connected'))
        return
      }
      const timer = setTimeout(() => {
        this.pending.delete(requestId)
        reject(new Error(`No answer to ${String(data.type)}`))
      }, timeoutMs)
      timer.unref?.()
      this.pending.set(requestId, { resolve, reject, timer })
      this.send(namespace, { ...data, requestId }, destination)
    })
  }

  private receiveChunk(chunk: Buffer): void {
    this.pendingBuffer = this.pendingBuffer.length > 0 ? Buffer.concat([this.pendingBuffer, chunk]) : chunk
    while (this.pendingBuffer.length >= 4) {
      const length = this.pendingBuffer.readUInt32BE(0)
      if (length > 1024 * 1024) throw new Error('Message too large')
      if (this.pendingBuffer.length < 4 + length) return
      const body = this.pendingBuffer.subarray(4, 4 + length)
      this.pendingBuffer = this.pendingBuffer.subarray(4 + length)
      this.receive(decodeCastMessage(body))
    }
  }

  private receive(message: { source: string; destination: string; namespace: string; payload: string }): void {
    this.lastHeard = Date.now()
    if (!message.payload) return
    let data: unknown = null
    try {
      data = JSON.parse(message.payload)
    } catch {
      data = null
    }
    const object = data && typeof data === 'object' ? (data as Record<string, unknown>) : null
    if (message.namespace === CAST_NAMESPACE.heartbeat) {
      if (object?.type === 'PING') this.send(CAST_NAMESPACE.heartbeat, { type: 'PONG' }, message.source)
      return
    }
    if (object && typeof object.requestId === 'number') {
      const waiting = this.pending.get(object.requestId)
      if (waiting) {
        this.pending.delete(object.requestId)
        clearTimeout(waiting.timer)
        waiting.resolve(object)
      }
    }
    if (message.namespace === CAST_NAMESPACE.connection && object?.type === 'CLOSE') {
      this.connected.delete(message.source)
      if (message.source === CAST_RECEIVER) {
        this.shutdown('The device closed the connection.')
        return
      }
    }
    if (object) this.handlers.onMessage(message.namespace, object)
  }

  shutdown(reason: string): void {
    if (this.closed) return
    this.closed = true
    if (this.heartbeat) {
      clearInterval(this.heartbeat)
      this.heartbeat = null
    }
    for (const item of this.pending.values()) {
      clearTimeout(item.timer)
      item.reject(new Error(`Connection lost: ${reason}`))
    }
    this.pending.clear()
    try {
      this.socket?.destroy()
    } catch {
    }
    this.handlers.onClose(reason)
  }

  close(): void {
    if (this.closed) return
    for (const destination of [...this.connected].reverse()) {
      this.send(CAST_NAMESPACE.connection, { type: 'CLOSE' }, destination)
    }
    this.shutdown('Closed')
  }
}
