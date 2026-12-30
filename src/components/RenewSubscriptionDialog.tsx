import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { CheckCircle2, Clock, SplitSquareHorizontal } from 'lucide-react'
import { useToast } from '@/hooks/useToast'
import {
  createSubscriptionWithPayment,
  listCurrentSubscriptions,
  listSubscriptions,
  subscriptionsKey,
} from '@/services/subscriptions'
import { ExistingSubscriptionWarning } from '@/components/ExistingSubscriptionWarning'
import { toArabicError } from '@/lib/errors'
import { addDays, addMonths, ammanToday, formatDate, formatMoney } from '@/lib/format'
import { displayPlate } from '@/lib/plate'
import { CURRENCY } from '@/lib/env'
import { cx } from '@/lib/cx'
import { Button, Field, Input, Modal, Select } from '@/components/ui'
import type { PaymentMethod, SubscriptionPayMode, SubscriptionRow } from '@/types/database'

const MONTHS = [1, 3, 6, 12]

const PAY_MODES: Array<{ value: SubscriptionPayMode; label: string; icon: ReactNode; active: string }> = [
  {
    value: 'now',
    label: 'كامل الآن',
    icon: <CheckCircle2 className="h-5 w-5" aria-hidden />,
    active: 'border-emerald-500 bg-emerald-50 text-emerald-800',
  },
  {
    value: 'partial',
    label: 'جزء الآن',
    icon: <SplitSquareHorizontal className="h-5 w-5" aria-hidden />,
    active: 'border-amber-500 bg-amber-50 text-amber-800',
  },
  {
    value: 'later',
    label: 'لاحقاً',
    icon: <Clock className="h-5 w-5" aria-hidden />,
    active: 'border-slate-500 bg-slate-100 text-slate-800',
  },
]

/**
 * تجديد / تمديد اشتراك مع خيار الدفع.
 *
 * التجديد يُنشئ فترة اشتراك جديدة تبدأ بعد نهاية آخر فترة للسيارة (أو من
 * اليوم إن كانت منتهية) — والفترة القديمة تبقى كما هي بمدفوعها ومتبقّيها.
 * بهذا يبقى لكل فترة قيمتها ودفعاتها، ويظهر التذكير إن لم تُدفع.
 */
export function RenewSubscriptionDialog({
  row,
  onClose,
  onRenewed,
}: {
  row: SubscriptionRow | null
  onClose: () => void
  onRenewed: () => void
}) {
  const toast = useToast()
  const today = ammanToday()

  const [lastEnd, setLastEnd] = useState<string | null>(null)
  const [months, setMonths] = useState(1)
  const [amount, setAmount] = useState('')
  const [payMode, setPayMode] = useState<SubscriptionPayMode>('now')
  const [paid, setPaid] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  // فترات أخرى سارية أو قادمة غير الفترة التي تُجدَّد — أي أنه جُدّد من قبل
  const [existing, setExisting] = useState<SubscriptionRow[]>([])
  const [acceptedKey, setAcceptedKey] = useState<string | null>(null)

  // آخر نهاية لأي اشتراك غير ملغى لهذه السيارة — حتى لا تتداخل الفترات
  useEffect(() => {
    if (!row) return
    setMonths(1)
    setAmount(row.monthly_amount !== null ? formatMoney(row.monthly_amount) : '')
    setPayMode(row.monthly_amount !== null ? 'now' : 'later')
    setPaid('')
    setMethod('cash')
    setError(null)
    setLastEnd(row.end_date)
    setExisting([])
    setAcceptedKey(null)

    let cancelled = false
    listCurrentSubscriptions({ vehicleIds: [row.vehicle_id] })
      .then((rows) => {
        if (!cancelled) setExisting(rows.filter((r) => r.id !== row.id))
      })
      .catch(() => undefined)

    listSubscriptions({ status: 'all', search: row.plate_number })
      .then((rows) => {
        if (cancelled) return
        const ends = rows
          .filter((r) => r.vehicle_id === row.vehicle_id && r.raw_status === 'active')
          .map((r) => r.end_date)
        if (ends.length) setLastEnd(ends.sort().at(-1) ?? row.end_date)
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
    }
  }, [row])

  const startDate = useMemo(() => {
    const next = lastEnd ? addDays(lastEnd, 1) : today
    return next < today ? today : next
  }, [lastEnd, today])
  const endDate = addDays(addMonths(startDate, months), -1)

  const changeMonths = (m: number) => {
    setMonths(m)
    if (row?.monthly_amount !== null && row?.monthly_amount !== undefined) {
      setAmount(formatMoney(Number(row.monthly_amount) * m))
    }
  }

  const amountValue = amount.trim() === '' ? null : Number(amount)
  const hasAmount = amountValue !== null && !Number.isNaN(amountValue) && amountValue > 0

  useEffect(() => {
    if (!hasAmount) setPayMode('later')
  }, [hasAmount])

  const submit = async () => {
    if (!row) return
    setError(null)

    if (amountValue !== null && (Number.isNaN(amountValue) || amountValue < 0)) {
      setError('قيمة الاشتراك غير صحيحة')
      return
    }

    let paidValue: number | null = null
    if (payMode === 'partial') {
      paidValue = Number(paid)
      if (paid.trim() === '' || Number.isNaN(paidValue) || paidValue <= 0) {
        setError('أدخل المبلغ المدفوع الآن')
        return
      }
      if (hasAmount && paidValue >= (amountValue as number)) {
        setError('المبلغ المدفوع يساوي القيمة أو أكثر — اختر «كامل الآن»')
        return
      }
    }

    setSaving(true)
    try {
      // فحص لحظة الحفظ: يمنع التكرار حتى لو سُجّل اشتراك قبل ثوانٍ
      const current = (
        await listCurrentSubscriptions({ vehicleIds: [row.vehicle_id] })
      ).filter((r) => r.id !== row.id)
      setExisting(current)
      if (current.length > 0 && acceptedKey !== subscriptionsKey(current)) {
        setError('لهذه السيارة اشتراك مسجّل — راجع التنبيه وأكّد إن كنت تريد اشتراكاً إضافياً')
        return
      }

      const result = await createSubscriptionWithPayment({
        vehicleId: row.vehicle_id,
        startDate,
        endDate,
        monthlyAmount: amountValue,
        payMode,
        paidAmount: paidValue,
        paymentMethod: method,
        notes: 'تجديد',
      })
      toast.success(
        `تم التجديد من ${formatDate(startDate)} إلى ${formatDate(endDate)}` +
          (Number(result.balance) > 0
            ? ` — المتبقّي ${formatMoney(result.balance)} ${CURRENCY}`
            : Number(result.paid_amount) > 0
              ? ' — مدفوع بالكامل'
              : ''),
      )
      onRenewed()
    } catch (err) {
      setError(toArabicError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={row !== null}
      onClose={onClose}
      title="تجديد الاشتراك"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            إلغاء
          </Button>
          <Button onClick={() => void submit()} loading={saving}>
            تجديد
          </Button>
        </>
      }
    >
      {row && (
        <div className="flex flex-col gap-4">
          <div className="rounded-xl bg-sand-50 px-3.5 py-3 ring-1 ring-sand-200">
            <p className="num text-lg font-bold text-slate-900">{displayPlate(row.plate_number)}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {row.owner_name || 'بدون اسم'} · الاشتراك الحالي ينتهي{' '}
              <span className="num">{formatDate(lastEnd ?? row.end_date)}</span>
            </p>
          </div>

          <Field label="المدة">
            <div className="grid grid-cols-4 gap-2">
              {MONTHS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => changeMonths(m)}
                  className={cx(
                    'rounded-xl border-2 py-2 text-sm font-bold transition',
                    months === m
                      ? 'border-brand-500 bg-brand-50 text-brand-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                  )}
                >
                  {m === 1 ? 'شهر' : m === 12 ? 'سنة' : `${m} أشهر`}
                </button>
              ))}
            </div>
          </Field>

          <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">
            الفترة الجديدة: من <span className="num font-semibold">{formatDate(startDate)}</span>{' '}
            إلى <span className="num font-semibold">{formatDate(endDate)}</span>
          </p>

          <Field label={`قيمة التجديد (${CURRENCY})`} htmlFor="renew-amount">
            <Input
              id="renew-amount"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.25"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="num text-lg font-bold"
            />
          </Field>

          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold text-slate-700">الدفع</p>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="خيار الدفع">
              {PAY_MODES.map((mode) => {
                const disabled = mode.value !== 'later' && !hasAmount
                return (
                  <button
                    key={mode.value}
                    type="button"
                    role="radio"
                    aria-checked={payMode === mode.value}
                    disabled={disabled}
                    onClick={() => setPayMode(mode.value)}
                    className={cx(
                      'flex flex-col items-center gap-1 rounded-xl border-2 px-2 py-3 text-sm font-bold transition',
                      'disabled:cursor-not-allowed disabled:opacity-40',
                      payMode === mode.value
                        ? mode.active
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                    )}
                  >
                    {mode.icon}
                    {mode.label}
                  </button>
                )
              })}
            </div>
            {payMode === 'later' && (
              <p className="text-xs text-slate-500">
                لا يُقبض شيء الآن — يظهر تذكير كلما دخلت السيارة حتى يُدفع
              </p>
            )}
          </div>

          {payMode !== 'later' && (
            <div className="grid gap-4 sm:grid-cols-2">
              {payMode === 'partial' && (
                <Field
                  label={`المدفوع الآن (${CURRENCY})`}
                  htmlFor="renew-paid"
                  required
                  hint={
                    hasAmount && paid.trim() !== '' && !Number.isNaN(Number(paid))
                      ? `المتبقّي: ${formatMoney(Math.max(0, (amountValue as number) - Number(paid)))} ${CURRENCY}`
                      : undefined
                  }
                >
                  <Input
                    id="renew-paid"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.25"
                    value={paid}
                    onChange={(e) => setPaid(e.target.value)}
                    className="num text-lg font-bold"
                  />
                </Field>
              )}
              <Field label="طريقة الدفع" htmlFor="renew-method">
                <Select
                  id="renew-method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                >
                  <option value="cash">نقداً</option>
                  <option value="transfer">تحويل</option>
                  <option value="other">أخرى</option>
                </Select>
              </Field>
            </div>
          )}

          <ExistingSubscriptionWarning
            rows={existing}
            confirmed={existing.length > 0 && acceptedKey === subscriptionsKey(existing)}
            onConfirmedChange={(ok) => {
              setAcceptedKey(ok ? subscriptionsKey(existing) : null)
              setError(null)
            }}
          />

          {error && (
            <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm font-medium text-rose-700" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </Modal>
  )
}
