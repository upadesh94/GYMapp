import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';

/**
 * Field-level AES-256-GCM encryption for sensitive PII
 * (emergency contacts, health waivers / PAR-Q responses).
 * In production, the 256-bit data key is provisioned via AWS KMS.
 */
@Injectable()
export class PiiEncryptionService {
  private get key(): Buffer {
    const hex = process.env.PII_ENCRYPTION_KEY_HEX;
    if (hex && /^[0-9a-f]{64}$/i.test(hex)) {
      return Buffer.from(hex, 'hex');
    }
    // Deterministic 32-byte fallback for local dev only
    return crypto
      .createHash('sha256')
      .update('dev-pii-kms-fallback-key')
      .digest();
  }

  encryptJson(value: unknown): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const plaintext = JSON.stringify(value);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
  }

  decryptJson<T = unknown>(ciphertext: string): T {
    const parts = ciphertext.split('.');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted PII payload format');
    }
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const data = Buffer.from(dataB64, 'base64url');

    const decipher = crypto.createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(data),
      decipher.final(),
    ]).toString('utf8');
    return JSON.parse(decrypted) as T;
  }
}
