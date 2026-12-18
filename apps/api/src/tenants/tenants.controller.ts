import { Controller, Get, NotFoundException, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DatabaseService } from '../database/database.service';

@ApiTags('tenants')
@Controller('tenants')
export class TenantsController {
  constructor(private readonly db: DatabaseService) {}

  @Get('resolve')
  @ApiOperation({
    summary: 'Resolve public tenant metadata (id, name, currency, timezone) by slug',
  })
  async resolve(@Query('slug') slug: string) {
    if (!slug) {
      throw new NotFoundException('Tenant slug is required');
    }
    const tenant = await this.db.resolveTenantBySlug(slug);
    if (!tenant) {
      throw new NotFoundException(`Tenant '${slug}' not found`);
    }
    return tenant;
  }
}
