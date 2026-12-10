import type { Weighing } from './model'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })

  if (!response.ok) {
    let message = 'Nie udało się połączyć z zapisem ważeń na komputerze wagi.'
    try {
      const body: unknown = await response.json()
      if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
        message = body.error
      }
    } catch {
      // The status text is enough when the server did not return JSON.
    }
    throw new Error(message)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export function listWeighings(): Promise<Weighing[]> {
  return request<Weighing[]>('/api/weighings')
}

export type SaveResult = {
  weighing: Weighing
  comparison: string | null
}

export function createWeighing(
  entry: Pick<Weighing, 'kind' | 'identifier' | 'massKg'> & { photo: string },
): Promise<SaveResult> {
  return request<SaveResult>('/api/weighings', {
    method: 'POST',
    body: JSON.stringify(entry),
  })
}

export function importWeighing(entry: Weighing): Promise<Weighing> {
  return request<Weighing>('/api/weighings/import', {
    method: 'POST',
    body: JSON.stringify(entry),
  })
}

export function deleteWeighing(id: string): Promise<void> {
  return request<void>(`/api/weighings/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
