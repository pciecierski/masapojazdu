import { useRef, useState, type FormEvent } from 'react'
import { type SaveResult } from './api'
import {
  checkIdentifier,
  formatKg,
  kindLabel,
  roleLabel,
  offYardMessage,
  parseMassKg,
  validateEntry,
  type IdentifierKind,
  type Weighing,
} from './model'
import { compressPhoto } from './photo'

type RegisterFormProps = {
  saved: SaveResult | null
  onSave: (
    entry: Pick<Weighing, 'kind' | 'identifier' | 'massKg'> & { photo: string },
  ) => Promise<void>
}

export function RegisterForm({ saved, onSave }: RegisterFormProps) {
  const identifierRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState<IdentifierKind>('rejestracja')
  const [plate, setPlate] = useState('')
  const [advice, setAdvice] = useState('')
  const [mass, setMass] = useState('')
  const [errors, setErrors] = useState<{ identifier?: string; mass?: string }>({})
  const [dismissedId, setDismissedId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [photo, setPhoto] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [preparingPhoto, setPreparingPhoto] = useState(false)

  const identifier = kind === 'rejestracja' ? plate : advice
  const parsedMass = parseMassKg(mass)
  const notice = saved && saved.weighing.id !== dismissedId ? saved : null

  function dismissNotice() {
    if (saved) setDismissedId(saved.weighing.id)
  }

  function visibleYardError(nextKind: IdentifierKind, raw: string): string | undefined {
    const checked = checkIdentifier(nextKind, raw)
    if (checked.error) return undefined
    return offYardMessage(nextKind, checked.identifier) ?? undefined
  }

  function selectKind(next: IdentifierKind) {
    setKind(next)
    const raw = next === 'rejestracja' ? plate : advice
    setErrors({ identifier: visibleYardError(next, raw) })
    dismissNotice()
  }

  function updateIdentifier(value: string) {
    if (kind === 'rejestracja') setPlate(value)
    else setAdvice(value)
    setErrors((current) => ({ ...current, identifier: visibleYardError(kind, value) }))
    dismissNotice()
  }

  function updateMass(value: string) {
    setMass(value.replace(/\D/g, '').slice(0, 6))
    setErrors((current) => ({ ...current, mass: undefined }))
    dismissNotice()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const result = validateEntry(kind, identifier, mass)
    if (result.errors.identifier || result.errors.mass || result.massKg == null || !photo) {
      setErrors(result.errors)
      if (!photo) setPhotoError('Wykonaj zdjęcie wyświetlacza wagi.')
      return
    }

    setSaving(true)
    try {
      await onSave({
        kind,
        identifier: result.identifier,
        massKg: result.massKg,
        photo,
      })
      if (kind === 'rejestracja') setPlate('')
      else setAdvice('')
      setMass('')
      setPhoto(null)
      setPhotoError(null)
      setErrors({})
      identifierRef.current?.focus()
    } catch {
      // The screen above the form shows the message. Keep the typed values.
    } finally {
      setSaving(false)
    }
  }

  async function handlePhoto(file: File | null) {
    if (cameraRef.current) cameraRef.current.value = ''
    if (!file) return
    setPreparingPhoto(true)
    setPhotoError(null)
    try {
      setPhoto(await compressPhoto(file))
    } catch (error) {
      setPhoto(null)
      setPhotoError(error instanceof Error ? error.message : 'Nie udało się odczytać zdjęcia.')
    } finally {
      setPreparingPhoto(false)
    }
  }

  return (
    <form className="panel" onSubmit={handleSubmit} noValidate>
      <h2>Rejestracja masy</h2>
      <p className="lead">
        Podaj numer rejestracyjny albo numer awizacji, masę z wagi i zdjęcie jej wyświetlacza.
      </p>

      {notice && (
        <p className="notice" role="status">
          Zapisano {formatKg(notice.weighing.massKg)} kg ze zdjęciem jako{' '}
          {roleLabel(notice.weighing.role).toLowerCase()}, {kindLabel(notice.weighing.kind).toLowerCase()}{' '}
          {notice.weighing.identifier}.
          {notice.comparison ? ` ${notice.comparison}` : ''}
        </p>
      )}

      <fieldset className="choice">
        <legend>Sposób identyfikacji</legend>
        <div className="segment" role="radiogroup" aria-label="Sposób identyfikacji">
          <button
            type="button"
            role="radio"
            aria-checked={kind === 'rejestracja'}
            className={kind === 'rejestracja' ? 'segment-btn is-active' : 'segment-btn'}
            onClick={() => selectKind('rejestracja')}
          >
            Rejestracja
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={kind === 'awizacja'}
            className={kind === 'awizacja' ? 'segment-btn is-active' : 'segment-btn'}
            onClick={() => selectKind('awizacja')}
          >
            Awizacja
          </button>
        </div>
      </fieldset>

      <label className="field">
        <span>{kindLabel(kind)}</span>
        <input
          ref={identifierRef}
          value={identifier}
          onChange={(event) => updateIdentifier(event.target.value)}
          autoCapitalize="characters"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="next"
          placeholder={kind === 'rejestracja' ? 'WW 12345' : '104829'}
          aria-invalid={Boolean(errors.identifier)}
          aria-describedby={errors.identifier ? 'identifier-error' : undefined}
        />
        {errors.identifier && (
          <small id="identifier-error" className="error" role="alert">
            {errors.identifier}
          </small>
        )}
      </label>

      <label className="field">
        <span>Masa z wagi</span>
        <span className="mass-input">
          <input
            value={mass}
            onChange={(event) => updateMass(event.target.value)}
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="done"
            placeholder=""
            aria-invalid={Boolean(errors.mass)}
            aria-describedby={errors.mass ? 'mass-error' : 'mass-preview'}
          />
          <em>kg</em>
        </span>
        {parsedMass != null && parsedMass > 0 ? (
          <small id="mass-preview" className="preview">
            {formatKg(parsedMass)} kg
          </small>
        ) : (
          <small id="mass-preview" className="hint">
            Wpisz odczyt w kilogramach, bez przecinka.
          </small>
        )}
        {errors.mass && (
          <small id="mass-error" className="error" role="alert">
            {errors.mass}
          </small>
        )}
      </label>

      <div className="photo-block">
        <input
          ref={cameraRef}
          className="camera-input"
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(event) => void handlePhoto(event.target.files?.[0] ?? null)}
        />
        <button
          type="button"
          className="secondary"
          disabled={preparingPhoto || saving}
          onClick={() => cameraRef.current?.click()}
        >
          {preparingPhoto
            ? 'Przygotowywanie zdjęcia…'
            : photo
              ? 'Wykonaj zdjęcie ponownie'
              : 'Wykonaj zdjęcie pomiaru'}
        </button>
        {photo ? (
          <img className="photo-preview" src={photo} alt="Zdjęcie wyświetlacza wagi" />
        ) : (
          <p id="photo-hint" className="hint">
            Pomiar można zapisać dopiero po zdjęciu wyświetlacza wagi.
          </p>
        )}
        {photoError && (
          <p className="error" role="alert">
            {photoError}
          </p>
        )}
      </div>

      <button
        type="submit"
        className="primary"
        disabled={saving || preparingPhoto || !photo || Boolean(errors.identifier)}
        aria-describedby={photo ? undefined : 'photo-hint'}
      >
        {saving ? 'Zapisywanie…' : 'Zapisz ważenie'}
      </button>
    </form>
  )
}
