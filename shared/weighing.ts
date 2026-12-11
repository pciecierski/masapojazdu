export type IdentifierKind = 'rejestracja' | 'awizacja'

export type WeighingRole = 'wjazdowa' | 'wyjazdowa'

export type Weighing = {
  id: string
  kind: IdentifierKind
  identifier: string
  massKg: number
  createdAt: string
  hasPhoto: boolean
  role: WeighingRole
  archived: boolean
  deltaKg: number | null
}

export type FieldErrors = {
  identifier?: string
  mass?: string
}

const MAX_MASS_KG = 120_000

export function kindLabel(kind: IdentifierKind): string {
  return kind === 'rejestracja' ? 'Numer rejestracyjny' : 'Numer awizacji'
}

export function kindShort(kind: IdentifierKind): string {
  return kind === 'rejestracja' ? 'Rejestracja' : 'Awizacja'
}

export function roleLabel(role: WeighingRole): string {
  return role === 'wjazdowa' ? 'Waga wjazdowa' : 'Waga wyjazdowa'
}

export function formatDelta(deltaKg: number): string {
  if (deltaKg > 0) return `+${formatKg(deltaKg)} kg`
  if (deltaKg < 0) return `−${formatKg(-deltaKg)} kg`
  return '0 kg'
}

export function normalizeIdentifier(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toUpperCase()
}

export function parseMassKg(value: string): number | null {
  const digits = value.replace(/\D/g, '')
  if (!digits) return null
  const mass = Number(digits)
  if (!Number.isSafeInteger(mass)) return null
  return mass
}

export function checkIdentifier(
  kind: IdentifierKind,
  raw: string,
): { identifier: string; error?: string } {
  const identifier = normalizeIdentifier(raw)
  if (!identifier) {
    return {
      identifier,
      error: kind === 'rejestracja' ? 'Podaj numer rejestracyjny.' : 'Podaj numer awizacji.',
    }
  }

  if (kind === 'rejestracja') {
    const compact = identifier.replace(/[\s-]/g, '')
    if (!/^[A-Z0-9]{4,12}$/.test(compact)) {
      return {
        identifier,
        error: 'Numer rejestracyjny powinien mieć od 4 do 12 znaków (litery i cyfry).',
      }
    }
  } else {
    const compact = identifier.replace(/[\s\-/]/g, '')
    if (!/^[A-Z0-9]{2,30}$/.test(compact)) {
      return { identifier, error: 'Numer awizacji powinien mieć od 2 do 30 znaków.' }
    }
  }

  return { identifier }
}

export function offYardMessage(kind: IdentifierKind, identifier: string): string | null {
  const digit = lastDigit(identifier)
  if (digit != null && digit % 2 === 0) return null
  return kind === 'rejestracja'
    ? 'Auto o podanym numerze nie znajduje się obecnie na placu.'
    : 'Awizacja nie znajduje się obecnie na placu.'
}

function lastDigit(identifier: string): number | null {
  for (let index = identifier.length - 1; index >= 0; index -= 1) {
    const code = identifier.charCodeAt(index)
    if (code >= 48 && code <= 57) return code - 48
  }
  return null
}

export function checkMass(value: unknown): { massKg: number | null; error?: string } {
  if (typeof value === 'number' && Number.isFinite(value) && !Number.isInteger(value)) {
    return { massKg: null, error: 'Masa musi być podana w pełnych kilogramach.' }
  }

  const massKg =
    typeof value === 'number' && Number.isInteger(value)
      ? value
      : typeof value === 'string'
        ? parseMassKg(value)
        : null

  if (massKg == null || massKg <= 0) {
    return { massKg: null, error: 'Podaj masę w kilogramach, większą od zera.' }
  }
  if (massKg > MAX_MASS_KG) {
    return {
      massKg: null,
      error: `Masa jest zbyt duża. Sprawdź odczyt z wagi (maks. ${formatKg(MAX_MASS_KG)} kg).`,
    }
  }
  return { massKg }
}

export function validateEntry(
  kind: IdentifierKind,
  identifierRaw: string,
  massRaw: string,
): { errors: FieldErrors; identifier: string; massKg: number | null } {
  const identifierCheck = checkIdentifier(kind, identifierRaw)
  const massCheck = checkMass(massRaw)
  return {
    errors: {
      identifier:
        identifierCheck.error ??
        (identifierCheck.identifier
          ? (offYardMessage(kind, identifierCheck.identifier) ?? undefined)
          : undefined),
      mass: massCheck.error,
    },
    identifier: identifierCheck.identifier,
    massKg: massCheck.massKg,
  }
}

export function formatKg(mass: number): string {
  return new Intl.NumberFormat('pl-PL').format(mass)
}

export function weightChangeMessage(previousKg: number, currentKg: number): string {
  const delta = currentKg - previousKg
  if (delta > 0) return `Waga auta wskazuje wzrost wagi o ${formatKg(delta)} kg.`
  if (delta < 0) return `Waga auta wskazuje spadek wagi o ${formatKg(-delta)} kg.`
  return 'Waga auta wskazuje tę samą wagę.'
}

export function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat('pl-PL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

export function weighingsLabel(count: number): string {
  if (count === 1) return '1 ważenie'
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} ważenia`
  }
  return `${count} ważeń`
}

export function countToday(items: Weighing[], now = new Date()): number {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  const startMs = start.getTime()
  return items.filter((item) => new Date(item.createdAt).getTime() >= startMs).length
}

export function isWeighing(value: unknown): value is Weighing {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<Weighing>
  return (
    typeof item.id === 'string' &&
    (item.kind === 'rejestracja' || item.kind === 'awizacja') &&
    typeof item.identifier === 'string' &&
    typeof item.massKg === 'number' &&
    Number.isFinite(item.massKg) &&
    typeof item.createdAt === 'string' &&
    (item.hasPhoto === undefined || typeof item.hasPhoto === 'boolean')
  )
}

export function asWeighing(item: Weighing): Weighing {
  return {
    ...item,
    hasPhoto: item.hasPhoto === true,
    role: item.role === 'wyjazdowa' ? 'wyjazdowa' : 'wjazdowa',
    archived: item.archived === true,
    deltaKg: typeof item.deltaKg === 'number' && Number.isFinite(item.deltaKg) ? item.deltaKg : null,
  }
}

export function classifyWeighings(items: Weighing[]): Weighing[] {
  const groups = new Map<string, Weighing[]>()
  for (const item of items) {
    const key = `${item.kind}\u0000${item.identifier}`
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }

  const classified = new Map<string, Weighing>()
  for (const group of groups.values()) {
    const ordered = [...group].sort(
      (left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
    )
    let openEntry: Weighing | null = null
    let openExit: Weighing | null = null
    for (const item of ordered) {
      if (openEntry && openExit) {
        classified.set(openEntry.id, { ...openEntry, archived: true })
        classified.set(openExit.id, { ...openExit, archived: true })
        openEntry = null
        openExit = null
      }
      if (!openEntry) {
        const next: Weighing = { ...item, role: 'wjazdowa', archived: false, deltaKg: null }
        classified.set(item.id, next)
        openEntry = next
      } else {
        const next: Weighing = {
          ...item,
          role: 'wyjazdowa',
          archived: false,
          deltaKg: item.massKg - openEntry.massKg,
        }
        classified.set(item.id, next)
        openExit = next
      }
    }
  }

  return items.map((item) => classified.get(item.id) ?? item)
}

function parseCore(
  body: unknown,
  enforceYard = true,
): { ok: true; value: Pick<Weighing, 'kind' | 'identifier' | 'massKg'> } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Niepoprawne dane ważenia.' }
  const record = body as Record<string, unknown>
  if (record.kind !== 'rejestracja' && record.kind !== 'awizacja') {
    return { ok: false, error: 'Wybierz numer rejestracyjny albo numer awizacji.' }
  }
  const identifierCheck = checkIdentifier(
    record.kind,
    typeof record.identifier === 'string' ? record.identifier : '',
  )
  if (identifierCheck.error) return { ok: false, error: identifierCheck.error }
  if (enforceYard) {
    const yard = offYardMessage(record.kind, identifierCheck.identifier)
    if (yard) return { ok: false, error: yard }
  }
  const massCheck = checkMass(record.massKg)
  if (massCheck.error || massCheck.massKg == null) {
    return { ok: false, error: massCheck.error ?? 'Podaj masę w kilogramach.' }
  }
  return {
    ok: true,
    value: {
      kind: record.kind,
      identifier: identifierCheck.identifier,
      massKg: massCheck.massKg,
    },
  }
}

export function parsePhoto(value: unknown): { ok: true; jpegBase64: string } | { ok: false; error: string } {
  if (typeof value !== 'string' || value.trim() === '') {
    return { ok: false, error: 'Wykonaj zdjęcie wyświetlacza wagi.' }
  }
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=\r\n]+)$/.exec(value.trim())
  const payload = match?.[1]?.replace(/\s/g, '')
  if (!payload || payload.length < 100 || payload.length > 6_000_000) {
    return { ok: false, error: 'Zdjęcie jest nieczytelne albo za duże. Zrób je ponownie.' }
  }
  return { ok: true, jpegBase64: payload }
}

export function parseNewWeighing(
  body: unknown,
):
  | { ok: true; value: Pick<Weighing, 'kind' | 'identifier' | 'massKg'>; photo: string }
  | { ok: false; error: string } {
  const core = parseCore(body)
  if (!core.ok) return core
  const record = body as Record<string, unknown>
  const photo = parsePhoto(record.photo)
  if (!photo.ok) return photo
  return { ok: true, value: core.value, photo: photo.jpegBase64 }
}

export function parseImportedWeighing(
  body: unknown,
): { ok: true; value: Weighing } | { ok: false; error: string } {
  const parsed = parseCore(body, false)
  if (!parsed.ok) return parsed
  if (!body || typeof body !== 'object') return { ok: false, error: 'Niepoprawne dane ważenia.' }
  const record = body as Record<string, unknown>
  if (typeof record.id !== 'string' || !/^[A-Za-z0-9-]{8,80}$/.test(record.id)) {
    return { ok: false, error: 'Niepoprawny identyfikator ważenia.' }
  }
  if (typeof record.createdAt !== 'string' || !Number.isFinite(Date.parse(record.createdAt))) {
    return { ok: false, error: 'Niepoprawna data ważenia.' }
  }
  return {
    ok: true,
    value: {
      ...parsed.value,
      id: record.id,
      createdAt: new Date(record.createdAt).toISOString(),
      hasPhoto: record.hasPhoto === true,
      role: 'wjazdowa',
      archived: false,
      deltaKg: null,
    },
  }
}
