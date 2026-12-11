import { useState } from 'react'
import {
  formatDelta,
  formatKg,
  formatWhen,
  kindShort,
  normalizeIdentifier,
  roleLabel,
  weighingsLabel,
  type Weighing,
} from './model'

type WeighingHistoryProps = {
  weighings: Weighing[]
  loadFailed: boolean
  onDelete: (id: string) => Promise<void>
  onRegister: () => void
}

type Scope = 'aktualne' | 'archiwalne' | 'wszystkie'

const SCOPES: { id: Scope; label: string }[] = [
  { id: 'aktualne', label: 'Aktualne' },
  { id: 'archiwalne', label: 'Archiwalne' },
  { id: 'wszystkie', label: 'Wszystkie' },
]

function compact(value: string): string {
  return normalizeIdentifier(value).replace(/[\s-]/g, '')
}

function matchesQuery(identifier: string, query: string): boolean {
  const needle = compact(query)
  if (!needle) return true
  return compact(identifier).includes(needle)
}

function filterWeighings(items: Weighing[], scope: Scope, plate: string, advice: string): Weighing[] {
  const plateQuery = plate.trim()
  const adviceQuery = advice.trim()
  return items.filter((item) => {
    if (scope === 'aktualne' && item.archived) return false
    if (scope === 'archiwalne' && !item.archived) return false
    if (!plateQuery && !adviceQuery) return true
    if (item.kind === 'rejestracja') return plateQuery !== '' && matchesQuery(item.identifier, plateQuery)
    return adviceQuery !== '' && matchesQuery(item.identifier, adviceQuery)
  })
}

export function WeighingHistory({ weighings, loadFailed, onDelete, onRegister }: WeighingHistoryProps) {
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [scope, setScope] = useState<Scope>('aktualne')
  const [plate, setPlate] = useState('')
  const [advice, setAdvice] = useState('')
  const visible = filterWeighings(weighings, scope, plate, advice)
  const openPhoto = visible.find((item) => item.id === openId && item.hasPhoto) ??
    weighings.find((item) => item.id === openId && item.hasPhoto)

  if (weighings.length === 0) {
    return (
      <section className="panel">
        <h2>Wykonane ważenia</h2>
        <div className="empty">
          <p>{loadFailed ? 'Nie udało się wczytać listy.' : 'Brak zapisanych ważeń.'}</p>
          <p className="hint">
            {loadFailed
              ? 'Zapis na komputerze wagi nie został skasowany.'
              : 'Gdy pojazd stoi na wadze, zarejestruj jego masę. Wpis zostaje na komputerze wagi po aktualizacji aplikacji.'}
          </p>
          {!loadFailed && (
            <button type="button" className="primary" onClick={onRegister}>
              Rejestracja masy
            </button>
          )}
        </div>
      </section>
    )
  }

  return (
    <section className="panel">
      <h2>Wykonane ważenia</h2>
      <p className="lead">
        {visible.length === weighings.length
          ? weighingsLabel(weighings.length)
          : `${weighingsLabel(visible.length)} z ${weighings.length}`}
      </p>
      <p className="hint">Zapis na komputerze wagi.</p>
      <div className="filters">
        <fieldset className="choice">
          <legend>Pokaż</legend>
          <div className="segment segment-3" role="radiogroup" aria-label="Pokaż">
            {SCOPES.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={scope === option.id}
                className={scope === option.id ? 'segment-btn is-active' : 'segment-btn'}
                onClick={() => setScope(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="filter-fields">
          <label className="field">
            <span>Tablica rejestracyjna</span>
            <input
              value={plate}
              onChange={(event) => setPlate(event.target.value)}
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              placeholder="WW 12345"
              aria-label="Tablica rejestracyjna"
            />
          </label>
          <label className="field">
            <span>Awizacja</span>
            <input
              value={advice}
              onChange={(event) => setAdvice(event.target.value)}
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              placeholder="104829"
              aria-label="Awizacja"
            />
          </label>
        </div>
      </div>
      {visible.length === 0 ? (
        <div className="empty">
          <p>Brak ważeń dla wybranych filtrów.</p>
        </div>
      ) : (
      <ul className="list">
        {visible.map((item) => {
          const confirming = pendingId === item.id
          return (
            <li key={item.id} className={item.archived ? 'card is-archived' : 'card'}>
              <div className="card-mass">
                {formatKg(item.massKg)} <span>kg</span>
              </div>
              <p className="card-id">{item.identifier}</p>
              <p className="card-meta">
                <span className={item.role === 'wjazdowa' ? 'badge badge-in' : 'badge badge-out'}>
                  {roleLabel(item.role)}
                </span>
                {item.archived && <span className="badge badge-archive">Archiwalne</span>}
                <span className="badge">{kindShort(item.kind)}</span>
                <time dateTime={item.createdAt}>{formatWhen(item.createdAt)}</time>
              </p>
              {item.role === 'wyjazdowa' && item.deltaKg != null && (
                <p
                  className={
                    item.deltaKg > 0 ? 'delta delta-up' : item.deltaKg < 0 ? 'delta delta-down' : 'delta'
                  }
                >
                  Różnica: {formatDelta(item.deltaKg)}
                </p>
              )}
              {item.hasPhoto ? (
                <button type="button" className="photo-button" onClick={() => setOpenId(item.id)}>
                  <img
                    src={`/api/weighings/${encodeURIComponent(item.id)}/photo`}
                    alt=""
                  />
                  <span>Zdjęcie pomiaru</span>
                </button>
              ) : (
                <p className="hint">Bez zdjęcia pomiaru</p>
              )}
              {confirming ? (
                <div className="confirm">
                  <p>Usunąć to ważenie?</p>
                  <div className="confirm-actions">
                    <button type="button" className="ghost" onClick={() => setPendingId(null)}>
                      Zostaw
                    </button>
                    <button
                      type="button"
                      className="danger"
                      disabled={busyId === item.id}
                      onClick={() => {
                        setBusyId(item.id)
                        void onDelete(item.id)
                          .then(() => setPendingId(null))
                          .finally(() => setBusyId(null))
                      }}
                    >
                      {busyId === item.id ? 'Usuwanie…' : 'Usuń'}
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" className="text-btn" onClick={() => setPendingId(item.id)}>
                  Usuń
                </button>
              )}
            </li>
          )
        })}
      </ul>
      )}
      {openPhoto && (
        <div className="photo-overlay" role="dialog" aria-modal="true" aria-label="Zdjęcie pomiaru">
          <img
            src={`/api/weighings/${encodeURIComponent(openPhoto.id)}/photo`}
            alt={`Wyświetlacz wagi dla ${openPhoto.identifier}`}
          />
          <button type="button" className="primary" onClick={() => setOpenId(null)}>
            Zamknij
          </button>
        </div>
      )}
    </section>
  )
}
