import { z } from 'zod';
import { sponsorLevelKeys, sponsorPlacementKeys } from '@kickoff/shared';
import {
  getBookablePlacementsForLevel,
  getSponsorCampaignDefaults,
  sponsorLevelDefinitions,
} from './sponsorship-levels.js';

const optionalText = (maximum: number) => z.string().trim().max(maximum).optional().or(z.literal(''));

export const sponsorLogoUploadPolicy = {
  maximumBytes: 5 * 1024 * 1024,
  acceptedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'] as const,
  generatedMasterSize: 1024,
} as const;

export const sponsorCreativeUploadPolicy = {
  maximumBytes: 8 * 1024 * 1024,
  acceptedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'] as const,
  maximumDimension: 1800,
} as const;

export const createSponsorInputSchema = z.object({
  name: z.string().trim().min(2).max(160),
  displayNameAm: z
    .string()
    .trim()
    .max(160)
    .regex(/^[^A-Za-z]*[\u1200-\u137f][^A-Za-z]*$/u, 'Use reviewed Amharic text without Latin letters.')
    .optional()
    .or(z.literal('')),
  legalName: optionalText(200),
  shortDescription: z.string().trim().min(10).max(240),
  websiteUrl: z.string().url().optional().or(z.literal('')),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().or(z.literal('')),
  contactName: optionalText(120),
  contactEmail: z.string().email().optional().or(z.literal('')),
  contactPhone: optionalText(32),
  promotionLevel: z.enum(sponsorLevelKeys),
  promotionClickAction: z.enum(['phone', 'telegram', 'whatsapp', 'website', 'location']),
  promotionClickValue: z.string().trim().min(1).max(2_000),
}).strict();

/** A registered sponsor already owns the package and click-through details. */
export const assignRegisteredSponsorInputSchema = z.object({
  sponsorId: z.string().uuid(),
  predictionGameId: z.string().uuid(),
  placement: z.enum(sponsorPlacementKeys),
}).strict();

export const createSponsorCampaignInputSchema = z
  .object({
    sponsorId: z.string().uuid(),
    predictionGameId: z.string().uuid(),
    level: z.enum(sponsorLevelKeys),
    placement: z.enum(sponsorPlacementKeys),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    destinationUrl: z.string().url().optional().or(z.literal('')),
    agreedPrice: z.coerce.number().min(0).max(100_000_000).default(0),
    currency: z.string().trim().length(3).default('ETB'),
    paymentStatus: z.enum(['unpaid', 'partly_paid', 'paid']).default('unpaid'),
    clickAction: z.enum(['phone', 'telegram', 'whatsapp', 'website', 'location']).default('website'),
    clickValue: z.string().trim().max(2_000).optional().or(z.literal('')),
  }).strict()
  .refine((value) => value.endsAt > value.startsAt, {
    message: 'Campaign end time must be after its start time.',
    path: ['endsAt'],
  })
  .refine((value) => getBookablePlacementsForLevel(value.level).includes(value.placement), {
    message: 'Choose a valid display position for this sponsor package.',
    path: ['placement'],
  });

export const sponsorLogoMetadataSchema = z.object({
  originalUrl: z.string().trim().url().max(2_000).refine((value) => {
    const protocol = new URL(value).protocol;
    return protocol === 'https:' || protocol === 's3:';
  }, 'Use an HTTPS or S3 object-storage URL.'),
  mimeType: z.enum(sponsorLogoUploadPolicy.acceptedMimeTypes),
  sizeBytes: z.number().int().positive().max(sponsorLogoUploadPolicy.maximumBytes),
}).strict();

export interface SponsorCampaignDraftContext {
  sponsorName: string;
  predictionGameTitle: string;
}

function campaignName(context: SponsorCampaignDraftContext, levelLabel: string): string {
  const suffix = ` · ${levelLabel}`;
  const descriptiveName = `${context.sponsorName} · ${context.predictionGameTitle}`;

  return `${descriptiveName.slice(0, 160 - suffix.length).trimEnd()}${suffix}`;
}

/**
 * Converts the deliberately small admin form into a complete draft persistence model.
 * Priority, weight, cap, status and name are owned by the package preset, not the form.
 */
export function prepareSponsorCampaignDraft(rawInput: unknown, context: SponsorCampaignDraftContext) {
  const input = createSponsorCampaignInputSchema.parse(rawInput);
  const levelDefinition = sponsorLevelDefinitions[input.level];

  return {
    ...input,
    destinationUrl: buildDestinationUrl(input.clickAction, input.clickValue || input.destinationUrl || ''),
    clickValue: input.clickValue || input.destinationUrl || null,
    currency: input.currency.toLocaleUpperCase(),
    name: campaignName(context, levelDefinition.label),
    status: 'draft' as const,
    ...getSponsorCampaignDefaults(input.level),
  };
}

export function buildDestinationUrl(action: 'phone' | 'telegram' | 'whatsapp' | 'website' | 'location', rawValue: string): string | null {
  const value = rawValue.trim();
  if (!value) return null;
  if (action === 'phone') {
    const phone = value.replace(/[^+\d]/gu, '');
    return phone ? `tel:${phone}` : null;
  }
  if (action === 'telegram') {
    const username = value.replace(/^https?:\/\/t\.me\//iu, '').replace(/^@/u, '').replace(/\s/gu, '');
    return username ? `https://t.me/${username}` : null;
  }
  if (action === 'whatsapp') {
    const phone = value.replace(/\D/gu, '');
    return phone ? `https://wa.me/${phone}` : null;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

