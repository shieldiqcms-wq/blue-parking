import { useState, type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Button, Modal } from '@/components/ui'

/** نافذة تأكيد قبل إجراء لا يُراد تنفيذه بالخطأ (مثل إلغاء اشتراك) */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'تراجع',
  confirmDisabled = false,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  message: ReactNode
  confirmLabel: string
  cancelLabel?: string
  /** حتى يختار المستخدم ما يلزم داخل الرسالة */
  confirmDisabled?: boolean
  onConfirm: () => Promise<void> | void
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)

  const confirm = async () => {
    setBusy(true)
    try {
      await onConfirm()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant="danger" onClick={() => void confirm()} loading={busy} disabled={confirmDisabled}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rose-50 text-rose-600">
          <AlertTriangle className="h-5 w-5" aria-hidden />
        </span>
        <div className="text-sm leading-7 text-slate-700">{message}</div>
      </div>
    </Modal>
  )
}
