import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequestWithUser } from '../common/auth.types';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { SchedulingService } from './scheduling.service';

@ApiTags('bookings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('bookings')
export class BookingsController {
  constructor(private readonly schedulingService: SchedulingService) {}

  @Get('me')
  @ApiOperation({ summary: 'List bookings belonging to the authenticated user' })
  async getMyBookings(@Req() req: RequestWithUser) {
    return this.schedulingService.listUserBookings(req.user!);
  }

  @Patch(':id/attendance')
  @UseGuards(RolesGuard)
  @Roles('trainer', 'staff', 'admin')
  @ApiOperation({ summary: 'Mark class attendance (attended or no_show)' })
  async markAttendance(
    @Req() req: RequestWithUser,
    @Param('id') bookingId: string,
    @Body() body: { status: 'attended' | 'no_show' },
  ) {
    return this.schedulingService.markAttendance(req.user!, bookingId, body.status);
  }

  @Delete(':id')
  @ApiOperation({
    summary:
      'Cancel booking, enforce cancellation window, and auto-promote top waitlisted member',
  })
  async cancelBooking(
    @Req() req: RequestWithUser,
    @Param('id') bookingId: string,
  ) {
    return this.schedulingService.cancelBooking(req.user!, bookingId);
  }

  @Get(':id/ical')
  @Header('Content-Type', 'text/calendar; charset=utf-8')
  @ApiOperation({ summary: 'Export booking as an iCal (.ics) calendar event' })
  async getIcal(@Req() req: RequestWithUser, @Param('id') bookingId: string) {
    return this.schedulingService.getBookingIcal(req.user!, bookingId);
  }
}
