import type { SponsorHousePromotion, SponsorPlacementKey } from '@kickoff/shared';
import type { SponsorCampaignCandidate, SponsorSlotRequest } from './campaign-selection.js';
import { selectSponsorCampaigns } from './campaign-selection.js';
import { sponsorPlacementDefinitions } from './sponsorship-levels.js';

export interface SelectedSponsorInventoryItem {
  kind: 'campaign';
  slotIndex: number;
  campaign: SponsorCampaignCandidate;
}

export type SponsorInventoryItem = SelectedSponsorInventoryItem | SponsorHousePromotion;

function contactUrl(placement: SponsorPlacementKey, slotIndex: number): string {
  const query = new URLSearchParams({
    interest: 'sponsorship',
    placement,
    slot: String(slotIndex + 1),
  });

  return `/contact?${query.toString()}`;
}

function createHousePromotion(
  placement: SponsorPlacementKey,
  slotIndex: number,
  template: string,
): SponsorHousePromotion {
  return {
    kind: 'house_promotion',
    slotIndex,
    placement,
    headlineKey: 'sponsor.advertiseHere',
    descriptionKey: 'sponsor.reachFans',
    callToActionKey: 'sponsor.viewPackages',
    destinationUrl: contactUrl(placement, slotIndex),
    template,
  };
}

/**
 * Resolves every position in a placement. Unfilled public-page positions become
 * clickable house promotions; non-clickable generated artwork simply omits branding.
 */
export function resolveSponsorInventory(
  candidates: readonly SponsorCampaignCandidate[],
  request: SponsorSlotRequest,
): SponsorInventoryItem[] {
  const definition = sponsorPlacementDefinitions[request.placement];
  const selected = selectSponsorCampaigns(candidates, request);
  const items: SponsorInventoryItem[] = selected.map((campaign, slotIndex) => ({
    kind: 'campaign',
    slotIndex,
    campaign,
  }));

  if (definition.emptyState === 'omit' || definition.maxItems === null) return items;

  for (let slotIndex = items.length; slotIndex < definition.maxItems; slotIndex += 1) {
    items.push(createHousePromotion(request.placement, slotIndex, definition.template));
  }

  return items;
}
