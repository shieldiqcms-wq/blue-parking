import { supabase } from '@/lib/supabase'
import { AppError, toArabicError } from '@/lib/errors'
import { ammanToday } from '@/lib/format'

/**
 * صورة السيارة عند الدخول — تُحفظ في مخزن خاص (car-photos) لمدة يوم واحد.
 *
 * المسار: <تاريخ الدخول>/<معرّف العملية>.jpg
 * الحذف: عند فتح التطبيق تُحذف كل صورة أقدم من 24 ساعة (cleanupExpiredPhotos).
 * الصورة فقط تُحذف — العملية وبياناتها المالية تبقى كما هي.
 */

const BUCKET = 'car-photos'
const MAX_SIDE = 1280
const QUALITY = 0.72
const TTL_MS = 24 * 60 * 60 * 1000

type ImageSource = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement

function sourceSize(src: ImageSource): { w: number; h: number } {
  if (src instanceof HTMLVideoElement) return { w: src.videoWidth, h: src.videoHeight }
  if (src instanceof HTMLImageElement) return { w: src.naturalWidth, h: src.naturalHeight }
  return { w: src.width, h: src.height }
}

/** يصغّر الصورة إلى 1280 بكسل كحد أقصى ويضغطها JPEG (~100–250 كيلوبايت) */
export async function compressImage(src: ImageSource): Promise<Blob | null> {
  const { w, h } = sourceSize(src)
  if (!w || !h) return null

  const scale = Math.min(1, MAX_SIDE / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height)

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', QUALITY))
}

/** يضغط ملف صورة اختاره المستخدم */
export async function compressFile(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new AppError('تعذّر فتح الصورة'))
      img.src = url
    })
    return await compressImage(img)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** يرفع صورة الدخول ويربطها بالعملية */
export async function uploadSessionPhoto(sessionId: string, photo: Blob): Promise<string> {
  const path = `${ammanToday()}/${sessionId}.jpg`

  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(path, photo, { contentType: 'image/jpeg', upsert: true })
  if (upErr) throw new AppError(toArabicError(upErr))

  const { error } = await supabase.rpc('set_session_photo', {
    p_session_id: sessionId,
    p_path: path,
  })
  if (error) throw new AppError(toArabicError(error))
  return path
}

/** رابط مؤقت (10 دقائق) لعرض الصورة — null إن حُذفت */
export async function getPhotoUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 600)
  if (error || !data) return null
  return data.signedUrl
}

let cleaned = false

/**
 * يحذف الصور الأقدم من 24 ساعة. يعمل مرة واحدة عند فتح التطبيق،
 * وأي خطأ فيه يُتجاهل — لا يجب أن يعطّل العمل اليومي.
 */
export async function cleanupExpiredPhotos(): Promise<void> {
  if (cleaned) return
  cleaned = true

  try {
    const today = ammanToday()
    const { data: folders } = await supabase.storage.from(BUCKET).list('', { limit: 1000 })

    for (const folder of folders ?? []) {
      // المجلدات بأسماء تواريخ؛ مجلد اليوم لا يحوي ما هو أقدم من 24 ساعة
      if (!/^\d{4}-\d{2}-\d{2}$/.test(folder.name) || folder.name >= today) continue

      const { data: files } = await supabase.storage
        .from(BUCKET)
        .list(folder.name, { limit: 1000 })

      const expired = (files ?? [])
        .filter((f) => {
          const created = Date.parse(f.created_at ?? '')
          return Number.isNaN(created) || Date.now() - created > TTL_MS
        })
        .map((f) => `${folder.name}/${f.name}`)

      if (expired.length > 0) {
        await supabase.storage.from(BUCKET).remove(expired)
      }
    }

    await supabase.rpc('clear_expired_session_photos')
  } catch {
    // تنظيف ثانوي — يُعاد في المرة القادمة
    cleaned = false
  }
}
