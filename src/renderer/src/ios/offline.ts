
const DB_NAME = 'tosho-offline'
const STORE = 'songs'

export interface StoredSong {
  songId: string
  blob: Blob
  mime: string
  title: string
  artist: string
  installedAt: number
}

export const offlineUrls = new Map<string, string>()

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Offline storage is not available on this device.'))
      return
    }
    let request: IDBOpenDBRequest
    try {
      request = indexedDB.open(DB_NAME, 1)
    } catch {
      reject(new Error('Could not open offline storage.'))
      return
    }
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'songId' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new Error('Could not open offline storage.'))
  })
}

function runTransaction<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        let result: T | undefined
        let tx: IDBTransaction
        try {
          tx = db.transaction(STORE, mode)
          const request = work(tx.objectStore(STORE))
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

export async function putOfflineSong(item: StoredSong): Promise<void> {
  await runTransaction('readwrite', (store) => store.put(item))
}

export async function removeOfflineSongs(songIds: string[]): Promise<void> {
  await runTransaction('readwrite', (store) => {
    for (const id of songIds) store.delete(id)
  })
}

export async function listOfflineSongs(): Promise<StoredSong[]> {
  const items = await runTransaction<StoredSong[]>('readonly', (store) => store.getAll())
  return Array.isArray(items) ? items : []
}

export async function clearOfflineSongs(): Promise<void> {
  await runTransaction('readwrite', (store) => store.clear())
}

export async function hydrateOfflineUrls(): Promise<StoredSong[] | null> {
  try {
    const items = await listOfflineSongs()
    const present = new Set(items.map((item) => item.songId))
    for (const [id, url] of offlineUrls) {
      if (!present.has(id)) {
        URL.revokeObjectURL(url)
        offlineUrls.delete(id)
      }
    }
    for (const item of items) {
      if (!offlineUrls.has(item.songId) && item.blob) {
        offlineUrls.set(item.songId, URL.createObjectURL(item.blob))
      }
    }
    return items
  } catch {
    return null
  }
}
