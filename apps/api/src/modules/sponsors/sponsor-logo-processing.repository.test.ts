import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mapSponsorLogoJobRow,
} from './sponsor-logo-processing.repository.js';

test('maps a claimed logo job with its incremented processing attempt', () => {
  const job = mapSponsorLogoJobRow({
    id: '11111111-1111-4111-8111-111111111111',
    sponsor_id: '22222222-2222-4222-8222-222222222222',
    original_url: 's3://sponsor-uploads/logo.png',
    mime_type: 'image/png',
    source_size_bytes: 2048,
    processing_attempts: 2,
  });

  assert.equal(job.declaredMimeType, 'image/png');
  assert.equal(job.expectedSizeBytes, 2048);
  assert.equal(job.processingAttempt, 2);
});
