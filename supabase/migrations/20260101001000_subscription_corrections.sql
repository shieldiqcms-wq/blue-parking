-- ============================================================================
-- Blue Parking — 0011 : قيود تصحيح على دفعات الاشتراكات
-- ----------------------------------------------------------------------------
-- نفس مبدأ payments (0009): الدفعة المسجّلة بالخطأ لا تُحذف، بل يُضاف قيد
-- عكسي سالب بتاريخها نفسه، فتصحّ كل التقارير لأنها تجمع amount.
-- إضافات فقط — لا يغيّر أي دفعة موجودة.
-- ============================================================================
alter table public.subscription_payments
  add column if not exists kind              text not null default 'payment',
  add column if not exists correction_reason text;

alter table public.subscription_payments drop constraint if exists sub_payments_amount_valid;
alter table public.subscription_payments
  add constraint sub_payments_amount_valid check (
    (kind = 'payment' and amount > 0 and amount <= 99999.99)
    or (kind = 'correction' and amount <> 0 and abs(amount) <= 99999.99)
  );

alter table public.subscription_payments drop constraint if exists sub_payments_kind_valid;
alter table public.subscription_payments
  add constraint sub_payments_kind_valid check (kind in ('payment', 'correction'));
