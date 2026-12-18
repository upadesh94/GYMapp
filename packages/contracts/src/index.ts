export type UserRole = 'member' | 'trainer' | 'staff' | 'admin';
export type UserStatus = 'active' | 'suspended' | 'deleted';
export type BillingCycle = 'monthly' | 'annual' | 'drop_in';
export type SubscriptionStatus = 'active' | 'past_due' | 'frozen' | 'canceled';
export type BookingStatus =
  | 'confirmed'
  | 'waitlisted'
  | 'canceled'
  | 'attended'
  | 'no_show';
export type CheckInMethod = 'qr' | 'nfc' | 'manual';
export type CheckInStatus = 'granted' | 'denied';

export interface TenantPublicDto {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  currency: string;
}

export interface LocationDto {
  id: string;
  tenant_id: string;
  name: string;
  address: string;
  capacity_limit: number;
}

export interface MembershipPlanDto {
  id: string;
  tenant_id: string;
  name: string;
  billing_cycle: BillingCycle;
  price_cents: number;
  class_credits: number | null;
  access_rules: Record<string, unknown>;
  is_active: boolean;
}

export interface SubscriptionDto {
  id: string;
  tenant_id: string;
  user_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  current_period_start: string;
  current_period_end: string;
  freeze_start: string | null;
  freeze_end: string | null;
  remaining_credits: number | null;
  provider_sub_id: string | null;
  created_at: string;
}

export interface ClassScheduleDto {
  id: string;
  location_id: string;
  trainer_id: string | null;
  title: string;
  session_type: 'group_class' | 'pt_session';
  start_time: string;
  end_time: string;
  max_capacity: number;
  waitlist_capacity: number;
  confirmed_count: number;
  waitlisted_count: number;
  available_spots: number;
}

export interface BookingDto {
  id: string;
  tenant_id: string;
  schedule_id: string;
  user_id: string;
  status: BookingStatus;
  waitlist_position: number | null;
  booked_at: string;
  canceled_at: string | null;
}

export interface OperationalOverviewDto {
  activeSubscriptions: number;
  totalRevenueCents: number;
  grantedCheckIns: number;
  deniedCheckIns: number;
  confirmedBookings: number;
}

export interface AccessPassDto {
  qrToken: string;
  expiresInSeconds: number;
  offlineToken: string;
  offlineExpiresInSeconds: number;
  wallet: {
    appleWallet: Record<string, unknown>;
    googleWallet: Record<string, unknown>;
  };
}

export interface VerifyAccessResponseDto {
  status: CheckInStatus;
  denialReason: string | null;
  userId: string | null;
  dispatchedUnlock: boolean;
}
