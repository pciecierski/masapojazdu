import { importWeighing, listWeighings } from './api'
import { readLegacyWeighings, writeLegacyWeighings, type Weighing } from './model'

export type LoadedWeighings = {
  weighings: Weighing[]
  warning: string | null
}

function merge(groups: Weighing[][]): Weighing[] {
  const byId = new Map<string, Weighing>()
  for (const group of groups) {
    for (const item of group) {
      if (!byId.has(item.id)) byId.set(item.id, item)
    }
  }
  return [...byId.values()].sort((left, right) => right.createdAt.localeCompare(left.createdAt))
}

export async function loadPersistedWeighings(): Promise<LoadedWeighings> {
  const remote = await listWeighings()
  const legacy = readLegacyWeighings()
  if (legacy.status === 'unreadable') {
    return {
      weighings: remote,
      warning:
        'Starszy zapis w tej przeglądarce jest nieczytelny, więc go nie ruszam. Nowe ważenia trafiają na komputer wagi.',
    }
  }

  const known = new Set(remote.map((item) => item.id))
  const pending = legacy.items.filter((item) => !known.has(item.id))
  if (pending.length === 0) {
    if (legacy.status === 'ok') writeLegacyWeighings([])
    return { weighings: remote, warning: null }
  }

  const imported: Weighing[] = []
  const stillLocal: Weighing[] = []
  for (const item of pending) {
    try {
      imported.push(await importWeighing(item))
    } catch {
      stillLocal.push(item)
    }
  }

  writeLegacyWeighings(stillLocal)
  return {
    weighings: merge([remote, imported, stillLocal]),
    warning:
      stillLocal.length > 0
        ? 'Część starszych ważeń jest nadal tylko w tej przeglądarce. Nie zostały skasowane i spróbujemy zapisać je na komputerze wagi przy kolejnym otwarciu.'
        : null,
  }
}
