-- ============================================================================
-- Blue Parking — 0012 : إلغاء اشتراك سُجّل بالخطأ مع عكس مدفوعه
-- ----------------------------------------------------------------------------
-- لا حذف: لكل دفعة قيد عكسي بتاريخها وطريقتها، فيصحّ تقرير ذلك اليوم.
-- الإلغاء والعكس في معاملة واحدة. التكرار آمن: الصافي صفر فلا يُعكس مجدداً.
-- ============================================================================
create or replace function public.cancel_subscription_reversing_payments(
  p_subscription_id uuid,
  p_reason          text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reversed numeric(10,2);
begin
  perform public.assert_owner();

  perform 1 from public.subscriptions where id = p_subscription_id for update;
  if not found then
    raise exception 'الاشتراك غير موجود';
  end if;

  v_reversed := public.subscription_paid(p_subscription_id);

  insert into public.subscription_payments
    (subscription_id, amount, payment_method, paid_at, notes, kind, correction_reason, created_by)
  select subscription_id, -sum(amount), payment_method, paid_at, 'تصحيح', 'correction',
         coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'أُلغي الاشتراك — سُجّل بالخطأ'),
         auth.uid()
  from public.subscription_payments
  where subscription_id = p_subscription_id
  group by subscription_id, payment_method, paid_at
  having sum(amount) <> 0;

  update public.subscriptions set status = 'cancelled' where id = p_subscription_id;

  return jsonb_build_object('reversed', v_reversed);
end;
$$;

revoke execute on function public.cancel_subscription_reversing_payments(uuid, text) from public, anon;
grant execute on function public.cancel_subscription_reversing_payments(uuid, text) to authenticated;
