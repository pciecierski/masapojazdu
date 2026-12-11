import { useEffect, useState } from 'react'
import { createWeighing, deleteWeighing, type SaveResult } from './api'
import { RegisterForm } from './RegisterForm'
import { WeighingHistory } from './WeighingHistory'
import {
  classifyWeighings,
  countToday,
  weighingsLabel,
  writeLegacyWeighings,
  readLegacyWeighings,
  type Weighing,
} from './model'
import { loadPersistedWeighings } from './persist'

type Screen = 'register' | 'history'

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

function withRoles(items: Weighing[]): Weighing[] {
  return classifyWeighings(items).sort((left, right) => right.createdAt.localeCompare(left.createdAt))
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('register')
  const [weighings, setWeighings] = useState<Weighing[]>([])
  const [saved, setSaved] = useState<SaveResult | null>(null)
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    loadPersistedWeighings()
      .then((loaded) => {
        if (cancelled) return
        setWeighings(loaded.weighings)
        setWarning(loaded.warning)
        setReady(true)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setLoadError(
          errorMessage(
            error,
            'Nie udało się wczytać ważeń. Zapis na komputerze wagi nie został skasowany.',
          ),
        )
        setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleSave(
    entry: Pick<Weighing, 'kind' | 'identifier' | 'massKg'> & { photo: string },
  ) {
    setActionError(null)
    try {
      const result = await createWeighing(entry)
      setWeighings((current) =>
        withRoles([result.weighing, ...current.filter((item) => item.id !== result.weighing.id)]),
      )
      setSaved(result)
    } catch (error) {
      setActionError(errorMessage(error, 'Nie udało się zapisać ważenia.'))
      throw error
    }
  }

  async function handleDelete(id: string) {
    setActionError(null)
    try {
      await deleteWeighing(id)
      const legacy = readLegacyWeighings()
      if (legacy.status === 'ok') {
        writeLegacyWeighings(legacy.items.filter((item) => item.id !== id))
      }
      setWeighings((current) => withRoles(current.filter((item) => item.id !== id)))
      if (saved?.weighing.id === id) setSaved(null)
    } catch (error) {
      setActionError(errorMessage(error, 'Nie udało się usunąć ważenia.'))
      throw error
    }
  }

  const today = countToday(weighings)

  return (
    <div className="app">
      <header className="topbar">
        <p className="eyebrow">Rejestracja i kontrola wagi pojazdu</p>
        <p className="title">
          {screen === 'register' ? 'MASA POJAZDU - REJESTRACJA' : 'MASA POJAZDU - HISTORIA'}
        </p>
        <p className="today">{weighingsLabel(today)} dzisiaj</p>
      </header>

      <main className="main">
        {loadError && (
          <p className="banner banner-error" role="alert">
            {loadError}
          </p>
        )}
        {warning && (
          <p className="banner banner-warn" role="status">
            {warning}
          </p>
        )}
        {actionError && (
          <p className="banner banner-error" role="alert">
            {actionError}
          </p>
        )}
        {!ready ? (
          <p className="lead">Wczytywanie zapisanych ważeń…</p>
        ) : screen === 'register' ? (
          <RegisterForm saved={saved} onSave={handleSave} />
        ) : (
          <WeighingHistory
            weighings={weighings}
            loadFailed={loadError != null}
            onDelete={handleDelete}
            onRegister={() => setScreen('register')}
          />
        )}
      </main>

      <nav className="nav" aria-label="Moduły">
        <button
          type="button"
          className={screen === 'register' ? 'nav-btn is-active' : 'nav-btn'}
          aria-current={screen === 'register' ? 'page' : undefined}
          onClick={() => setScreen('register')}
        >
          <ScaleIcon />
          <span>Rejestracja masy</span>
        </button>
        <button
          type="button"
          className={screen === 'history' ? 'nav-btn is-active' : 'nav-btn'}
          aria-current={screen === 'history' ? 'page' : undefined}
          onClick={() => setScreen('history')}
        >
          <ListIcon />
          <span>Wykonane ważenia</span>
          {weighings.length > 0 && <em>{weighings.length}</em>}
        </button>
      </nav>
    </div>
  )
}

function ScaleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M3 16.5h18M6 16.5v3M18 16.5v3M8.5 16.5 10 10h4l1.5 6.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="8"
        y="3.5"
        width="8"
        height="5"
        rx="1.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
    </svg>
  )
}

function ListIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M8 7h11M8 12h11M8 17h11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="4.5" cy="7" r="1.2" fill="currentColor" />
      <circle cx="4.5" cy="12" r="1.2" fill="currentColor" />
      <circle cx="4.5" cy="17" r="1.2" fill="currentColor" />
    </svg>
  )
}
