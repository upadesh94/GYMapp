import { Injectable } from '@nestjs/common';
import { AuthenticatedUser } from '../common/auth.types';

export interface WalletPassPayload {
  appleWallet: {
    formatVersion: 1;
    passTypeIdentifier: string;
    serialNumber: string;
    organizationName: string;
    barcode: {
      format: 'PKBarcodeFormatQR';
      message: string;
      messageEncoding: 'iso-8859-1';
    };
  };
  googleWallet: {
    iss: string;
    typ: 'savetowallet';
    payload: {
      genericObjects: Array<{
        id: string;
        classId: string;
        cardTitle: { defaultValue: { language: 'en-US'; value: string } };
        barcode: { type: 'QR_CODE'; value: string };
      }>;
    };
  };
}

@Injectable()
export class WalletPassService {
  generateWalletPayloads(
    user: AuthenticatedUser,
    encodedQrToken: string,
  ): WalletPassPayload {
    const serial = `${user.tenantId}-${user.userId}`;
    return {
      appleWallet: {
        formatVersion: 1,
        passTypeIdentifier: 'pass.com.gymapp.membership',
        serialNumber: serial,
        organizationName: 'GymApp',
        barcode: {
          format: 'PKBarcodeFormatQR',
          message: encodedQrToken,
          messageEncoding: 'iso-8859-1',
        },
      },
      googleWallet: {
        iss: 'gymapp-wallet@gymapp.iam.gserviceaccount.com',
        typ: 'savetowallet',
        payload: {
          genericObjects: [
            {
              id: `gymapp.${serial}`,
              classId: `gymapp.membership.${user.tenantId}`,
              cardTitle: {
                defaultValue: { language: 'en-US', value: 'GymApp Member Pass' },
              },
              barcode: {
                type: 'QR_CODE',
                value: encodedQrToken,
              },
            },
          ],
        },
      },
    };
  }
}
