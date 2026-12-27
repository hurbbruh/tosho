const DB_NAME = 'tosho-offline'
const DB_VERSION = 2
const META = 'meta'
const AUDIO = 'audio'
const ASSETS = 'assets'
const LEGACY = 'songs'

export interface StoredSongMeta {
  songId: string
  title: string
  artist: string
  installedAt: number
  coverArt?: string | null
  lyricsKey?: string
  artistKey?: string
}

export interface StoredAsset {
  key: string
  blob?: Blob
  text?: string
  mime?: string
}

export const offlineUrls = new Map<string, string>()
export const offlineAssetUrls = new Map<string, string>()
export const offlineAssetTexts = new Map<string, string>()

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Offline storage is not available on this device.'))
      return
    }
    let request: IDBOpenDBRequest
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION)
    } catch {
      reject(new Error('Could not open offline storage.'))
      return
    }
    request.onupgradeneeded = () => {
      const db = request.result
      const tx = request.transaction
      if (!db.objectStoreNames.contains(LEGACY)) db.createObjectStore(LEGACY, { keyPath: 'songId' })
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'songId' })
      if (!db.objectStoreNames.contains(AUDIO)) db.createObjectStore(AUDIO, { keyPath: 'songId' })
      if (!db.objectStoreNames.contains(ASSETS)) db.createObjectStore(ASSETS, { keyPath: 'key' })
      if (tx && db.objectStoreNames.contains(LEGACY)) {
        const legacy = tx.objectStore(LEGACY)
        const cursorRequest = legacy.openCursor()
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result
          if (!cursor) return
          const record = cursor.value as { songId?: string; title?: string; artist?: string; installedAt?: number; blob?: Blob; mime?: string }
          if (record && typeof record.songId === 'string' && record.blob) {
            tx.objectStore(META).put({
              songId: record.songId,
              title: record.title ?? '',
              artist: record.artist ?? '',
              installedAt: record.installedAt ?? Date.now()
            })
            tx.objectStore(AUDIO).put({
              songId: record.songId,
              blob: record.blob,
              mime: record.mime || record.blob.type || 'audio/mpeg'
            })
          }
          cursor.delete()
          cursor.continue()
        }
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new Error('Could not open offline storage.'))
  })
}

function runTransaction<T>(
  storeNames: string | string[],
  mode: IDBTransactionMode,
  work: (stores: IDBObjectStore[]) => IDBRequest<T> | void
): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        let result: T | undefined
        let tx: IDBTransaction
        try {
          tx = db.transaction(storeNames, mode)
          const names = Array.isArray(storeNames) ? storeNames : [storeNames]
          const request = work(names.map((name) => tx.objectStore(name)))
          if (request) request.onsuccess = () => (result = request.result as T)
        } catch {
          db.close()
          reject(new Error('Offline storage failed.'))
          return
        }
        tx.oncomplete = () => {
          db.close()
          resolve(result)
        }
        tx.onerror = () => {
          db.close()
          reject(new Error('Offline storage is full or failed.'))
        }
        tx.onabort = () => {
          db.close()
          reject(new Error('Offline storage is full or failed.'))
        }
      })
  )
}

export async function putOfflineSongMeta(meta: StoredSongMeta): Promise<void> {
  await runTransaction(META, 'readwrite', (stores) => stores[0].put(meta))
}

export async function putOfflineAudio(songId: string, blob: Blob, mime: string): Promise<void> {
  await runTransaction(AUDIO, 'readwrite', (stores) => stores[0].put({ songId, blob, mime }))
}

export async function putOfflineAsset(asset: StoredAsset): Promise<void> {
  await runTransaction(ASSETS, 'readwrite', (stores) => stores[0].put(asset))
  const oldUrl = offlineAssetUrls.get(asset.key)
  if (asset.blob) {
    if (oldUrl) URL.revokeObjectURL(oldUrl)
    offlineAssetUrls.set(asset.key, URL.createObjectURL(asset.blob))
  } else if (oldUrl) {
    URL.revokeObjectURL(oldUrl)
    offlineAssetUrls.delete(asset.key)
  }
  if (typeof asset.text === 'string') offlineAssetTexts.set(asset.key, asset.text)
  else offlineAssetTexts.delete(asset.key)
}

export async function removeOfflineAssets(keys: string[]): Promise<void> {
  if (keys.length === 0) return
  await runTransaction(ASSETS, 'readwrite', (stores) => {
    for (const key of keys) stores[0].delete(key)
  })
  for (const key of keys) {
    const url = offlineAssetUrls.get(key)
    if (url) {
      URL.revokeObjectURL(url)
      offlineAssetUrls.delete(key)
    }
    offlineAssetTexts.delete(key)
  }
}

export async function removeOfflineSongs(songIds: string[]): Promise<void> {
  await runTransaction([META, AUDIO], 'readwrite', (stores) => {
    for (const id of songIds) {
      stores[0].delete(id)
      stores[1].delete(id)
    }
  })
}

export async function listOfflineSongs(): Promise<StoredSongMeta[]> {
  const items = await runTransaction<StoredSongMeta[]>(META, 'readonly', (stores) => stores[0].getAll())
  return Array.isArray(items) ? items : []
}

export async function clearOfflineSongs(): Promise<void> {
  for (const [id, url] of offlineUrls) {
    URL.revokeObjectURL(url)
    offlineUrls.delete(id)
  }
  for (const [key, url] of offlineAssetUrls) {
    URL.revokeObjectURL(url)
    offlineAssetUrls.delete(key)
  }
  offlineAssetTexts.clear()
  await runTransaction([LEGACY, META, AUDIO, ASSETS], 'readwrite', (stores) => {
    for (const store of stores) store.clear()
  }).catch(() => undefined)
}

export async function hydrateOfflineUrls(): Promise<StoredSongMeta[] | null> {
  try {
    const metaList = await listOfflineSongs()
    const assetList = await runTransaction<StoredAsset[]>(ASSETS, 'readonly', (stores) => stores[0].getAll()).then(
      (list) => (Array.isArray(list) ? list : [])
    )
    const audioList = await runTransaction<Array<{ songId: string; blob?: Blob; mime?: string }>>(
      AUDIO,
      'readonly',
      (stores) => stores[0].getAll()
    ).then((list) => (Array.isArray(list) ? list : []))
    updateOfflineMaps(metaList, audioList, assetList)
    return metaList
  } catch {
    return null
  }
}

function updateOfflineMaps(
  metas: StoredSongMeta[],
  audio: Array<{ songId: string; blob?: Blob; mime?: string }>,
  assets: StoredAsset[]
): void {
  const present = new Set(metas.map((item) => item.songId))
  for (const [id, url] of offlineUrls) {
    if (!present.has(id)) {
      URL.revokeObjectURL(url)
      offlineUrls.delete(id)
    }
  }
  for (const record of audio) {
    if (!present.has(record.songId) || !record.blob) continue
    if (!offlineUrls.has(record.songId)) offlineUrls.set(record.songId, URL.createObjectURL(record.blob))
  }
  const assetKeys = new Set(assets.map((item) => item.key))
  for (const [key, url] of offlineAssetUrls) {
    if (!assetKeys.has(key)) {
      URL.revokeObjectURL(url)
      offlineAssetUrls.delete(key)
    }
  }
  for (const asset of assets) {
    if (asset.blob && !offlineAssetUrls.has(asset.key)) {
      offlineAssetUrls.set(asset.key, URL.createObjectURL(asset.blob))
    }
    if (typeof asset.text === 'string') offlineAssetTexts.set(asset.key, asset.text)
  }
  for (const key of [...offlineAssetTexts.keys()]) {
    if (!assetKeys.has(key)) offlineAssetTexts.delete(key)
  }
}

export interface StoredSong {
  songId: string
  blob: Blob
  mime: string
  title: string
  artist: string
  installedAt: number
}
