import type {
  SponsorPlacementResponse,
  SponsorSlot,
} from '@kickoff/shared';
import { requireSponsorEventSecret } from '../../config/env.js';
import { ApiError } from '../../middleware/api-error.js';
import { resolveSponsorInventory } from './placement-inventory.js';
import type { PublicSponsorPlacementRepository } from './public-sponsor-placement.repository.js';
import type {
  PublicSponsorPlacementQuery,
  SponsorPlacementCandidate,
} from './public-sponsor-placement.types.js';
import {
  hashSponsorViewer,
  issueSponsorEventToken,
  type SponsorEventTokenPayload,
} from './sponsor-event-token.js';
import { sponsorPlacementDefinitions } from './sponsorship-levels.js';

export interface PublicSponsorPlacementServicePort {
  getPlacement(query: PublicSponsorPlacementQuery): Promise<SponsorPlacementResponse>;
}

export interface PublicSponsorPlacementServiceOptions {
  hashViewer?: (viewerToken: string) => string;
  issueImpressionId?: (payload: SponsorEventTokenPayload) => string;
  tokenTtlSeconds?: number;
}

export class PublicSponsorPlacementService implements PublicSponsorPlacementServicePort {
  private readonly hashViewer: (viewerToken: string) => string;
  private readonly issueImpressionId: (payload: SponsorEventTokenPayload) => string;
  private readonly tokenTtlSeconds: number;

  constructor(
    private readonly repository: PublicSponsorPlacementRepository,
    options: PublicSponsorPlacementServiceOptions = {},
  ) {
    this.hashViewer = options.hashViewer
      ?? ((viewerToken) => hashSponsorViewer(viewerToken, requireSponsorEventSecret()));
    this.issueImpressionId = options.issueImpressionId
      ?? ((payload) => issueSponsorEventToken(payload, requireSponsorEventSecret()));
    this.tokenTtlSeconds = options.tokenTtlSeconds ?? 24 * 60 * 60;
  }

  async getPlacement(query: PublicSponsorPlacementQuery): Promise<SponsorPlacementResponse> {
    const viewerHash = this.hashViewer(query.viewerToken);
    const data = await this.repository.findPlacementData(query.gameId, viewerHash);
    if (!data) throw new ApiError(404, 'GAME_NOT_FOUND', 'The prediction game was not found.');

    const inventory = resolveSponsorInventory(data.candidates, {
      placement: query.placement,
      device: query.device,
      now: data.context.databaseNow,
      viewerKey: viewerHash,
      predictionGameId: data.context.predictionGameId,
      competitionId: data.context.competitionId,
      impressionsTodayByCampaign: data.impressionsTodayByCampaign,
    });
    const candidatesById = new Map(data.candidates.map((candidate) => [candidate.id, candidate]));
    const issuedAt = Math.floor(data.context.databaseNow.getTime() / 1_000);

    return {
      placement: query.placement,
      items: inventory.map((item) => {
        if (item.kind === 'house_promotion') return item;
        const candidate = candidatesById.get(item.campaign.id);
        if (!candidate) throw new Error('The selected sponsor campaign is missing display data.');
        return this.toSponsorSlot(candidate, query, item.slotIndex, viewerHash, issuedAt);
      }),
    };
  }

  private toSponsorSlot(
    candidate: SponsorPlacementCandidate,
    query: PublicSponsorPlacementQuery,
    slotIndex: number,
    viewerHash: string,
    issuedAt: number,
  ): SponsorSlot {
    return {
      kind: 'sponsor',
      slotIndex,
      placement: query.placement,
      campaignId: candidate.id,
      level: candidate.level,
      sponsorName: candidate.sponsorName,
      sponsorDescription: candidate.sponsorDescription,
      logoUrl: candidate.logoUrl,
      creativeUrl: query.placement === 'partner_strip' ? null : candidate.creativeUrl,
      altText: `${candidate.sponsorName} logo`,
      destinationUrl: candidate.destinationUrl,
      template: sponsorPlacementDefinitions[query.placement].template,
      impressionId: this.issueImpressionId({
        version: 1,
        campaignId: candidate.id,
        logoId: candidate.logoId,
        predictionGameId: query.gameId,
        placement: query.placement,
        slotIndex,
        viewerHash,
        issuedAt,
        expiresAt: issuedAt + this.tokenTtlSeconds,
      }),
    };
  }
}
