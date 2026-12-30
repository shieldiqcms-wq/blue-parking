import { AlertTriangle } from 'lucide-react'
import { formatDate, formatMoney } from '@/lib/format'
import { CURRENCY } from '@/lib/env'
import type { SubscriptionRow } from '@/types/database'

/** تنبيه قبل تسجيل اشتراك آخر لسيارة لها اشتراك ساري أو قادم */
export function ExistingSubscriptionWarning({
  rows,
  confirmed,
  onConfirmedChange,
}: {
  rows: SubscriptionRow[]
  confirmed: boolean
  onConfirmedChange: (confirmed: boolean) => void
}) {
  if (rows.length === 0) return null

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border-2 border-amber-300 bg-amber-50 p-3" role="alert">
      <p className="flex items-center gap-2 text-sm font-bold text-amber-900">
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" aria-hidden />
        هذه السيارة لها اشتراك مسجّل بالفعل
      </p>
      <ul className="flex flex-col gap-1.5">
        {rows.map((r) => (
          <li key={r.id} className="rounded-lg bg-white px-3 py-2 text-xs text-slate-700 ring-1 ring-amber-100">
            <b>{r.computed_status === 'upcoming' ? 'لم يبدأ بعد' : 'ساري الآن'}</b> — من{' '}
            {formatDate(r.start_date)} إلى {formatDate(r.end_date)} · المدفوع{' '}
            <span className="num font-semibold">{formatMoney(r.paid_amount)}</span> {CURRENCY}
          </li>
        ))}
      </ul>
      <label className="flex items-start gap-2 text-sm text-amber-900">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => onConfirmedChange(e.target.checked)}
          className="mt-1 h-4 w-4"
        />
        أريد تسجيل اشتراك إضافي ودفعة جديدة لهذه السيارة
      </label>
    </div>
  )
}
