-- ============================================================================
-- Blue Parking — 0010 : صورة السيارة عند الدخول (تُحفظ يوماً واحداً)
-- ----------------------------------------------------------------------------
-- يضيف — دون تعديل أو حذف أي بيانات موجودة:
--   1) حقلين على عمليات الوقوف: مسار الصورة ووقت التقاطها
--   2) مخزن صور خاص (car-photos) — للمالك فقط، غير عام
--   3) دالة لربط الصورة بالعملية، ودالة تمسح المسار بعد انتهاء صلاحيته
--
-- الحذف بعد يوم: التطبيق يحذف ملفات الصور الأقدم من 24 ساعة من المخزن
-- عند فتحه، ثم يستدعي clear_expired_session_photos() لمسح المسار من
-- العملية. العملية نفسها وكل بياناتها المالية تبقى كما هي — تُحذف الصورة فقط.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. حقول الصورة
-- ----------------------------------------------------------------------------
alter table public.parking_sessions
  add column if not exists photo_path     text,
  add column if not exists photo_taken_at timestamptz;

comment on column public.parking_sessions.photo_path is
  'مسار صورة السيارة في مخزن car-photos. تُحذف الصورة بعد 24 ساعة ويُمسح المسار.';

-- ----------------------------------------------------------------------------
-- 2. المخزن — خاص، صور فقط، حتى 2 ميغابايت للصورة
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('car-photos', 'car-photos', false, 2097152,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public             = false,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "car_photos_owner_select" on storage.objects;
create policy "car_photos_owner_select"
  on storage.objects for select to authenticated
  using (bucket_id = 'car-photos' and public.is_owner());

drop policy if exists "car_photos_owner_insert" on storage.objects;
create policy "car_photos_owner_insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'car-photos' and public.is_owner());

drop policy if exists "car_photos_owner_update" on storage.objects;
create policy "car_photos_owner_update"
  on storage.objects for update to authenticated
  using (bucket_id = 'car-photos' and public.is_owner())
  with check (bucket_id = 'car-photos' and public.is_owner());

drop policy if exists "car_photos_owner_delete" on storage.objects;
create policy "car_photos_owner_delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'car-photos' and public.is_owner());

-- ----------------------------------------------------------------------------
-- 3. ربط الصورة بالعملية
-- ----------------------------------------------------------------------------
create or replace function public.set_session_photo(
  p_session_id uuid,
  p_path       text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.parking_sessions%rowtype;
begin
  perform public.assert_owner();

  -- المسار يجب أن يخص هذه العملية: <تاريخ>/<معرّف العملية>.jpg
  if p_path is null or position(p_session_id::text in p_path) = 0 then
    raise exception 'مسار الصورة غير صالح';
  end if;

  update public.parking_sessions
  set photo_path = p_path,
      photo_taken_at = now()
  where id = p_session_id
  returning * into v_session;

  if not found then
    raise exception 'العملية غير موجودة';
  end if;

  return jsonb_build_object('session_id', v_session.id, 'photo_path', v_session.photo_path);
end;
$$;

grant execute on function public.set_session_photo(uuid, text) to authenticated;

-- مسح مسار الصور الأقدم من 24 ساعة (الملفات نفسها يحذفها التطبيق من المخزن)
create or replace function public.clear_expired_session_photos()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  perform public.assert_owner();

  update public.parking_sessions
  set photo_path = null
  where photo_path is not null
    and photo_taken_at < now() - interval '24 hours';

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

grant execute on function public.clear_expired_session_photos() to authenticated;

-- ----------------------------------------------------------------------------
-- 4. السيارات الموجودة — مع الصورة (أعمدة مضافة في النهاية)
-- ----------------------------------------------------------------------------
create or replace view public.current_cars_inside
with (security_invoker = true)
as
select
  s.id            as session_id,
  v.id            as vehicle_id,
  v.plate_number,
  v.plate_normalized,
  v.owner_name,
  v.phone,
  s.session_type,
  s.entry_time,
  s.notes,
  sub.end_date    as subscription_end_date,
  s.prepaid_amount,
  s.prepaid_method,
  s.prepaid_at,
  asub.id         as active_subscription_id,
  asub.end_date   as active_subscription_end,
  (select count(*) from public.session_adjustments a where a.session_id = s.id)::int
                  as adjustments_count,
  s.photo_path,
  s.photo_taken_at
from public.parking_sessions s
join public.vehicles v on v.id = s.vehicle_id
left join public.subscriptions sub on sub.id = s.subscription_id
left join lateral public.active_subscription_for(v.id) asub on true
where s.exit_time is null;

revoke all on public.current_cars_inside from anon;
grant select on public.current_cars_inside to authenticated;

-- ============================================================================
-- 5. تشديد الصلاحيات (كما في 0008): لا شيء متاح للدور المجهول
-- ============================================================================
revoke execute on all functions in schema public from public;
revoke execute on all functions in schema public from anon;
