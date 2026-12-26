
export interface TextResponse {
  reached: boolean
  ok: boolean
  status: number
  text: string
}

export interface JsonResponse<T> {
  reached: boolean
  ok: boolean
  status: number
  data: T | null
}

export interface RequestOptions {
  method?: string
  headers?: Record<string, string>
  body?: string
  timeoutMs?: number
}

export async function fetchText(url: string, options: RequestOptions = {}): Promise<TextResponse> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 9000)
  try {
    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: options.headers,
      body: options.body,
      signal: controller.signal,
      redirect: 'follow'
    })
    if (!response.ok) {
      try {
        void response.body?.cancel().catch(() => undefined)
      } catch {
      }
      return { reached: true, ok: false, status: response.status, text: '' }
    }
    const text = await response.text()
    return { reached: true, ok: true, status: response.status, text }
  } catch {
    return { reached: false, ok: false, status: 0, text: '' }
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchJson<T>(url: string, options: RequestOptions = {}): Promise<JsonResponse<T>> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000)
  try {
    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: { Accept: 'application/json', ...(options.headers ?? {}) },
      body: options.body,
      signal: controller.signal,
      redirect: 'follow'
    })
    if (!response.ok) return { reached: true, ok: false, status: response.status, data: null }
    let data: T | null = null
    try {
      data = (await response.json()) as T
    } catch {
      data = null
    }
    return { reached: true, ok: true, status: response.status, data }
  } catch {
    return { reached: false, ok: false, status: 0, data: null }
  } finally {
    clearTimeout(timer)
  }
}
