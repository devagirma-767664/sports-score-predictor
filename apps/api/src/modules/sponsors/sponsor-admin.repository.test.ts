import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mapSponsorCampaignRow,
  mapSponsorLogoRow,
  mapSponsorProfileRow,
  type SponsorCampaignRow,
  type SponsorLogoRow,
  type SponsorProfileRow,
} from './sponsor-admin.repository.js';

test('maps sponsor, pending logo and campaign database rows to API records', () => {
  const createdAt = new Date('2026-10-16T08:00:00.000Z');
  const sponsorRow: SponsorProfileRow = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Abyssinia Coffee',
    display_name_am: 'አቢሲኒያ ቡና',
    legal_name: null,
    short_description: 'Coffee for every matchday.',
    website_url: 'https://example.com',
    primary_color: '#8A4B24',
    contact_name: null,
    contact_email: null,
    contact_phone: null,
    promotion_level: 'gold',
    promotion_click_action: 'website',
    promotion_click_value: 'https://example.com',
    promotion_destination_url: 'https://example.com/',
    promotion_creative_url: 'https://cdn.example.com/profile.webp',
    promotion_creative_width_px: 1200,
    promotion_creative_height_px: 400,
    promotion_creative_mime_type: 'image/webp',
    promotion_creative_source_size_bytes: 12345,
    logo_ready: false,
    is_active: true,
    created_at: createdAt,
    updated_at: createdAt,
  };
  const logoRow: SponsorLogoRow = {
    id: '22222222-2222-4222-8222-222222222222',
    sponsor_id: sponsorRow.id,
    original_url: 's3://sponsor-uploads/coffee.png',
    processed_url: null,
    mime_type: 'image/png',
    source_size_bytes: 12345,
    width_px: null,
    height_px: null,
    processing_status: 'pending',
    error_message: null,
    created_at: createdAt,
  };
  const campaignRow: SponsorCampaignRow = {
    id: '33333333-3333-4333-8333-333333333333',
    sponsor_id: sponsorRow.id,
    sponsor_name: sponsorRow.name,
    prediction_game_id: '44444444-4444-4444-8444-444444444444',
    prediction_game_title: 'Derby score challenge',
    name: 'Abyssinia Coffee · Derby score challenge · Gold Sponsor',
    level: 'gold',
    placement: 'match_native_card',
    status: 'draft',
    priority: 60,
    rotation_weight: 2,
    starts_at: createdAt,
    ends_at: new Date('2026-10-20T08:00:00.000Z'),
    destination_url: 'https://example.com/matchday',
    agreed_price: '25000.00',
    currency: 'ETB',
    payment_status: 'paid',
    click_action: 'website',
    click_value: 'https://example.com/matchday',
    creative_url: 'https://cdn.example.com/campaign.webp',
    creative_width_px: 1200,
    creative_height_px: 400,
    logo_ready: true,
    frequency_cap_per_day: null,
    created_at: createdAt,
    updated_at: createdAt,
  };

  assert.equal(mapSponsorProfileRow(sponsorRow).displayNameAm, 'አቢሲኒያ ቡና');
  assert.equal(mapSponsorProfileRow(sponsorRow).readyForAssignment, false);
  assert.equal(mapSponsorLogoRow(logoRow).sourceSizeBytes, 12345);
  assert.equal(mapSponsorLogoRow(logoRow).processingStatus, 'pending');
  assert.equal(mapSponsorCampaignRow(campaignRow).priority, 60);
  assert.equal(mapSponsorCampaignRow(campaignRow).startsAt, '2026-10-16T08:00:00.000Z');
});
