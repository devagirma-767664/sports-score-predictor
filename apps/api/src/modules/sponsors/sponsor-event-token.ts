import { createHmac, timingSafeEqual } from 'node:crypto';
import { publicSponsorPlacementKeys, type PublicSponsorPlacementKey } from '@kickoff/shared';

export interface SponsorEventTokenPayload {
  version: 1;
  campaignId: string;
  logoId: string;
  predictionGameId: string;
  placement: PublicSponsorPlacementKey;
  slotIndex: number;
  viewerHash: string;
  issuedAt: number;
  expiresAt: number;
}

export function hashSponsorViewer(viewerToken: string, secret: string): string {
  return createHmac('sha256', secret).update(viewerToken, 'utf8').digest('hex');
}

export function issueSponsorEventToken(payload: SponsorEventTokenPayload, secret: string): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = sign(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

export function verifySponsorEventToken(
  token: string,
  secret: string,
  now: Date,
): SponsorEventTokenPayload | null {
  const [encodedPayload, encodedSignature, extra] = token.split('.');
  if (!encodedPayload || !encodedSignature || extra !== undefined) return null;

  const expected = Buffer.from(sign(encodedPayload, secret), 'base64url');
  const actual = Buffer.from(encodedSignature, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  try {
    const value: unknown = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (!isPayload(value)) return null;
    if (value.expiresAt <= Math.floor(now.getTime() / 1_000)) return null;
    return value;
  } catch {
    return null;
  }
}

function sign(encodedPayload: string, secret: string): string {
  return createHmac('sha256', secret).update(encodedPayload, 'utf8').digest('base64url');
}

function isPayload(value: unknown): value is SponsorEventTokenPayload {
  if (!value || typeof value !== 'object') return false;
  const payload = value as Record<string, unknown>;
  return payload.version === 1
    && typeof payload.campaignId === 'string'
    && typeof payload.logoId === 'string'
    && typeof payload.predictionGameId === 'string'
    && typeof payload.placement === 'string'
    && publicSponsorPlacementKeys.includes(payload.placement as PublicSponsorPlacementKey)
    && typeof payload.slotIndex === 'number'
    && Number.isInteger(payload.slotIndex)
    && payload.slotIndex >= 0
    && typeof payload.viewerHash === 'string'
    && /^[a-f0-9]{64}$/.test(payload.viewerHash)
    && typeof payload.issuedAt === 'number'
    && Number.isInteger(payload.issuedAt)
    && typeof payload.expiresAt === 'number'
    && Number.isInteger(payload.expiresAt)
    && payload.expiresAt > payload.issuedAt;
}
