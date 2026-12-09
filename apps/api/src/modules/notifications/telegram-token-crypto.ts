import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { decodePhoneEncryptionKey } from '../participants/phone-identity.js';
import type { EncryptedTelegramBotToken } from './telegram-bot-settings.repository.js';

const algorithm = 'aes-256-gcm';
const ivLength = 12;
const keyContext = 'all-sport/telegram-bot-token/v1';

function deriveKey(base64RootKey: string): Buffer {
  return Buffer.from(hkdfSync(
    'sha256',
    decodePhoneEncryptionKey(base64RootKey),
    Buffer.alloc(0),
    keyContext,
    32,
  ));
}

export function encryptTelegramBotToken(
  token: string,
  base64RootKey: string,
): EncryptedTelegramBotToken {
  const iv = randomBytes(ivLength);
  const cipher = createCipheriv(algorithm, deriveKey(base64RootKey), iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return { ciphertext, iv, authTag: cipher.getAuthTag() };
}

export function decryptTelegramBotToken(
  encrypted: EncryptedTelegramBotToken,
  base64RootKey: string,
): string {
  const decipher = createDecipheriv(algorithm, deriveKey(base64RootKey), encrypted.iv);
  decipher.setAuthTag(encrypted.authTag);
  return Buffer.concat([
    decipher.update(encrypted.ciphertext),
    decipher.final(),
  ]).toString('utf8');
}
