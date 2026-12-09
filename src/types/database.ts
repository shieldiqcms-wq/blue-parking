/**
 * أنواع البيانات المطابقة لمخطط قاعدة البيانات في Supabase.
 * المصدر: supabase/migrations/*.sql
 */

export type SessionType = 'one_time' | 'monthly'
export type PaymentStatus = 'not_required' | 'unpaid' | 'paid' | 'waived'
export type PaymentMethod = 'cash' | 'transfer' | 'other'
export type SubscriptionStatus = 'active' | 'cancelled'
export type ComputedSubscriptionStatus =
  | 'active'
  | 'expired'
  | 'upcoming'
  | 'cancelled'
export type UserRole = 'owner' | 'staff' | 'pending'
export type RoundingMode = 'ceil_hour' | 'exact_minutes'

export interface Profile {
  id: string
  full_name: string
  role: UserRole
  created_at: string
  updated_at: string
}

export interface Vehicle {
  id: string
  plate_number: string
  plate_normalized: string
  owner_name: string | null
  phone: string | null
  vehicle_type: string | null
  notes: string | null
  is_active: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface Subscription {
  id: string
  vehicle_id: string
  start_date: string
  end_date: string
  status: SubscriptionStatus
  monthly_amount: number | null
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface SubscriptionRow {
  id: string
  vehicle_id: string
  plate_number: string
  plate_normalized: string
  owner_name: string | null
  phone: string | null
  start_date: string
  end_date: string
  monthly_amount: number | null
  notes: string | null
  raw_status: SubscriptionStatus
  computed_status: ComputedSubscriptionStatus
  days_left: number
  /** مجموع ما دُفع من الاشتراك */
  paid_amount: number
  /** قيمة الاشتراك ناقص المدفوع */
  balance: number
  payment_state: SubscriptionPaymentState
  last_paid_at: string | null
  created_at: string
}

/** دفعة على اشتراك — من العرض subscription_payment_details */
export interface SubscriptionPaymentDetail {
  id: string
  subscription_id: string
  amount: number
  payment_method: PaymentMethod
  paid_at: string
  /** تاريخ القبض بتوقيت الأردن */
  business_date: string
  notes: string | null
  vehicle_id: string
  subscription_amount: number | null
  start_date: string
  end_date: string
  plate_number: string
  owner_name: string | null
}

/** حالة دفع الاشتراك */
export type SubscriptionPaymentState = 'paid' | 'partial' | 'unpaid' | 'no_amount'

/** خيار الدفع عند إنشاء الاشتراك */
export type SubscriptionPayMode = 'now' | 'partial' | 'later'

export interface ParkingSession {
  id: string
  vehicle_id: string
  session_type: SessionType
  entry_time: string
  exit_time: string | null
  pricing_rule_id: string | null
  subscription_id: string | null
  amount_due: number
  /** ما دُفع من رسوم الوقوف لحظة الدخول */
  prepaid_amount: number
  prepaid_at: string | null
  prepaid_method: PaymentMethod | null
  /** المبلغ المحصّل فعلاً — null قبل الخروج أو إن كان غير مدفوع */
  amount_collected: number | null
  /** amount_collected − amount_due (سالب = خصم) */
  adjustment: number
  discount_reason: string | null
  payment_status: PaymentStatus
  payment_method: PaymentMethod | null
  notes: string | null
  /** صورة الدخول — تُحذف بعد 24 ساعة */
  photo_path?: string | null
  photo_taken_at?: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface CarInside {
  session_id: string
  vehicle_id: string
  plate_number: string
  plate_normalized: string
  owner_name: string | null
  phone: string | null
  session_type: SessionType
  entry_time: string
  notes: string | null
  subscription_end_date: string | null
  /** ما دُفع قبل الخروج (عند الدخول أو أثناء الوقوف) */
  prepaid_amount: number
  prepaid_method: PaymentMethod | null
  prepaid_at: string | null
  /** اشتراك ساري اليوم — قد يكون أُنشئ بعد دخول السيارة */
  active_subscription_id: string | null
  active_subscription_end: string | null
  adjustments_count: number
  /** صورة الدخول — تُحذف بعد 24 ساعة */
  photo_path: string | null
  photo_taken_at: string | null
}

export type SessionAdjustmentAction =
  | 'collect'
  | 'correct_payment'
  | 'convert_to_subscription'
  | 'auto_fix'

/** سطر في سجل تعديلات العملية */
export interface SessionAdjustment {
  id: string
  session_id: string
  action: SessionAdjustmentAction
  before_state: Record<string, unknown>
  after_state: Record<string, unknown>
  amount_change: number
  reason: string | null
  created_at: string
}

/** ماذا يحدث للمبلغ المسجّل عند تحويل الدخول إلى اشتراك */
export type PrepaidAction = 'void' | 'to_subscription'

export interface SessionDetail {
  id: string
  plate_number: string
  owner_name: string | null
  phone: string | null
  session_type: SessionType
  entry_time: string
  exit_time: string | null
  business_date: string
  /** تاريخ الدخول بتوقيت الأردن — لتجميع السيارات حسب يوم دخولها */
  entry_date: string
  duration_minutes: number | null
  amount_due: number
  amount_collected: number | null
  prepaid_amount: number
  adjustment: number
  discount_reason: string | null
  payment_status: PaymentStatus
  payment_method: PaymentMethod | null
  notes: string | null
  vehicle_id: string
  subscription_id: string | null
  /** قيمة الاشتراك إن كانت السيارة مشتركة */
  subscription_amount: number | null
  subscription_balance: number | null
  services_total: number
  created_at: string
  /** عدد التعديلات على هذه العملية */
  adjustments_count: number
}

export interface PricingRule {
  id: string
  name: string
  base_amount: number
  base_start_time: string
  base_end_time: string
  extra_hour_amount: number
  rounding_mode: RoundingMode
  grace_minutes: number
  charge_before_start: boolean
  /** أيام الإغلاق: 0=الأحد … 5=الجمعة, 6=السبت */
  closed_days: number[]
  is_active: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface AppSetting {
  key: string
  value: unknown
  description: string | null
  updated_by: string | null
  updated_at: string
}

/* ------------------------------------------------------------------ */
/* مخرجات دوال RPC                                                     */
/* ------------------------------------------------------------------ */

export interface LookupPlateResult {
  found: boolean
  normalized: string | null
  vehicle: Vehicle | null
  subscription: Subscription | null
  active_session: ParkingSession | null
  /** ما دُفع من الاشتراك الساري */
  subscription_paid: number
  /** المتبقّي على الاشتراك الساري — للتذكير عند الدخول */
  subscription_balance: number
  is_closed_day: boolean
}

export interface RegisterEntryResult {
  session: ParkingSession
  vehicle: Vehicle
  subscription: Subscription | null
  is_new_vehicle: boolean
  /** ما حُصِّل لحظة الدخول */
  prepaid_amount: number
  /** الخدمة المضافة في نفس العملية، إن وُجدت */
  service: ServiceRow | null
}

export interface PreviewExitResult {
  session: ParkingSession
  vehicle: Vehicle
  pricing_rule: PricingRule | null
  /** رسوم الوقوف المحسوبة كاملة */
  amount_due: number
  /** ما دُفع لحظة الدخول */
  prepaid_amount: number
  /** المطلوب تحصيله الآن = المستحق − المدفوع مقدماً */
  remaining_amount: number
  services_total: number
  estimated_exit: string
  duration_minutes: number
}

export interface RegisterExitResult {
  session: ParkingSession
  vehicle: Vehicle
  amount_due: number
  prepaid_amount: number
  /** ما حُصِّل لحظة الخروج فقط */
  collected_now: number
  /** المدفوع مقدماً + المحصّل عند الخروج */
  amount_collected: number | null
  adjustment: number
  payment_status: PaymentStatus
}

export interface DashboardStats {
  today: string
  is_closed_day: boolean
  cars_inside: number
  entries_today: number
  exits_today: number
  one_time_today: number
  monthly_today: number
  /** المحصّل من الوقوف اليوم */
  parking_today: number
  /** المحصّل من الخدمات اليوم */
  services_today: number
  /** المصاريف المدفوعة اليوم */
  expenses_today: number
  /** ما حُصِّل لحظة الدخول اليوم (جزء من parking_today) */
  prepaid_today: number
  /** دفعات الاشتراكات المقبوضة اليوم (جزء من parking_today) */
  subscriptions_today: number
  subscriptions_month: number
  /** اشتراكات سارية عليها مبالغ غير مدفوعة */
  subscriptions_due_count: number
  subscriptions_due_total: number
  /** الوقوف + الخدمات */
  revenue_today: number
  /** الإجمالي − المصاريف */
  net_today: number
  services_count_today: number
  expenses_count_today: number
  discount_today: number
  unpaid_today: number
  revenue_week: number
  revenue_month: number
  expenses_month: number
  unpaid_total: number
  unpaid_count: number
  active_subscriptions: number
  expiring_subscriptions: number
  total_vehicles: number
}

export interface ReportTotals {
  sessions: number
  /** عدد السيارات الداخلة في الفترة */
  entries: number
  one_time: number
  monthly: number
  paid_count: number
  unpaid_count: number
  waived_count: number
  /** دفعات الزيارات */
  visits_revenue: number
  /** دفعات الاشتراكات المقبوضة في الفترة */
  subscription_revenue: number
  subscription_payments_count: number
  /** المحصّل من الوقوف = الزيارات + الاشتراكات (حسب تاريخ قبض النقد) */
  parking_revenue: number
  /** منه ما حُصِّل لحظة الدخول */
  prepaid_total: number
  /** إجمالي ما تمت فوترته قبل الخصم */
  billed_total: number
  /** مجموع الخصومات */
  discount_total: number
  unpaid_amount: number
  services_count: number
  services_revenue: number
  expenses_count: number
  expenses_total: number
  /** مصاريف محمّلة على الموقف */
  expenses_parking: number
  /** مصاريف محمّلة على الغسيل */
  expenses_wash: number
  /** مصاريف مشتركة بين النشاطين */
  expenses_shared: number
  /** الوقوف + الخدمات */
  total_revenue: number
  /** الإجمالي − المصاريف */
  net_revenue: number
  /** دخل الوقوف − مصاريف الموقف (قبل المشترك) */
  parking_net: number
  /** دخل الخدمات − مصاريف الغسيل (قبل المشترك) */
  wash_net: number
}

export interface ReportDay {
  day: string

  /* ---- الموقف ---- */
  /** عدد السيارات الداخلة في هذا اليوم */
  entries: number
  sessions: number
  one_time: number
  monthly: number
  visits_revenue: number
  /** دفعات الاشتراكات المقبوضة في هذا اليوم */
  subscription_revenue: number
  /** الزيارات + الاشتراكات */
  parking_revenue: number
  /** مصاريف محمّلة على الموقف في هذا اليوم */
  expenses_parking: number

  /* ---- غسيل السيارات ---- */
  services_count: number
  services_revenue: number
  /** مصاريف محمّلة على الغسيل في هذا اليوم */
  expenses_wash: number

  /* ---- مشترك وإجمالي ---- */
  expenses_shared: number
  expenses_total: number
  unpaid_amount: number
}

export interface ReportResult {
  from: string
  to: string
  totals: ReportTotals
  days: ReportDay[]
}

/* ------------------------------------------------------------------ */
/* مقارنة الأسابيع                                                     */
/* ------------------------------------------------------------------ */

export interface WeeklyDay {
  /** 0 = الأحد … 6 = السبت */
  day_index: number
  this_date: string
  last_date: string
  /** null للأيام التي لم تأتِ بعد */
  this_count: number | null
  last_count: number
  this_revenue: number | null
  last_revenue: number
}

export interface WeeklyComparison {
  this_week_start: string
  last_week_start: string
  today: string
  this_week_total: number
  last_week_total: number
  /** نفس عدد الأيام المنقضية من الأسبوع الماضي — للمقارنة العادلة */
  last_week_same_period: number
  days: WeeklyDay[]
}

/* ------------------------------------------------------------------ */
/* الخدمات الإضافية والمصاريف                                          */
/* ------------------------------------------------------------------ */

export type ServiceType = 'wipe' | 'wash' | 'other'
export type ExpenseCategory =
  | 'water'
  | 'electricity'
  | 'staff'
  | 'maintenance'
  | 'other'

export interface ServiceRow {
  id: string
  service_type: ServiceType
  amount: number
  payment_status: 'unpaid' | 'paid' | 'waived'
  payment_method: PaymentMethod | null
  notes: string | null
  performed_at: string
  business_date: string
  session_id: string | null
  vehicle_id: string | null
  plate_number: string | null
  owner_name: string | null
  created_at: string
}

/** على أي نشاط يُحمّل المصروف */
export type CostCenter = 'parking' | 'wash' | 'shared'

export interface ExpenseRow {
  id: string
  category: ExpenseCategory
  cost_center: CostCenter
  amount: number
  notes: string | null
  spent_at: string
  business_date: string
  created_at: string
}
