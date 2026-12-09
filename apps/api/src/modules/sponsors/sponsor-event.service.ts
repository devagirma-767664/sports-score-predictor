import { createHash, timingSafeEqual } from 'node:crypto';
import type { SponsorEventKind } from '@kickoff/shared';
import { requireSponsorEventSecret } from '../../config/env.js';
import { ApiError } from '../../middleware/api-error.js';
import type { SponsorEventRepository } from './sponsor-event.repository.js';
import {
  hashSponsorViewer,
  verifySponsorEventToken,
  type SponsorEventTokenPayload,
} from './sponsor-event-token.js';

export interface SubmitSponsorEventInput {
  eventKind: SponsorEventKind;
  impressionId: string;
  viewerToken: string;
}

export interface SponsorEventReceipt {
  accepted: true;
  replayed: boolean;
}

export interface SponsorEventServicePort {
  submit(input: SubmitSponsorEventInput): Promise<SponsorEventReceipt>;
}

export interface SponsorEventServiceOptions {
  now?: () => Date;
  hashViewer?: (viewerToken: string) => string;
  verifyToken?: (token: string, now: Date) => SponsorEventTokenPayload | null;
}

export class SponsorEventService implements SponsorEventServicePort {
  private readonly now: () => Date;
  private readonly hashViewer: (viewerToken: string) => string;
  private readonly verifyToken: (token: string, now: Date) => SponsorEventTokenPayload | null;

  constructor(
    private readonly repository: SponsorEventRepository,
    options: SponsorEventServiceOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
    this.hashViewer = options.hashViewer
      ?? ((viewerToken) => hashSponsorViewer(viewerToken, requireSponsorEventSecret()));
    this.verifyToken = options.verifyToken
      ?? ((token, now) => verifySponsorEventToken(token, requireSponsorEventSecret(), now));
  }

  async submit(input: SubmitSponsorEventInput): Promise<SponsorEventReceipt> {
    const payload = this.verifyToken(input.impressionId, this.now());
    if (!payload) throw invalidEvent();

    const viewerHash = this.hashViewer(input.viewerToken);
    if (!safeEqual(viewerHash, payload.viewerHash)) throw invalidEvent();

    const result = await this.repository.recordEvent({
      campaignId: payload.campaignId,
      logoId: payload.logoId,
      predictionGameId: payload.predictionGameId,
      placement: payload.placement,
      slotIndex: payload.slotIndex,
      viewerHash,
      eventKey: createHash('sha256').update(input.impressionId, 'utf8').digest('hex'),
      eventKind: input.eventKind,
    });
    if (result.kind === 'invalid_context') throw invalidEvent();
    return { accepted: true, replayed: result.kind === 'replayed' };
  }
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left, 'utf8');
  const rightBuffer = Buffer.from(right, 'utf8');
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function invalidEvent(): ApiError {
  return new ApiError(400, 'INVALID_SPONSOR_EVENT', 'The sponsor event could not be accepted.');
}
