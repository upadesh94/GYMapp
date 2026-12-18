import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequestWithUser } from '../common/auth.types';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { SchedulingService } from './scheduling.service';

@ApiTags('locations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('locations')
export class LocationsController {
  constructor(private readonly schedulingService: SchedulingService) {}

  @Get()
  @ApiOperation({ summary: 'List all branch locations for the tenant' })
  async listLocations(@Req() req: RequestWithUser) {
    return this.schedulingService.listLocations(req.user!.tenantId);
  }

  @Get('nearby')
  @ApiOperation({ summary: 'Find nearby gym branches using PostGIS' })
  async findNearby(
    @Req() req: RequestWithUser,
    @Query('lat') lat: string,
    @Query('lng') lng: string,
    @Query('radiusMeters') radiusMeters = '10000',
  ) {
    return this.schedulingService.findNearbyLocations(
      req.user!.tenantId,
      Number(lat),
      Number(lng),
      Number(radiusMeters),
    );
  }

  @Get(':id/classes')
  @ApiOperation({
    summary: 'Fetch class schedule for a location with real-time available spots',
  })
  async listClasses(
    @Req() req: RequestWithUser,
    @Param('id') locationId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.schedulingService.listLocationClasses(
      req.user!.tenantId,
      locationId,
      from,
      to,
    );
  }
}
