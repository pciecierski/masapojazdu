import { isWeighing, type Weighing } from '../shared/weighing.ts'

export {
  asWeighing,
  checkIdentifier,
  checkMass,
  classifyWeighings,
  formatDelta,
  countToday,
  formatKg,
  formatWhen,
  isWeighing,
  kindLabel,
  kindShort,
  normalizeIdentifier,
  offYardMessage,
  parseImportedWeighing,
  parseMassKg,
  parsePhoto,
  roleLabel,
  parseNewWeighing,
  validateEntry,
  weighingsLabel,
} from '../shared/weighing.ts'

export type { FieldErrors, IdentifierKind, Weighing, WeighingRole } from '../shared/weighing.ts'

const LEGACY_STORAGE_KEY = 'masapojazdu.weighings.v1'

export function readLegacyWeighings(): { status: 'empty' | 'ok' | 'unreadable'; items: Weighing[] } {
  const raw = localStorage.getItem(LEGACY_STORAGE_KEY)
  if (raw == null) return { status: 'empty', items: [] }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return { status: 'unreadable', items: [] }
    const items = parsed.filter(isWeighing)
    if (parsed.length > 0 && items.length === 0) return { status: 'unreadable', items: [] }
    return { status: 'ok', items }
  } catch {
    return { status: 'unreadable', items: [] }
  }
}

export function writeLegacyWeighings(items: Weighing[]): void {
  if (items.length === 0) {
    localStorage.removeItem(LEGACY_STORAGE_KEY)
    return
  }
  localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(items))
}
