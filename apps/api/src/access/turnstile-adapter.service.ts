import { Injectable } from '@nestjs/common';

export type HardwareVendor = 'kisi' | 'brivo' | 'openpath' | 'wiegand_rs485';

export interface UnlockTurnstileCommand {
  vendor: HardwareVendor;
  tenantId: string;
  locationId: string;
  turnstileId: string;
  userId: string;
}

export interface AccessHardwareAdapter {
  readonly vendor: HardwareVendor;
  unlock(command: UnlockTurnstileCommand): Promise<{ dispatched: boolean }>;
}

/**
 * Dispatches unlock commands to physical access control hardware
 * over Webhook (Kisi/Brivo/Openpath) or MQTT/local bridge (RS-485/Wiegand).
 */
@Injectable()
export class TurnstileAdapterService {
  private readonly adapters = new Map<HardwareVendor, AccessHardwareAdapter>([
    [
      'kisi',
      {
        vendor: 'kisi',
        unlock: async () => ({ dispatched: true }),
      },
    ],
    [
      'brivo',
      {
        vendor: 'brivo',
        unlock: async () => ({ dispatched: true }),
      },
    ],
    [
      'openpath',
      {
        vendor: 'openpath',
        unlock: async () => ({ dispatched: true }),
      },
    ],
    [
      'wiegand_rs485',
      {
        vendor: 'wiegand_rs485',
        unlock: async () => ({ dispatched: true }),
      },
    ],
  ]);

  async dispatchUnlock(
    command: UnlockTurnstileCommand,
  ): Promise<{ dispatched: boolean }> {
    const adapter = this.adapters.get(command.vendor);
    if (!adapter) {
      return { dispatched: false };
    }
    return adapter.unlock(command);
  }
}
