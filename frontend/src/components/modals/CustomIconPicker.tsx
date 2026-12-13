import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Upload } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { mediaApi } from '@/api/client'
import { IconImage } from '@/components/ui/IconImage'
import { URL_ICON_PREFIX, isUrlIconKey, urlIconKey, urlIconSrc } from '@/utils/nodeIcons'
import { useLocale } from '@/lib/locale'
import { propertiesMessages } from '@/i18n/properties'

const STANDALONE = import.meta.env.VITE_STANDALONE === 'true'
const ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml'

interface CustomIconPickerProps {
  value?: string
  onSelect: (key: string) => void
  /** Offer uploading a file. Full mode only (ADR-001): standalone has no backend. */
  allowUpload?: boolean
}

/**
 * Custom icon tab: paste any image link (selfh.st, Simple Icons, a LAN server…)
 * or, in full mode, upload a file to the media store. Stored as `url:<link>`.
 */
export function CustomIconPicker({ value, onSelect, allowUpload = !STANDALONE }: CustomIconPickerProps) {
  const locale = useLocale()
  const t = propertiesMessages[locale]
  const current = isUrlIconKey(value) ? value!.slice(URL_ICON_PREFIX.length) : ''
  const [draft, setDraft] = useState(current)
  const [invalid, setInvalid] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const apply = () => {
    const key = urlIconKey(draft)
    if (!key) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    onSelect(key)
  }

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    try {
      const { url } = await mediaApi.upload(file)
      const key = urlIconKey(url)
      if (!key) throw new Error('unexpected upload URL')
      setDraft(url)
      setInvalid(false)
      onSelect(key)
    } catch {
      toast.error(t.uploadFailed)
    } finally {
      setUploading(false)
    }
  }

  const previewSrc = value && isUrlIconKey(value) ? urlIconSrc(value) : null

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1.5">
        <Input
          type="url"
          value={draft}
          onChange={(e) => { setDraft(e.target.value); setInvalid(false) }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply() } }}
          placeholder="https://cdn.jsdelivr.net/gh/selfhst/icons/svg/…"
          className="bg-background border-border text-xs h-7 flex-1 min-w-0"
          aria-label={t.customUrlLabel}
          aria-invalid={invalid ? true : undefined}
        />
        <Button type="button" size="sm" variant="secondary" className="h-7 text-xs cursor-pointer" onClick={apply}>
          {t.useLink}
        </Button>
      </div>
      {invalid && <div className="text-[10px] text-destructive" role="alert">{t.urlRequired}</div>}

      {allowUpload && (
        <>
          <input ref={fileRef} type="file" accept={ACCEPT} className="hidden" onChange={handleFile} aria-label={t.customFileLabel} />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-7 text-xs cursor-pointer gap-1.5"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={12} />
            {uploading ? t.uploading : t.uploadImage}
          </Button>
        </>
      )}

      <div className="flex items-center gap-2 text-[10px] text-muted-foreground/60">
        {previewSrc && (
          <span className="flex items-center justify-center w-7 h-7 rounded-md border border-primary bg-primary/10 shrink-0">
            <IconImage src={previewSrc} alt={t.customPreview} size={20} fallback={<span className="text-destructive">!</span>} />
          </span>
        )}
        <span>
          {t.formats}{allowUpload ? '' : ` ${t.uploadBackendHint}`}
        </span>
      </div>
    </div>
  )
}
