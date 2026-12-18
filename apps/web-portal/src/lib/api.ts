import type {
  AccessPassDto,
  BookingDto,
  ClassScheduleDto,
  LocationDto,
  MembershipPlanDto,
  OperationalOverviewDto,
  SubscriptionDto,
  TenantPublicDto,
  UserRole,
  VerifyAccessResponseDto,
} from '@gymapp/contracts';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1';

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: {
    userId: string;
    tenantId: string;
    role: UserRole;
    email: string;
  };
}

export interface CheckInLogDto {
  id: string;
  location_id: string;
  location_name: string;
  user_id: string;
  user_email: string;
  method: 'qr' | 'nfc' | 'manual';
  status: 'granted' | 'denied';
  denial_reason: string | null;
  checked_in_at: string;
}

export interface RosterEntryDto {
  id: string;
  user_id: string;
  email: string;
  status: string;
  waitlist_position: number | null;
  booked_at: string;
}

async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as { message?: string | string[] };
      if (Array.isArray(errBody.message)) {
        message = errBody.message.join(', ');
      } else if (errBody.message) {
        message = errBody.message;
      }
    } catch {
      // ignore non-json errors
    }
    throw new Error(message);
  }

  const text = await res.text();
  return text ? (JSON.parse(text) as T) : ({} as T);
}

export const gymApi = {
  resolveTenant: (slug: string) =>
    apiFetch<TenantPublicDto>(`/tenants/resolve?slug=${encodeURIComponent(slug)}`),

  login: (payload: {
    tenantSlug: string;
    email: string;
    password: string;
    mfaCode?: string;
  }) =>
    apiFetch<
      | { mfaRequired: true }
      | (AuthSession & { mfaRequired: false })
    >('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  register: (payload: {
    tenantSlug: string;
    email: string;
    password: string;
    phone?: string;
  }) =>
    apiFetch<AuthSession>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: (token: string) =>
    apiFetch<{
      user: { id: string; email: string; role: UserRole; mfa_enabled: boolean } | null;
      activeMembershipStatus: string | null;
      remainingClassCredits: number;
    }>('/users/me', { token }),

  getOverview: (token: string) =>
    apiFetch<OperationalOverviewDto>('/analytics/overview', { token }),

  getLocations: (token: string) =>
    apiFetch<LocationDto[]>('/locations', { token }),

  getPlans: (token: string) =>
    apiFetch<MembershipPlanDto[]>('/plans', { token }),

  createPlan: (
    token: string,
    body: {
      name: string;
      billingCycle: 'monthly' | 'annual' | 'drop_in';
      priceCents: number;
      classCredits: number | null;
    },
  ) =>
    apiFetch<MembershipPlanDto>('/plans', {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    }),

  getMySubscriptions: (token: string) =>
    apiFetch<SubscriptionDto[]>('/subscriptions/me', { token }),

  createSubscription: (
    token: string,
    planId: string,
    paymentMethodToken: string,
    idempotencyKey: string,
  ) =>
    apiFetch<SubscriptionDto>('/subscriptions', {
      method: 'POST',
      token,
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ planId, paymentMethodToken }),
    }),

  freezeSubscription: (
    token: string,
    subscriptionId: string,
    freezeStart: string,
    freezeEnd: string,
  ) =>
    apiFetch<SubscriptionDto>(`/subscriptions/${subscriptionId}/freeze`, {
      method: 'POST',
      token,
      body: JSON.stringify({ freezeStart, freezeEnd }),
    }),

  getLocationClasses: (token: string, locationId: string) =>
    apiFetch<ClassScheduleDto[]>(
      `/locations/${locationId}/classes?from=${encodeURIComponent(
        new Date(Date.now() - 3600 * 1000).toISOString(),
      )}&to=${encodeURIComponent(
        new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString(),
      )}`,
      { token },
    ),

  createClass: (
    token: string,
    body: {
      locationId: string;
      title: string;
      sessionType: 'group_class' | 'pt_session';
      startTime: string;
      endTime: string;
      maxCapacity: number;
      waitlistCapacity: number;
    },
  ) =>
    apiFetch<ClassScheduleDto>('/classes', {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    }),

  getClassRoster: (token: string, scheduleId: string) =>
    apiFetch<RosterEntryDto[]>(`/classes/${scheduleId}/roster`, { token }),

  bookClass: (token: string, scheduleId: string) =>
    apiFetch<BookingDto>(`/classes/${scheduleId}/bookings`, {
      method: 'POST',
      token,
    }),

  cancelBooking: (token: string, bookingId: string) =>
    apiFetch<{ canceled: BookingDto; promotedBookingId: string | null }>(
      `/bookings/${bookingId}`,
      { method: 'DELETE', token },
    ),

  getMyBookings: (token: string) =>
    apiFetch<
      Array<
        BookingDto & {
          title: string;
          start_time: string;
          end_time: string;
          location_name: string;
        }
      >
    >('/bookings/me', { token }),

  markAttendance: (
    token: string,
    bookingId: string,
    status: 'attended' | 'no_show',
  ) =>
    apiFetch<BookingDto>(`/bookings/${bookingId}/attendance`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ status }),
    }),

  getAccessPass: (token: string) =>
    apiFetch<AccessPassDto>('/access/pass', { token }),

  verifyPass: (body: {
    token: string;
    locationId: string;
    method: 'qr' | 'nfc';
  }) =>
    apiFetch<VerifyAccessResponseDto>('/access/verify', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  manualCheckIn: (
    token: string,
    body: { locationId: string; memberUserId: string; reason: string },
  ) =>
    apiFetch<{ status: string; method: string }>('/access/manual-check-in', {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    }),

  getRecentCheckIns: (token: string) =>
    apiFetch<CheckInLogDto[]>('/access/check-ins', { token }),

  exportPrivacyData: (token: string) =>
    apiFetch<Record<string, unknown>>('/privacy/export', { token }),
};
