import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import {
  detectSponsorLogoMimeType,
  SharpSponsorLogoImageProcessor,
  SponsorLogoProcessingError,
} from './sponsor-logo-image-processor.js';

test('detects only the supported raster signatures', async () => {
  const png = await sharp({
    create: { width: 20, height: 10, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 0.5 } },
  }).png().toBuffer();
  const jpeg = await sharp({
    create: { width: 20, height: 10, channels: 3, background: { r: 10, g: 20, b: 30 } },
  }).jpeg().toBuffer();
  const webp = await sharp(png).webp().toBuffer();

  assert.equal(detectSponsorLogoMimeType(png), 'image/png');
  assert.equal(detectSponsorLogoMimeType(jpeg), 'image/jpeg');
  assert.equal(detectSponsorLogoMimeType(webp), 'image/webp');
  assert.equal(detectSponsorLogoMimeType(Buffer.from('<svg></svg>')), null);
});

test('normalizes a wide transparent logo into a bounded metadata-free WebP master', async () => {
  const source = await sharp({
    create: {
      width: 1800,
      height: 600,
      channels: 4,
      background: { r: 20, g: 120, b: 80, alpha: 0.35 },
    },
  }).png().withMetadata({ exif: { IFD0: { Copyright: 'private upload metadata' } } }).toBuffer();

  const output = await new SharpSponsorLogoImageProcessor().createMaster(source, 'image/png');
  const metadata = await sharp(output.body).metadata();

  assert.equal(metadata.format, 'webp');
  assert.equal(output.widthPx, 1024);
  assert.ok(output.heightPx <= 1024);
  assert.equal(metadata.hasAlpha, true);
  assert.equal(metadata.exif, undefined);
});

test('rejects a file whose bytes do not match its declared MIME type', async () => {
  const source = await sharp({
    create: { width: 20, height: 10, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 1 } },
  }).png().toBuffer();

  await assert.rejects(
    () => new SharpSponsorLogoImageProcessor().createMaster(source, 'image/jpeg'),
    (error: unknown) => error instanceof SponsorLogoProcessingError
      && error.safeMessage.includes('does not match'),
  );
});
