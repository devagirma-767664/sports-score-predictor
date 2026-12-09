import type { SponsorLevel, SponsorPlacementKey } from '@kickoff/shared';
import {
  getSponsorLevelRank,
  isPlacementAllowedForLevel,
  sponsorPlacementDefinitions,
} from './sponsorship-levels.js';

export type DeviceTarget = 'all' | 'mobile' | 'desktop';

export interface SponsorCampaignCandidate {
  id: string;
  sponsorId: string;
  level: SponsorLevel;
  placement: SponsorPlacementKey;
  logoReady: boolean;
  status: 'active' | 'draft' | 'paused' | 'ended';
  startsAt: Date;
  endsAt: Date;
  priority: number;
  rotationWeight: number;
  frequencyCapPerDay: number | null;
  targetGameIds: string[];
  targetCompetitionIds: string[];
}

export interface SponsorSlotRequest {
  placement: SponsorPlacementKey;
  device: Exclude<DeviceTarget, 'all'>;
  now: Date;
  viewerKey: string;
  predictionGameId?: string;
  competitionId?: string;
  impressionsTodayByCampaign: ReadonlyMap<string, number>;
}

function matchesTargeting(candidate: SponsorCampaignCandidate, request: SponsorSlotRequest): number | null {
  if (candidate.targetGameIds.length > 0) {
    return request.predictionGameId && candidate.targetGameIds.includes(request.predictionGameId) ? 2 : null;
  }

  if (candidate.targetCompetitionIds.length > 0) {
    return request.competitionId && candidate.targetCompetitionIds.includes(request.competitionId) ? 1 : null;
  }

  return 0;
}

function deterministicFraction(value: string): number {
  let hash = 2_166_136_261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }

  return (hash >>> 0) / 4_294_967_296;
}

function weightedOrderKey(candidate: SponsorCampaignCandidate, request: SponsorSlotRequest): number {
  const day = request.now.toISOString().slice(0, 10);
  const fraction = Math.max(
    deterministicFraction(`${request.viewerKey}:${request.placement}:${day}:${candidate.id}`),
    Number.EPSILON,
  );

  // An exponential race gives higher-weight campaigns more chances to appear first while
  // preserving a stable order for the same viewer, placement and calendar day.
  return -Math.log(fraction) / candidate.rotationWeight;
}

interface RankedCampaign {
  candidate: SponsorCampaignCandidate;
  specificity: number;
  weightedKey: number;
}

function rankEligibleCampaigns(
  candidates: readonly SponsorCampaignCandidate[],
  request: SponsorSlotRequest,
): RankedCampaign[] {
  return candidates
    .map((candidate) => ({
      candidate,
      specificity: matchesTargeting(candidate, request),
      weightedKey: weightedOrderKey(candidate, request),
    }))
    .filter(
      (item): item is RankedCampaign =>
        item.specificity !== null &&
        item.candidate.status === 'active' &&
        item.candidate.startsAt <= request.now &&
        request.now < item.candidate.endsAt &&
        item.candidate.logoReady &&
        isPlacementAllowedForLevel(item.candidate.level, request.placement) &&
        (request.placement === 'partner_strip' || item.candidate.placement === request.placement) &&
        (request.placement === 'partner_strip' ||
          item.candidate.frequencyCapPerDay === null ||
          (request.impressionsTodayByCampaign.get(item.candidate.id) ?? 0) < item.candidate.frequencyCapPerDay),
    )
    .sort((left, right) => {
      const levelDifference = getSponsorLevelRank(right.candidate.level) - getSponsorLevelRank(left.candidate.level);
      const specificityDifference = right.specificity - left.specificity;

      // The shared trail is a sponsor roll, not rotating inventory. Its commercial
      // order is always Title, Gold, then Silver, regardless of targeting scope.
      if (request.placement === 'partner_strip') {
        if (levelDifference !== 0) return levelDifference;
        if (specificityDifference !== 0) return specificityDifference;
      }

      if (specificityDifference !== 0) return specificityDifference;
      if (levelDifference !== 0) return levelDifference;

      const priorityDifference = right.candidate.priority - left.candidate.priority;
      if (priorityDifference !== 0) return priorityDifference;

      const rotationDifference = left.weightedKey - right.weightedKey;
      if (rotationDifference !== 0) return rotationDifference;

      return left.candidate.id.localeCompare(right.candidate.id);
    });
}

/**
 * Returns the complete content for a preset sponsor placement. Capacity is part of
 * the placement definition, so the admin never manages individual slots. A sponsor
 * is included at most once even if bad data contains overlapping campaigns.
 */
export function selectSponsorCampaigns(
  candidates: readonly SponsorCampaignCandidate[],
  request: SponsorSlotRequest,
): SponsorCampaignCandidate[] {
  const selected: SponsorCampaignCandidate[] = [];
  const selectedSponsorIds = new Set<string>();
  const capacity = sponsorPlacementDefinitions[request.placement].maxItems;

  for (const { candidate } of rankEligibleCampaigns(candidates, request)) {
    if (selectedSponsorIds.has(candidate.sponsorId)) continue;

    selected.push(candidate);
    selectedSponsorIds.add(candidate.sponsorId);
    if (capacity !== null && selected.length === capacity) break;
  }

  return selected;
}

/**
 * Resolves a direct-sponsor campaign without random reshuffling. The same viewer sees a
 * stable choice for a slot/day, while campaigns with higher weights receive proportionally
 * more viewers. Frequency-cap counts must be computed by the repository, never trusted
 * from the browser.
 */
export function selectSponsorCampaign(
  candidates: readonly SponsorCampaignCandidate[],
  request: SponsorSlotRequest,
): SponsorCampaignCandidate | null {
  return selectSponsorCampaigns(candidates, request)[0] ?? null;
}

