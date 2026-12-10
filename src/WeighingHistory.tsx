import { useState } from 'react'
import { formatKg, formatWhen, kindShort, weighingsLabel, type Weighing } from './model'

type WeighingHistoryProps = {
  weighings: Weighing[]
  loadFailed: boolean
  onDelete: (id: string) => Promise<void>
  onRegister: () => void
}

export function WeighingHistory({ weighings, loadFailed, onDelete, onRegister }: WeighingHistoryProps) {
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const openPhoto = weighings.find((item) => item.id === openId && item.hasPhoto)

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
      <p className="lead">{weighingsLabel(weighings.length)}</p>
      <p className="hint">Zapis na komputerze wagi. Aktualizacja aplikacji ich nie kasuje.</p>
      <ul className="list">
        {weighings.map((item) => {
          const confirming = pendingId === item.id
          return (
            <li key={item.id} className="card">
              <div className="card-mass">
                {formatKg(item.massKg)} <span>kg</span>
              </div>
              <p className="card-id">{item.identifier}</p>
              <p className="card-meta">
                <span className="badge">{kindShort(item.kind)}</span>
                <time dateTime={item.createdAt}>{formatWhen(item.createdAt)}</time>
              </p>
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
