-- ============================================================================
-- Blue Parking — تصحيح اشتراك سُجّل ودُفع أكثر من مرة بالخطأ
-- ----------------------------------------------------------------------------
-- لا يحذف شيئاً: يضيف قيداً عكسياً لكل دفعة مكررة بتاريخها نفسه.
-- لا يعدّل إلا إذا وجد بالضبط المجموع المسجّل المتوقع (30) — وإلا يتوقف
-- ويعرض الموجود. آمن للتشغيل مرتين.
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

do $$
declare
  -- ⬇️⬇️⬇️  الإعدادات  ⬇️⬇️⬇️
  c_plate    constant text          := '20-70736';
  c_recorded constant numeric(10,2) := 30.00;  -- المسجّل الآن بالخطأ
  c_correct  constant numeric(10,2) := 10.00;  -- المدفوع فعلاً
  -- ⬆️⬆️⬆️  لا تعدّل شيئاً تحت هذا السطر  ⬆️⬆️⬆️

  c_reason constant text := 'اشتراك سُجّل أكثر من مرة بالخطأ';
  v_vehicle uuid;
  v_keep    public.subscriptions%rowtype;
  v_count   int;
  v_ids     uuid[];
  v_total   numeric(10,2);
  v_kept    numeric(10,2);
  v_first   public.subscription_payments%rowtype;
begin
  perform set_config('bp.plate', c_plate, false);

  select id into v_vehicle from public.vehicles
  where plate_normalized = public.normalize_plate(c_plate);
  if v_vehicle is null then
    perform set_config('bp.result', 'لم يتغير شيء: السيارة غير موجودة', false);
    return;
  end if;

  if exists (
    select 1 from public.subscription_payments p
    join public.subscriptions s on s.id = p.subscription_id
    where s.vehicle_id = v_vehicle and p.kind = 'correction' and p.correction_reason = c_reason
  ) then
    perform set_config('bp.result', 'لم يتغير شيء: صُحّحت هذه السيارة سابقاً', false);
    return;
  end if;

  -- الاشتراك الذي سيبقى: الساري اليوم
  select count(*) into v_count from public.subscriptions
  where vehicle_id = v_vehicle and status = 'active'
    and public.amman_today() between start_date and end_date;
  if v_count <> 1 then
    perform set_config('bp.result',
      'لم يتغير شيء: المتوقع اشتراك ساري واحد، والموجود ' || v_count, false);
    return;
  end if;
  select * into v_keep from public.subscriptions
  where vehicle_id = v_vehicle and status = 'active'
    and public.amman_today() between start_date and end_date
  for update;

  -- المكرر: الاشتراكات الملغاة التي أُنشئت خلال آخر 45 يوماً
  select coalesce(array_agg(id), '{}') into v_ids from public.subscriptions
  where vehicle_id = v_vehicle and status = 'cancelled'
    and created_at > now() - interval '45 days';

  select coalesce(sum(amount), 0) into v_total from public.subscription_payments
  where subscription_id = any(v_ids || v_keep.id);
  if v_total <> c_recorded then
    perform set_config('bp.result',
      'لم يتغير شيء: المتوقع ' || c_recorded || ' والمسجّل ' || v_total || ' — أرسل صورة هذا الجدول', false);
    return;
  end if;

  select coalesce(sum(amount), 0) into v_kept from public.subscription_payments
  where subscription_id = v_keep.id;
  if v_kept not in (0, c_correct) then
    perform set_config('bp.result',
      'لم يتغير شيء: المدفوع على الاشتراك الساري ' || v_kept || ' — أرسل صورة هذا الجدول', false);
    return;
  end if;

  select * into v_first from public.subscription_payments
  where subscription_id = any(v_ids) order by paid_at limit 1;

  -- 1) قيد عكسي لكل دفعة على الاشتراكات الملغاة
  insert into public.subscription_payments
    (subscription_id, amount, payment_method, paid_at, notes, kind, correction_reason, created_by)
  select subscription_id, -amount, payment_method, paid_at, 'تصحيح', 'correction', c_reason, null
  from public.subscription_payments where subscription_id = any(v_ids);

  -- 2) إن كان الاشتراك الساري بلا دفعة: تُنسب إليه الدفعة الحقيقية بتاريخها
  if v_kept = 0 then
    insert into public.subscription_payments
      (subscription_id, amount, payment_method, paid_at, notes, kind, correction_reason, created_by)
    values (v_keep.id, c_correct, v_first.payment_method, v_first.paid_at,
            'منقول من اشتراك ملغى', 'correction', c_reason, null);
  end if;

  update public.subscriptions set monthly_amount = c_correct
  where id = v_keep.id and monthly_amount is null;

  perform set_config('bp.result',
    '✅ تم التصحيح: ' || c_recorded || ' ← ' || c_correct, false);
end $$;

select
  coalesce(nullif(current_setting('bp.result', true), ''), '—') as "النتيجة",
  case when s.status = 'cancelled' then 'ملغى'
       when s.end_date < public.amman_today() then 'منتهي'
       when s.start_date > public.amman_today() then 'لم يبدأ' else 'ساري' end as "الحالة",
  s.start_date as "من", s.end_date as "إلى", s.monthly_amount as "القيمة",
  coalesce(sum(p.amount), 0) as "صافي المدفوع",
  string_agg(p.amount || ' (' || to_char(p.paid_at at time zone 'Asia/Amman', 'DD/MM HH24:MI') || ')',
             ' , ' order by p.created_at) as "الدفعات",
  to_char(s.created_at at time zone 'Asia/Amman', 'DD/MM/YYYY HH24:MI') as "أُنشئ"
from public.subscriptions s
join public.vehicles v on v.id = s.vehicle_id
left join public.subscription_payments p on p.subscription_id = s.id
where v.plate_normalized = public.normalize_plate(current_setting('bp.plate', true))
group by s.id
order by s.created_at;
