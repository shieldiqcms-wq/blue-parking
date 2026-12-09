import { useEffect, useRef, useState } from 'react'
import { Camera, ImageOff, Image as ImageIcon, X } from 'lucide-react'
import { compressFile, getPhotoUrl } from '@/services/photos'
import { Button, Modal } from '@/components/ui'
import { cx } from '@/lib/cx'

/**
 * زر «الصورة» لعرض صورة دخول السيارة المحفوظة (تُحذف بعد 24 ساعة).
 * الرابط مؤقت ويُطلب عند الفتح فقط.
 */
export function CarPhotoButton({
  path,
  label = 'الصورة',
  size = 'sm',
}: {
  path: string | null | undefined
  label?: string
  size?: 'sm' | 'md'
}) {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    if (!open || !path) return
    let cancelled = false
    setUrl(null)
    setMissing(false)
    void getPhotoUrl(path).then((u) => {
      if (cancelled) return
      if (u) setUrl(u)
      else setMissing(true)
    })
    return () => {
      cancelled = true
    }
  }, [open, path])

  if (!path) return null

  return (
    <>
      <Button
        size={size}
        variant="secondary"
        onClick={() => setOpen(true)}
        icon={<ImageIcon className="h-4 w-4" aria-hidden />}
      >
        {label}
      </Button>

      <Modal open={open} onClose={() => setOpen(false)} title="صورة السيارة عند الدخول">
        <div className="flex flex-col items-center gap-2">
          {!url && !missing && <p className="py-10 text-sm text-slate-500">جارٍ التحميل…</p>}
          {missing && (
            <p className="flex flex-col items-center gap-2 py-10 text-sm text-slate-500">
              <ImageOff className="h-8 w-8 text-slate-300" aria-hidden />
              الصورة غير متاحة — تُحذف الصور تلقائياً بعد يوم
            </p>
          )}
          {url && (
            <img
              src={url}
              alt="صورة السيارة"
              className="max-h-[70vh] w-full rounded-xl object-contain"
              onError={() => setMissing(true)}
            />
          )}
          <p className="text-xs text-slate-400">تُحذف الصورة تلقائياً بعد 24 ساعة من التقاطها</p>
        </div>
      </Modal>
    </>
  )
}

/**
 * إرفاق صورة للسيارة عند الدخول — من الكاميرا مباشرة أو من الصور.
 * تُرفع بعد تأكيد الدخول، وتُحذف بعد يوم.
 */
export function CarPhotoPicker({
  photo,
  onChange,
}: {
  photo: Blob | null
  onChange: (photo: Blob | null) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!photo) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  const pick = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      onChange(await compressFile(file))
    } catch {
      onChange(null)
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 p-3">
      {preview ? (
        <div className="relative">
          <img src={preview} alt="صورة السيارة" className="h-16 w-24 rounded-lg object-cover" />
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label="إزالة الصورة"
            className="absolute -end-2 -top-2 rounded-full bg-white p-0.5 text-slate-500 shadow ring-1 ring-slate-200"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ) : (
        <div className="grid h-16 w-24 place-items-center rounded-lg bg-slate-50 text-slate-300">
          <Camera className="h-6 w-6" aria-hidden />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-sm font-semibold text-slate-700">
          صورة السيارة <span className="font-normal text-slate-400">— اختياري</span>
        </p>
        <p className="text-xs text-slate-500">تُحفظ يوماً واحداً ثم تُحذف تلقائياً</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => void pick(e.target.files?.[0])}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className={cx(
            'self-start text-sm font-semibold text-brand-700 hover:underline',
            busy && 'opacity-50',
          )}
        >
          {busy ? 'جارٍ التجهيز…' : preview ? 'تغيير الصورة' : 'التقاط صورة'}
        </button>
      </div>
    </div>
  )
}
