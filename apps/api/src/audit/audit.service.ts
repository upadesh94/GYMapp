import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface AuditLogInput {
  tenantId: string;
  actorId: string | null;
  action: string;
  resourceType: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  constructor(private readonly db: DatabaseService) {}

  async record(input: AuditLogInput): Promise<void> {
    await this.db.queryWithTenant(
      input.tenantId,
      `INSERT INTO audit_logs (tenant_id, actor_id, action, resource_type, resource_id, metadata)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        input.tenantId,
        input.actorId,
        input.action,
        input.resourceType,
        input.resourceId ?? null,
        JSON.stringify(input.metadata ?? {}),
      ],
    );
  }
}
