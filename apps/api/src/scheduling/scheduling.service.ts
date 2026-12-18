import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticatedUser } from '../common/auth.types';
import { DatabaseService } from '../database/database.service';
import { RedisService } from '../redis/redis.service';

export interface ClassScheduleSummary {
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

export interface BookingRow {
  id: string;
  tenant_id: string;
  schedule_id: string;
  user_id: string;
  status: 'confirmed' | 'waitlisted' | 'canceled' | 'attended' | 'no_show';
  waitlist_position: number | null;
  booked_at: string;
  canceled_at: string | null;
}

export interface NearbyLocationRow {
  id: string;
  name: string;
  address: string;
  capacity_limit: number;
  distance_meters: number;
}

@Injectable()
export class SchedulingService {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
  ) {}

  async listLocations(tenantId: string) {
    const res = await this.db.queryWithTenant<{
      id: string;
      tenant_id: string;
      name: string;
      address: string;
      capacity_limit: number;
    }>(
      tenantId,
      `SELECT id, tenant_id, name, address, capacity_limit
       FROM locations
       ORDER BY name ASC`,
    );
    return res.rows;
  }

  async createClassSchedule(
    user: AuthenticatedUser,
    input: {
      locationId: string;
      trainerId?: string | null;
      title: string;
      sessionType: 'group_class' | 'pt_session';
      startTime: string;
      endTime: string;
      maxCapacity: number;
      waitlistCapacity?: number;
    },
  ) {
    if (!input.title || input.maxCapacity <= 0) {
      throw new BadRequestException('Valid title and positive maxCapacity required');
    }
    const res = await this.db.queryWithTenant(
      user.tenantId,
      `INSERT INTO class_schedules (
         tenant_id, location_id, trainer_id, title, session_type,
         start_time, end_time, max_capacity, waitlist_capacity
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        user.tenantId,
        input.locationId,
        input.trainerId ?? null,
        input.title,
        input.sessionType,
        input.startTime,
        input.endTime,
        input.maxCapacity,
        input.waitlistCapacity ?? 0,
      ],
    );
    return res.rows[0];
  }

  async listUserBookings(user: AuthenticatedUser) {
    const res = await this.db.queryWithTenant(
      user.tenantId,
      `SELECT b.*, cs.title, cs.start_time, cs.end_time, cs.session_type,
              l.name AS location_name
       FROM bookings b
       JOIN class_schedules cs ON cs.id = b.schedule_id
       JOIN locations l ON l.id = cs.location_id
       WHERE b.user_id = $1
       ORDER BY cs.start_time DESC`,
      [user.userId],
    );
    return res.rows;
  }

  async getClassRoster(tenantId: string, scheduleId: string) {
    const res = await this.db.queryWithTenant(
      tenantId,
      `SELECT b.id, b.user_id, u.email, b.status, b.waitlist_position, b.booked_at
       FROM bookings b
       JOIN users u ON u.id = b.user_id
       WHERE b.schedule_id = $1
       ORDER BY b.status ASC, b.waitlist_position ASC NULLS LAST, b.booked_at ASC`,
      [scheduleId],
    );
    return res.rows;
  }

  async markAttendance(
    actor: AuthenticatedUser,
    bookingId: string,
    status: 'attended' | 'no_show',
  ): Promise<BookingRow> {
    if (status !== 'attended' && status !== 'no_show') {
      throw new BadRequestException("Status must be 'attended' or 'no_show'");
    }
    const res = await this.db.withTenant(actor.tenantId, async (client) => {
      const updated = await client.query<BookingRow>(
        `UPDATE bookings
         SET status = $1
         WHERE id = $2 AND status IN ('confirmed', 'attended', 'no_show')
         RETURNING *`,
        [status, bookingId],
      );
      if (!updated.rows[0]) {
        throw new NotFoundException('Confirmed booking not found');
      }
      await client.query(
        `INSERT INTO audit_logs (tenant_id, actor_id, action, resource_type, resource_id, metadata)
         VALUES ($1, $2, 'booking.attendance_marked', 'booking', $3, $4::jsonb)`,
        [actor.tenantId, actor.userId, bookingId, JSON.stringify({ status })],
      );
      return updated.rows[0];
    });
    return res;
  }

  async findNearbyLocations(
    tenantId: string,
    lat: number,
    lng: number,
    radiusMeters: number,
  ): Promise<NearbyLocationRow[]> {
    const res = await this.db.queryWithTenant<NearbyLocationRow>(
      tenantId,
      `SELECT id, name, address, capacity_limit,
              ST_Distance(
                geo_point,
                ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
              ) AS distance_meters
       FROM locations
       WHERE geo_point IS NOT NULL
         AND ST_DWithin(
           geo_point,
           ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
           $3
         )
       ORDER BY distance_meters ASC`,
      [lng, lat, radiusMeters],
    );
    return res.rows;
  }

  async listLocationClasses(
    tenantId: string,
    locationId: string,
    fromIso?: string,
    toIso?: string,
  ): Promise<ClassScheduleSummary[]> {
    const from = fromIso ? new Date(fromIso) : new Date();
    const to = toIso
      ? new Date(toIso)
      : new Date(from.getTime() + 7 * 24 * 60 * 60 * 1000);

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw new BadRequestException('Invalid from/to date range');
    }

    const res = await this.db.queryWithTenant<
      Omit<ClassScheduleSummary, 'available_spots'> & {
        confirmed_count: string;
        waitlisted_count: string;
      }
    >(
      tenantId,
      `SELECT cs.id,
              cs.location_id,
              cs.trainer_id,
              cs.title,
              cs.session_type,
              cs.start_time,
              cs.end_time,
              cs.max_capacity,
              cs.waitlist_capacity,
              COUNT(b.id) FILTER (WHERE b.status = 'confirmed') AS confirmed_count,
              COUNT(b.id) FILTER (WHERE b.status = 'waitlisted') AS waitlisted_count
       FROM class_schedules cs
       LEFT JOIN bookings b ON b.schedule_id = cs.id
       WHERE cs.location_id = $1
         AND cs.start_time >= $2
         AND cs.start_time <= $3
       GROUP BY cs.id
       ORDER BY cs.start_time ASC`,
      [locationId, from.toISOString(), to.toISOString()],
    );

    return res.rows.map((row) => {
      const confirmed = Number(row.confirmed_count);
      const waitlisted = Number(row.waitlisted_count);
      return {
        ...row,
        confirmed_count: confirmed,
        waitlisted_count: waitlisted,
        available_spots: Math.max(0, row.max_capacity - confirmed),
      };
    });
  }

  async bookClass(
    user: AuthenticatedUser,
    scheduleId: string,
  ): Promise<BookingRow> {
    const outcome = await this.redis.withLock(
      `lock:schedule:${scheduleId}`,
      5000,
      async () =>
        this.db.withTenant(user.tenantId, async (client) => {
          const schedRes = await client.query<{
            id: string;
            location_id: string;
            max_capacity: number;
            waitlist_capacity: number;
          }>(
            `SELECT id, location_id, max_capacity, waitlist_capacity
             FROM class_schedules
             WHERE id = $1
             FOR UPDATE`,
            [scheduleId],
          );
          const schedule = schedRes.rows[0];
          if (!schedule) {
            throw new NotFoundException('Class schedule not found');
          }

          const existing = await client.query<{ id: string; status: string }>(
            `SELECT id, status FROM bookings WHERE schedule_id = $1 AND user_id = $2`,
            [scheduleId, user.userId],
          );
          if (
            existing.rows[0] &&
            (existing.rows[0].status === 'confirmed' ||
              existing.rows[0].status === 'waitlisted')
          ) {
            throw new ConflictException('User already has an active booking');
          }

          const countsRes = await client.query<{
            confirmed_count: string;
            waitlisted_count: string;
            max_waitlist_pos: string | null;
          }>(
            `SELECT
               COUNT(*) FILTER (WHERE status = 'confirmed') AS confirmed_count,
               COUNT(*) FILTER (WHERE status = 'waitlisted') AS waitlisted_count,
               MAX(waitlist_position) FILTER (WHERE status = 'waitlisted') AS max_waitlist_pos
             FROM bookings
             WHERE schedule_id = $1`,
            [scheduleId],
          );

          const confirmedCount = Number(countsRes.rows[0].confirmed_count);
          const waitlistedCount = Number(countsRes.rows[0].waitlisted_count);
          const maxWaitlistPos = Number(
            countsRes.rows[0].max_waitlist_pos ?? 0,
          );

          let targetStatus: 'confirmed' | 'waitlisted';
          let waitlistPosition: number | null = null;

          if (confirmedCount < schedule.max_capacity) {
            targetStatus = 'confirmed';
          } else if (waitlistedCount < schedule.waitlist_capacity) {
            targetStatus = 'waitlisted';
            waitlistPosition = maxWaitlistPos + 1;
          } else {
            throw new ConflictException('Class and waitlist are full');
          }

          // Check active subscription & deduct credit if confirmed on a credit-limited plan
          if (targetStatus === 'confirmed') {
            const subRes = await client.query<{
              id: string;
              remaining_credits: number | null;
            }>(
              `SELECT id, remaining_credits
               FROM subscriptions
               WHERE user_id = $1 AND status = 'active'
               ORDER BY created_at DESC
               LIMIT 1
               FOR UPDATE`,
              [user.userId],
            );
            const sub = subRes.rows[0];
            if (!sub) {
              throw new ForbiddenException('Active subscription required');
            }
            if (sub.remaining_credits !== null) {
              if (sub.remaining_credits <= 0) {
                throw new ForbiddenException('No remaining class credits');
              }
              await client.query(
                `UPDATE subscriptions
                 SET remaining_credits = remaining_credits - 1
                 WHERE id = $1`,
                [sub.id],
              );
            }
          }

          const bookingRes = await client.query<BookingRow>(
            `INSERT INTO bookings (tenant_id, schedule_id, user_id, status, waitlist_position)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (schedule_id, user_id)
             DO UPDATE SET status = EXCLUDED.status,
                           waitlist_position = EXCLUDED.waitlist_position,
                           booked_at = now(),
                           canceled_at = NULL
             RETURNING *`,
            [
              user.tenantId,
              scheduleId,
              user.userId,
              targetStatus,
              waitlistPosition,
            ],
          );

          const booking = bookingRes.rows[0];
          const newConfirmed =
            targetStatus === 'confirmed' ? confirmedCount + 1 : confirmedCount;
          const newWaitlisted =
            targetStatus === 'waitlisted'
              ? waitlistedCount + 1
              : waitlistedCount;

          await client.query(
            `INSERT INTO audit_logs (tenant_id, actor_id, action, resource_type, resource_id, metadata)
             VALUES ($1, $2, 'booking.created', 'booking', $3, $4::jsonb)`,
            [
              user.tenantId,
              user.userId,
              booking.id,
              JSON.stringify({ scheduleId, status: targetStatus }),
            ],
          );

          return {
            booking,
            locationId: schedule.location_id,
            availableSpots: Math.max(0, schedule.max_capacity - newConfirmed),
            waitlistCount: newWaitlisted,
          };
        }),
    );

    await this.redis.publishCapacityUpdate(user.tenantId, {
      locationId: outcome.locationId,
      scheduleId,
      availableSpots: outcome.availableSpots,
      waitlistCount: outcome.waitlistCount,
    });

    return outcome.booking;
  }

  async cancelBooking(
    user: AuthenticatedUser,
    bookingId: string,
  ): Promise<{ canceled: BookingRow; promotedBookingId: string | null }> {
    const lookup = await this.db.queryWithTenant<{ schedule_id: string }>(
      user.tenantId,
      `SELECT schedule_id FROM bookings WHERE id = $1`,
      [bookingId],
    );
    const scheduleId = lookup.rows[0]?.schedule_id;
    if (!scheduleId) {
      throw new NotFoundException('Booking not found');
    }

    const outcome = await this.redis.withLock(
      `lock:schedule:${scheduleId}`,
      5000,
      async () =>
        this.db.withTenant(user.tenantId, async (client) => {
          const bookingRes = await client.query<BookingRow>(
            `SELECT * FROM bookings WHERE id = $1 FOR UPDATE`,
            [bookingId],
          );
          const booking = bookingRes.rows[0];
          if (!booking) {
            throw new NotFoundException('Booking not found');
          }

          const isPrivileged = user.role === 'staff' || user.role === 'admin';
          if (!isPrivileged && booking.user_id !== user.userId) {
            throw new ForbiddenException(
              'Cannot cancel another member booking',
            );
          }

          if (booking.status === 'canceled') {
            throw new BadRequestException('Booking is already canceled');
          }

          const schedRes = await client.query<{
            location_id: string;
            start_time: string;
            max_capacity: number;
            cancellation_window_minutes: number;
          }>(
            `SELECT location_id, start_time, max_capacity, cancellation_window_minutes
             FROM class_schedules
             WHERE id = $1
             FOR UPDATE`,
            [scheduleId],
          );
          const schedule = schedRes.rows[0];

          const cutoffMs =
            new Date(schedule.start_time).getTime() -
            schedule.cancellation_window_minutes * 60 * 1000;
          if (!isPrivileged && Date.now() > cutoffMs) {
            throw new BadRequestException(
              'Cancellation window has passed for this class',
            );
          }

          const wasConfirmed = booking.status === 'confirmed';

          const canceledRes = await client.query<BookingRow>(
            `UPDATE bookings
             SET status = 'canceled', waitlist_position = NULL, canceled_at = now()
             WHERE id = $1
             RETURNING *`,
            [bookingId],
          );

          // Refund credit if confirmed booking had a credit-limited active subscription
          if (wasConfirmed) {
            await client.query(
              `UPDATE subscriptions
               SET remaining_credits = remaining_credits + 1
               WHERE id = (
                 SELECT id FROM subscriptions
                 WHERE user_id = $1 AND status = 'active' AND remaining_credits IS NOT NULL
                 ORDER BY created_at DESC
                 LIMIT 1
               )`,
              [booking.user_id],
            );
          }

          let promotedBookingId: string | null = null;
          if (wasConfirmed) {
            const nextWaitlist = await client.query<BookingRow>(
              `SELECT * FROM bookings
               WHERE schedule_id = $1 AND status = 'waitlisted'
               ORDER BY waitlist_position ASC NULLS LAST, booked_at ASC
               LIMIT 1
               FOR UPDATE`,
              [scheduleId],
            );
            const candidate = nextWaitlist.rows[0];
            if (candidate) {
              await client.query(
                `UPDATE bookings
                 SET status = 'confirmed', waitlist_position = NULL
                 WHERE id = $1`,
                [candidate.id],
              );
              promotedBookingId = candidate.id;

              await client.query(
                `INSERT INTO audit_logs (tenant_id, actor_id, action, resource_type, resource_id, metadata)
                 VALUES ($1, $2, 'booking.waitlist_promoted', 'booking', $3, $4::jsonb)`,
                [
                  user.tenantId,
                  user.userId,
                  candidate.id,
                  JSON.stringify({ scheduleId, promotedUserId: candidate.user_id }),
                ],
              );
            }
          }

          await client.query(
            `INSERT INTO audit_logs (tenant_id, actor_id, action, resource_type, resource_id, metadata)
             VALUES ($1, $2, 'booking.canceled', 'booking', $3, $4::jsonb)`,
            [
              user.tenantId,
              user.userId,
              bookingId,
              JSON.stringify({ scheduleId, promotedBookingId }),
            ],
          );

          const countsRes = await client.query<{
            confirmed_count: string;
            waitlisted_count: string;
          }>(
            `SELECT
               COUNT(*) FILTER (WHERE status = 'confirmed') AS confirmed_count,
               COUNT(*) FILTER (WHERE status = 'waitlisted') AS waitlisted_count
             FROM bookings
             WHERE schedule_id = $1`,
            [scheduleId],
          );

          return {
            canceled: canceledRes.rows[0],
            promotedBookingId,
            locationId: schedule.location_id,
            availableSpots: Math.max(
              0,
              schedule.max_capacity - Number(countsRes.rows[0].confirmed_count),
            ),
            waitlistCount: Number(countsRes.rows[0].waitlisted_count),
          };
        }),
    );

    await this.redis.publishCapacityUpdate(user.tenantId, {
      locationId: outcome.locationId,
      scheduleId,
      availableSpots: outcome.availableSpots,
      waitlistCount: outcome.waitlistCount,
    });

    return {
      canceled: outcome.canceled,
      promotedBookingId: outcome.promotedBookingId,
    };
  }

  async getBookingIcal(
    user: AuthenticatedUser,
    bookingId: string,
  ): Promise<string> {
    const res = await this.db.queryWithTenant<{
      id: string;
      title: string;
      start_time: string;
      end_time: string;
      location_name: string;
      location_address: string;
    }>(
      user.tenantId,
      `SELECT b.id, cs.title, cs.start_time, cs.end_time,
              l.name AS location_name, l.address AS location_address
       FROM bookings b
       JOIN class_schedules cs ON cs.id = b.schedule_id
       JOIN locations l ON l.id = cs.location_id
       WHERE b.id = $1 AND b.user_id = $2`,
      [bookingId, user.userId],
    );

    const row = res.rows[0];
    if (!row) {
      throw new NotFoundException('Booking not found');
    }

    const formatIcalDate = (iso: string) =>
      new Date(iso).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//GymApp//Scheduling//EN',
      'BEGIN:VEVENT',
      `UID:${row.id}@gymapp`,
      `DTSTAMP:${formatIcalDate(new Date().toISOString())}`,
      `DTSTART:${formatIcalDate(row.start_time)}`,
      `DTEND:${formatIcalDate(row.end_time)}`,
      `SUMMARY:${row.title}`,
      `LOCATION:${row.location_name} - ${row.location_address}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
  }
}
