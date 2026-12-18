import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequestWithUser } from '../common/auth.types';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { SchedulingService } from './scheduling.service';

interface CreateClassDto {
  locationId: string;
  trainerId?: string | null;
  title: string;
  sessionType: 'group_class' | 'pt_session';
  startTime: string;
  endTime: string;
  maxCapacity: number;
  waitlistCapacity?: number;
}

@ApiTags('classes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('classes')
export class ClassesController {
  constructor(private readonly schedulingService: SchedulingService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles('staff', 'admin')
  @ApiOperation({ summary: 'Create a class or 1:1 PT schedule (staff/admin)' })
  async createClass(@Req() req: RequestWithUser, @Body() body: CreateClassDto) {
    return this.schedulingService.createClassSchedule(req.user!, body);
  }

  @Get(':id/roster')
  @UseGuards(RolesGuard)
  @Roles('trainer', 'staff', 'admin')
  @ApiOperation({ summary: 'Get booking roster for a class (trainer/staff/admin)' })
  async getRoster(@Req() req: RequestWithUser, @Param('id') scheduleId: string) {
    return this.schedulingService.getClassRoster(req.user!.tenantId, scheduleId);
  }

  @Post(':id/bookings')
  @ApiOperation({
    summary:
      'Atomically reserve class spot or place user on waitlist via Redis lock + DB transaction',
  })
  async bookClass(
    @Req() req: RequestWithUser,
    @Param('id') scheduleId: string,
  ) {
    return this.schedulingService.bookClass(req.user!, scheduleId);
  }
}
