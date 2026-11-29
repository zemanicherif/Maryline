import { useId, useRef, useState } from 'react'
import { ChevronIcon, PlusIcon, TrashIcon } from './Icons'
import {
  BOUTIQUE_COLOR_PRESETS,
  guessColorHex,
  syncColorsToVariants,
} from '../lib/product-photos'

function compressImageFile(file, maxDimension = 1000, quality = 0.84) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'))
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : ''
      if (!rawDataUrl) {
        reject(new Error('Image vide.'))
        return
      }
      const img = new Image()
      img.onload = () => {
        try {
          const width = img.naturalWidth || img.width || 800
          const height = img.naturalHeight || img.height || 600
          const scale = Math.min(1, maxDimension / Math.max(width, height))
          const targetWidth = Math.max(1, Math.round(width * scale))
          const targetHeight = Math.max(1, Math.round(height * scale))

          const canvas = document.createElement('canvas')
          canvas.width = targetWidth
          canvas.height = targetHeight
          const ctx = canvas.getContext('2d')
          if (!ctx) {
            resolve(rawDataUrl)
            return
          }
          ctx.drawImage(img, 0, 0, targetWidth, targetHeight)
          const compressed = canvas.toDataURL('image/jpeg', quality)
          resolve(compressed || rawDataUrl)
        } catch {
          resolve(rawDataUrl)
        }
      }
      img.onerror = () => reject(new Error('Format d’image non reconnu.'))
      img.src = rawDataUrl
    }
    reader.readAsDataURL(file)
  })
}

export default function ProductPhotoManager({
  photos = [],
  onChange,
  variants = '',
  onVariantsChange,
}) {
  const fileInputId = useId()
  const fileInputRef = useRef(null)
  const [urlInput, setUrlInput] = useState('')
  const [urlColorInput, setUrlColorInput] = useState('')
  const [dragging, setDragging] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [uploadError, setUploadError] = useState('')

  function commitPhotos(nextPhotos) {
    onChange?.(nextPhotos)
    if (onVariantsChange) {
      onVariantsChange(syncColorsToVariants(variants, nextPhotos))
    }
  }

  function makePhotoEntry({ url = '', colorName = '', colorHex = '' }, indexOffset = 0) {
    const preset = BOUTIQUE_COLOR_PRESETS[(photos.length + indexOffset) % BOUTIQUE_COLOR_PRESETS.length]
    const resolvedName = String(colorName || '').trim() || preset.name
    const resolvedHex = colorHex || guessColorHex(resolvedName, preset.hex)
    return {
      id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      url: String(url || '').trim(),
      colorName: resolvedName,
      colorHex: resolvedHex,
    }
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f && f.type.startsWith('image/'))
    if (files.length === 0) {
      setUploadError('Sélectionnez au moins un fichier image (JPG, PNG, WEBP).')
      return
    }
    setUploadError('')
    setProcessing(true)
    try {
      const compressedUrls = await Promise.all(files.map((file) => compressImageFile(file)))
      const newEntries = compressedUrls.map((dataUrl, idx) => {
        const baseName = files[idx]?.name?.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim()
        const guessedHex = guessColorHex(baseName, '')
        return makePhotoEntry(
          {
            url: dataUrl,
            colorName: guessedHex ? baseName : '',
            colorHex: guessedHex || '',
          },
          idx
        )
      })
      commitPhotos([...photos, ...newEntries])
    } catch (err) {
      setUploadError(err?.message || 'Erreur lors de l’import des photos.')
    } finally {
      setProcessing(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  function handleAddByUrl() {
    const cleanUrl = urlInput.trim()
    if (!cleanUrl) return
    setUploadError('')
    const entry = makePhotoEntry({
      url: cleanUrl,
      colorName: urlColorInput.trim(),
    })
    commitPhotos([...photos, entry])
    setUrlInput('')
    setUrlColorInput('')
  }

  function handleAddStudioSwatch() {
    setUploadError('')
    const entry = makePhotoEntry({
      url: '',
      colorName: urlColorInput.trim(),
    })
    commitPhotos([...photos, entry])
    setUrlColorInput('')
  }

  function updatePhotoField(id, patch) {
    const nextPhotos = photos.map((item) => {
      if (item.id !== id) return item
      const updated = { ...item, ...patch }
      if (Object.prototype.hasOwnProperty.call(patch, 'colorName') && !patch.colorHex) {
        const guessed = guessColorHex(patch.colorName, '')
        if (guessed) updated.colorHex = guessed
      }
      return updated
    })
    commitPhotos(nextPhotos)
  }

  async function replaceSlotImage(id, file) {
    if (!file || !file.type.startsWith('image/')) return
    setProcessing(true)
    setUploadError('')
    try {
      const dataUrl = await compressImageFile(file)
      updatePhotoField(id, { url: dataUrl })
    } catch (err) {
      setUploadError(err?.message || 'Impossible de remplacer la photo.')
    } finally {
      setProcessing(false)
    }
  }

  function movePhoto(index, delta) {
    const target = index + delta
    if (target < 0 || target >= photos.length) return
    const next = [...photos]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    commitPhotos(next)
  }

  function removePhoto(id) {
    commitPhotos(photos.filter((item) => item.id !== id))
  }

  return (
    <section
      className="space-y-3 pt-2 border-t border-emerald-950/[0.08]"
      aria-label="Photos et coloris du modèle"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-semibold text-slate-900">
            Galerie photos & coloris ({photos.length})
          </h3>
          <p className="text-[11.5px] text-slate-500">
            Ajoutez autant de photos que nécessaire et ajustez la couleur de chaque vue en même temps.
          </p>
        </div>
      </div>

      {/* Multi-file Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          handleFiles(e.dataTransfer?.files)
        }}
        className={`rounded-xl border border-dashed p-3.5 text-center transition-colors ${
          dragging
            ? 'border-emerald-600 bg-emerald-50/70'
            : 'border-slate-300/90 bg-white/45 hover:bg-white/65'
        }`}
      >
        <input
          id={fileInputId}
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <div className="text-left">
            <div className="text-[12.5px] font-medium text-slate-800">
              {processing ? 'Optimisation des photos…' : 'Importer plusieurs photos (téléphone ou PC)'}
            </div>
            <div className="text-[11px] text-slate-500">
              Défilement automatique activé dès 2 photos sur la fiche catalogue.
            </div>
          </div>
          <label
            htmlFor={fileInputId}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>Ajouter des photos</span>
          </label>
        </div>
      </div>

      {/* Add by URL or Studio Swatch */}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px_auto] gap-2">
        <input
          type="url"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="Coller un lien image (https://... ou /assets/...)"
          aria-label="Lien image du produit"
          className="h-9 px-3 rounded-lg liquid-glass-input text-[12.5px] outline-none"
        />
        <input
          type="text"
          value={urlColorInput}
          onChange={(e) => setUrlColorInput(e.target.value)}
          placeholder="Couleur (ex. Écru)"
          aria-label="Nom de la couleur pour la nouvelle photo"
          className="h-9 px-3 rounded-lg liquid-glass-input text-[12.5px] outline-none"
        />
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleAddByUrl}
            disabled={!urlInput.trim()}
            className="h-9 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800 hover:bg-white disabled:opacity-45 whitespace-nowrap"
          >
            + Lien
          </button>
          <button
            type="button"
            onClick={handleAddStudioSwatch}
            className="h-9 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-emerald-800 hover:bg-white whitespace-nowrap"
          >
            + Teinte
          </button>
        </div>
      </div>

      {uploadError && (
        <p role="alert" className="text-[12px] text-red-600 font-medium">
          {uploadError}
        </p>
      )}

      {/* Photo & Color List */}
      {photos.length === 0 ? (
        <div className="rounded-xl bg-white/40 border border-slate-900/[0.06] p-3 text-[12px] text-slate-500 text-center">
          Aucune photo configurée pour le moment. Importez une image ou ajoutez une teinte ci-dessus.
        </div>
      ) : (
        <div className="space-y-2 max-h-64 overflow-y-auto pr-1 accordee-scroll">
          {photos.map((photo, idx) => (
            <div
              key={photo.id}
              className="rounded-xl bg-white/70 border border-slate-900/[0.08] p-2.5 flex flex-col sm:flex-row sm:items-center gap-3"
            >
              {/* Thumbnail + Replace */}
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="relative w-20 aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                  {photo.url ? (
                    <img
                      src={photo.url}
                      alt={photo.colorName || `Photo ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center text-[10px] font-medium text-slate-700"
                      style={{ backgroundColor: `${photo.colorHex || '#E5E7EB'}55` }}
                    >
                      Studio
                    </div>
                  )}
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/65 text-white text-[10px] font-mono-num leading-none">
                    #{idx + 1}
                  </span>
                </div>

                <label className="text-[11px] font-medium text-emerald-700 hover:text-emerald-900 cursor-pointer underline sm:hidden">
                  Changer photo
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => replaceSlotImage(photo.id, e.target.files?.[0])}
                  />
                </label>
              </div>

              {/* Color Controls */}
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={photo.colorHex || '#D6C3A5'}
                    onChange={(e) => updatePhotoField(photo.id, { colorHex: e.target.value })}
                    aria-label={`Nuance couleur photo ${idx + 1}`}
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white p-0.5 cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={photo.colorName}
                    onChange={(e) => updatePhotoField(photo.id, { colorName: e.target.value })}
                    placeholder="Nom du coloris (ex. Bleu glacier)"
                    aria-label={`Nom couleur photo ${idx + 1}`}
                    className="flex-1 min-w-0 h-8 px-2.5 rounded-lg liquid-glass-input text-[12.5px] outline-none"
                  />
                  <label className="hidden sm:inline-flex items-center h-8 px-2.5 rounded-lg liquid-glass-pill text-[11px] font-medium text-slate-700 hover:bg-white cursor-pointer whitespace-nowrap shrink-0">
                    Photo
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => replaceSlotImage(photo.id, e.target.files?.[0])}
                    />
                  </label>
                </div>

                {/* Quick boutique color presets */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {BOUTIQUE_COLOR_PRESETS.slice(0, 10).map((preset) => {
                    const active =
                      photo.colorName?.toLocaleLowerCase('fr') === preset.name.toLocaleLowerCase('fr')
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        title={preset.name}
                        aria-label={`Appliquer coloris ${preset.name} à la photo ${idx + 1}`}
                        onClick={() =>
                          updatePhotoField(photo.id, {
                            colorName: preset.name,
                            colorHex: preset.hex,
                          })
                        }
                        className={`w-4 h-4 rounded-full border transition-transform ${
                          active
                            ? 'border-slate-900 ring-2 ring-emerald-500/40 scale-110'
                            : 'border-slate-300 hover:scale-110'
                        }`}
                        style={{ backgroundColor: preset.hex }}
                      />
                    )
                  })}
                </div>
              </div>

              {/* Reorder & Delete */}
              <div className="flex items-center justify-end gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => movePhoto(idx, -1)}
                  disabled={idx === 0}
                  aria-label={`Monter photo ${idx + 1}`}
                  className="w-8 h-8 rounded-lg liquid-glass-pill text-slate-600 hover:bg-white disabled:opacity-35 flex items-center justify-center"
                >
                  <ChevronIcon direction="left" className="w-3.5 h-3.5 rotate-90" />
                </button>
                <button
                  type="button"
                  onClick={() => movePhoto(idx, 1)}
                  disabled={idx === photos.length - 1}
                  aria-label={`Descendre photo ${idx + 1}`}
                  className="w-8 h-8 rounded-lg liquid-glass-pill text-slate-600 hover:bg-white disabled:opacity-35 flex items-center justify-center"
                >
                  <ChevronIcon direction="right" className="w-3.5 h-3.5 rotate-90" />
                </button>
                <button
                  type="button"
                  onClick={() => removePhoto(photo.id)}
                  aria-label={`Supprimer photo ${idx + 1}`}
                  className="w-8 h-8 rounded-lg liquid-glass-pill text-slate-400 hover:text-red-600 flex items-center justify-center"
                >
                  <TrashIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
