import { randomUUID } from 'node:crypto'
import { copyFile, mkdir, open, readFile, rename, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  asWeighing,
  classifyWeighings,
  isWeighing,
  weightChangeMessage,
  type Weighing,
} from '../shared/weighing.ts'

const SAFE_ID = /^[A-Za-z0-9-]{8,80}$/

// The registry lives outside the app folder (LOCALAPPDATA or DATA_DIR).
// Rebuilding, replacing dist/, or deploying a new copy of the project does not
// touch this file. It is rewritten only when a weighing is added or removed,
// and the previous contents stay in weighings.json.bak.

type Disk = {
  version: number
  weighings: unknown[]
  [key: string]: unknown
}

export type NewWeighing = Pick<Weighing, 'kind' | 'identifier' | 'massKg'>

function hasCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code
}

export function resolveDataDirectory(): string {
  const configured = process.env.DATA_DIR?.trim()
  if (configured) return configured
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    return join(process.env.LOCALAPPDATA, 'Masapojazdu')
  }
  if (process.env.XDG_DATA_HOME) return join(process.env.XDG_DATA_HOME, 'masapojazdu')
  return join(homedir(), '.local', 'share', 'masapojazdu')
}

export function resolveDataFile(): string {
  return join(resolveDataDirectory(), 'weighings.json')
}

function emptyDisk(): Disk {
  return { version: 1, weighings: [] }
}

function parseDisk(raw: string): Disk {
  const parsed: unknown = JSON.parse(raw)
  if (Array.isArray(parsed)) return { version: 1, weighings: parsed }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { weighings?: unknown }).weighings)) {
    throw new Error('Niepoprawny plik ważeń.')
  }
  const record = parsed as Record<string, unknown>
  const version =
    typeof record.version === 'number' && Number.isFinite(record.version) ? record.version : 1
  return { ...record, version, weighings: record.weighings as unknown[] }
}

async function readDiskFile(file: string): Promise<{ status: 'ok'; disk: Disk } | { status: 'missing' } | { status: 'corrupt' }> {
  let raw: string
  try {
    raw = await readFile(file, 'utf8')
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return { status: 'missing' }
    throw error
  }
  try {
    return { status: 'ok', disk: parseDisk(raw) }
  } catch {
    return { status: 'corrupt' }
  }
}

async function replaceFile(tmp: string, target: string): Promise<void> {
  try {
    await rename(tmp, target)
    return
  } catch (error) {
    if (!hasCode(error, 'EEXIST') && !hasCode(error, 'EPERM')) throw error
  }

  const previous = `${target}.old`
  await unlink(previous).catch(() => undefined)
  await rename(target, previous)
  try {
    await rename(tmp, target)
  } catch (error) {
    await rename(previous, target).catch(() => undefined)
    throw error
  }
  await unlink(previous).catch(() => undefined)
}

export function createStore(file = resolveDataFile()) {
  let chain: Promise<unknown> = Promise.resolve()

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = chain.then(task, task)
    chain = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  async function writeDisk(disk: Disk, options: { backup: boolean }): Promise<void> {
    await mkdir(dirname(file), { recursive: true })
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
    const handle = await open(tmp, 'w')
    try {
      await handle.writeFile(`${JSON.stringify(disk, null, 2)}\n`, 'utf8')
      await handle.sync()
    } finally {
      await handle.close()
    }

    try {
      await replaceFile(tmp, file)
    } catch (error) {
      await unlink(tmp).catch(() => undefined)
      throw error
    }
    if (options.backup) {
      await copyFile(file, `${file}.bak`).catch((error: unknown) => {
        console.warn('[waga] Nie udało się zaktualizować kopii zapasowej.', error)
      })
    }
  }

  async function loadDisk(): Promise<Disk> {
    const main = await readDiskFile(file)
    if (main.status === 'ok') return main.disk

    const backup = await readDiskFile(`${file}.bak`)
    if (main.status === 'missing') {
      if (backup.status === 'ok') {
        await writeDisk(backup.disk, { backup: false })
        return backup.disk
      }
      return emptyDisk()
    }

    if (backup.status === 'ok') {
      const broken = `${file}.broken-${Date.now()}`
      await rename(file, broken)
      await writeDisk(backup.disk, { backup: false })
      console.warn(`[waga] Uszkodzony plik przeniesiono do ${broken}. Przywrócono kopię zapasową.`)
      return backup.disk
    }

    throw new Error(`Plik ważeń jest uszkodzony i nie został nadpisany: ${file}`)
  }

  function photoPath(id: string): string {
    if (!SAFE_ID.test(id)) throw new Error('Niepoprawny identyfikator ważenia.')
    return join(dirname(file), 'photos', `${id}.jpg`)
  }

  async function writePhoto(id: string, bytes: Buffer): Promise<void> {
    const target = photoPath(id)
    await mkdir(dirname(target), { recursive: true })
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`
    const handle = await open(tmp, 'w')
    try {
      await handle.writeFile(bytes)
      await handle.sync()
    } finally {
      await handle.close()
    }
    try {
      await replaceFile(tmp, target)
    } catch (error) {
      await unlink(tmp).catch(() => undefined)
      throw error
    }
  }

  function materialize(disk: Disk): { items: Weighing[]; changed: boolean } {
    const known = disk.weighings.filter(isWeighing).map((item) => asWeighing(item))
    const classified = classifyWeighings(known)
    const byId = new Map(classified.map((item) => [item.id, item]))
    let changed = false
    disk.weighings = disk.weighings.map((raw) => {
      if (!isWeighing(raw) || !byId.has(raw.id)) return raw
      const next = byId.get(raw.id)
      if (!next) return raw
      if (raw.role !== next.role || raw.archived !== next.archived || raw.deltaKg !== next.deltaKg) {
        changed = true
      }
      return next
    })
    return {
      items: classified.sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
      changed,
    }
  }

  return {
    filePath: file,
    list(): Promise<Weighing[]> {
      return enqueue(async () => {
        const disk = await loadDisk()
        const { items, changed } = materialize(disk)
        if (changed) await writeDisk(disk, { backup: true })
        return items
      })
    },
    add(entry: NewWeighing, photo: Buffer): Promise<{ weighing: Weighing; comparison: string | null }> {
      return enqueue(async () => {
        const disk = await loadDisk()
        const before = materialize(disk).items
        const closesPair = before.some(
          (item) =>
            item.kind === entry.kind &&
            item.identifier === entry.identifier &&
            item.role === 'wjazdowa' &&
            !item.archived,
        ) && before.some(
          (item) =>
            item.kind === entry.kind &&
            item.identifier === entry.identifier &&
            item.role === 'wyjazdowa' &&
            !item.archived,
        )
        const weighing: Weighing = {
          ...entry,
          id: randomUUID(),
          createdAt: new Date().toISOString(),
          hasPhoto: true,
          role: 'wjazdowa',
          archived: false,
          deltaKg: null,
        }
        disk.weighings.unshift(weighing)
        disk.version = Math.max(disk.version, 1)
        const saved = materialize(disk).items.find((item) => item.id === weighing.id)
        if (!saved) throw new Error('Nie udało się oznaczyć ważenia.')
        const comparison =
          saved.role === 'wyjazdowa' && saved.deltaKg != null
            ? weightChangeMessage(saved.massKg - saved.deltaKg, saved.massKg)
            : closesPair
              ? 'Dotychczasowa waga wjazdowa i wyjazdowa zostały oznaczone jako archiwalne.'
              : null
        await writePhoto(saved.id, photo)
        try {
          await writeDisk(disk, { backup: true })
        } catch (error) {
          await unlink(photoPath(saved.id)).catch(() => undefined)
          throw error
        }
        return { weighing: saved, comparison }
      })
    },
    readPhoto(id: string): Promise<Buffer | null> {
      return enqueue(async () => {
        if (!SAFE_ID.test(id)) return null
        try {
          return await readFile(photoPath(id))
        } catch (error) {
          if (hasCode(error, 'ENOENT')) return null
          throw error
        }
      })
    },
    importRecord(record: Weighing): Promise<Weighing> {
      return enqueue(async () => {
        const disk = await loadDisk()
        const existing = disk.weighings.find((item) => isWeighing(item) && item.id === record.id)
        if (existing && isWeighing(existing)) return asWeighing(existing)
        disk.weighings.unshift(record)
        disk.version = Math.max(disk.version, 1)
        const saved = materialize(disk).items.find((item) => item.id === record.id) ?? record
        await writeDisk(disk, { backup: true })
        return saved
      })
    },
    remove(id: string): Promise<void> {
      return enqueue(async () => {
        const disk = await loadDisk()
        const next = disk.weighings.filter((item) => !(isWeighing(item) && item.id === id))
        if (next.length === disk.weighings.length) return
        disk.weighings = next
        materialize(disk)
        await writeDisk(disk, { backup: true })
        if (SAFE_ID.test(id)) await unlink(photoPath(id)).catch(() => undefined)
      })
    },
  }
}

export type WeighingStore = ReturnType<typeof createStore>
