import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import {
  processSponsorCreative,
  SponsorCreativeValidationError,
} from './sponsor-creative-image-processor.js';

test('normalizes valid horizontal sponsor artwork to metadata-free WebP', async () => {
  const source = await sharp({
    create: { width: 1200, height: 400, channels: 4, background: '#0b63ce' },
  }).png().toBuffer();
  const result = await processSponsorCreative(source, 'gold');
  const metadata = await sharp(result.body).metadata();

  assert.equal(result.mimeType, 'image/webp');
  assert.equal(metadata.width, 1200);
  assert.equal(metadata.height, 400);
  assert.equal(metadata.exif, undefined);
});

test('accepts a vertical Silver banner and rejects a horizontal one', async () => {
  const vertical = await sharp({
    create: { width: 400, height: 1200, channels: 3, background: '#cbd5e1' },
  }).jpeg().toBuffer();
  const horizontal = await sharp({
    create: { width: 1200, height: 400, channels: 3, background: '#cbd5e1' },
  }).jpeg().toBuffer();

  const result = await processSponsorCreative(vertical, 'silver');
  assert.equal(result.widthPx, 400);
  assert.equal(result.heightPx, 1200);
  await assert.rejects(
    () => processSponsorCreative(horizontal, 'silver'),
    (error: unknown) => error instanceof SponsorCreativeValidationError,
  );
});
