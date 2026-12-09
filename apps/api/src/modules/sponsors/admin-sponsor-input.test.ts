import assert from 'node:assert/strict';
import test from 'node:test';
import {
  prepareSponsorCampaignDraft,
  sponsorLogoMetadataSchema,
  sponsorLogoUploadPolicy,
} from './admin-sponsor-input.js';

const campaignInput = {
  sponsorId: '72a5660a-31c1-4acc-b92e-870af0a5399d',
  predictionGameId: '5f6b4ed4-54fd-460f-8a80-b3b741340b4f',
  level: 'gold',
  placement: 'match_native_card',
  startsAt: '2026-10-15T08:00:00.000Z',
  endsAt: '2026-10-16T08:00:00.000Z',
  destinationUrl: '',
};

test('expands the small admin campaign form with package-owned defaults', () => {
  const draft = prepareSponsorCampaignDraft(campaignInput, {
    sponsorName: 'Example Trading',
    predictionGameTitle: 'City vs United score challenge',
  });

  assert.equal(draft.status, 'draft');
  assert.equal(draft.priority, 60);
  assert.equal(draft.rotationWeight, 2);
  assert.equal(draft.destinationUrl, null);
  assert.equal(draft.name, 'Example Trading · City vs United score challenge · Gold Sponsor');
});

test('accepts only supported sponsor-logo formats within the size limit', () => {
  assert.equal(
    sponsorLogoMetadataSchema.safeParse({
      originalUrl: 's3://sponsor-uploads/logo.webp',
      mimeType: 'image/webp',
      sizeBytes: sponsorLogoUploadPolicy.maximumBytes,
    }).success,
    true,
  );
  assert.equal(sponsorLogoMetadataSchema.safeParse({
    originalUrl: 'https://cdn.example.com/logo.svg',
    mimeType: 'image/svg+xml',
    sizeBytes: 1000,
  }).success, false);
  assert.equal(
    sponsorLogoMetadataSchema.safeParse({
      originalUrl: 'https://cdn.example.com/logo.png',
      mimeType: 'image/png',
      sizeBytes: sponsorLogoUploadPolicy.maximumBytes + 1,
    }).success,
    false,
  );
  assert.equal(sponsorLogoMetadataSchema.safeParse({
    originalUrl: 'http://cdn.example.com/logo.png',
    mimeType: 'image/png',
    sizeBytes: 1000,
  }).success, false);
});

test('rejects a campaign whose end is not after its start', () => {
  assert.throws(() =>
    prepareSponsorCampaignDraft(
      { ...campaignInput, endsAt: campaignInput.startsAt },
      { sponsorName: 'Example Trading', predictionGameTitle: 'City vs United' },
    ),
  );
});

test('requires a position that belongs to the selected sponsor package', () => {
  assert.throws(() =>
    prepareSponsorCampaignDraft(
      { ...campaignInput, placement: 'partner_rail' },
      { sponsorName: 'Example Trading', predictionGameTitle: 'City vs United' },
    ),
  );
});
