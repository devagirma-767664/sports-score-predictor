import assert from 'node:assert/strict';
import test from 'node:test';
import type { SponsorLogoProcessingRepository } from './sponsor-logo-processing.repository.js';
import {
  createSponsorLogoMasterKey,
  SponsorLogoProcessingWorker,
} from './sponsor-logo-processing.worker.js';
import type {
  ProcessedSponsorLogoMaster,
  SponsorLogoImageProcessorPort,
  SponsorLogoProcessingJob,
  SponsorLogoStoragePort,
} from './sponsor-logo-processing.types.js';

const job: SponsorLogoProcessingJob = {
  logoId: '11111111-1111-4111-8111-111111111111',
  sponsorId: '22222222-2222-4222-8222-222222222222',
  originalUrl: 's3://sponsor-uploads/logo.png',
  declaredMimeType: 'image/png',
  expectedSizeBytes: 4,
  processingAttempt: 1,
};

class FakeRepository implements SponsorLogoProcessingRepository {
  next: SponsorLogoProcessingJob | null = job;
  ready: ProcessedSponsorLogoMaster | null = null;
  failure: string | null = null;

  async claimNext() { return this.next; }
  async markReady(_logoId: string, master: ProcessedSponsorLogoMaster) {
    this.ready = master;
    return true;
  }
  async markFailed(_logoId: string, errorMessage: string) {
    this.failure = errorMessage;
    return true;
  }
}

class FakeStorage implements SponsorLogoStoragePort {
  source = Buffer.from('logo');
  writtenKey: string | null = null;

  async readSource() { return this.source; }
  async writeMaster(input: { storageKey: string }) {
    this.writtenKey = input.storageKey;
    return { publicUrl: 'https://cdn.example.com/master-v1.webp' };
  }
}

const imageProcessor: SponsorLogoImageProcessorPort = {
  async createMaster() {
    return { body: Buffer.from('processed'), widthPx: 1024, heightPx: 512 };
  },
};

test('claims, processes, stores and marks a deterministic logo master ready', async () => {
  const repository = new FakeRepository();
  const storage = new FakeStorage();
  const result = await new SponsorLogoProcessingWorker(repository, storage, imageProcessor).runOnce();
  const expectedKey = `sponsors/${job.sponsorId}/logos/${job.logoId}/master-v1.webp`;

  assert.deepEqual(result, { kind: 'ready', logoId: job.logoId });
  assert.equal(storage.writtenKey, expectedKey);
  assert.equal(repository.ready?.storageKey, expectedKey);
  assert.equal(repository.ready?.widthPx, 1024);
  assert.equal(repository.failure, null);
  assert.equal(createSponsorLogoMasterKey(job.sponsorId, job.logoId), expectedKey);
});

test('marks source-size mismatches failed before image decoding or storage', async () => {
  const repository = new FakeRepository();
  const storage = new FakeStorage();
  storage.source = Buffer.from('different-size');
  let processorCalled = false;
  const worker = new SponsorLogoProcessingWorker(repository, storage, {
    async createMaster() {
      processorCalled = true;
      return { body: Buffer.alloc(0), widthPx: 1, heightPx: 1 };
    },
  });

  const result = await worker.runOnce();
  assert.equal(result.kind, 'failed');
  assert.match(repository.failure ?? '', /does not match/);
  assert.equal(processorCalled, false);
  assert.equal(storage.writtenKey, null);
});

test('returns idle without accessing storage when no logo job is available', async () => {
  const repository = new FakeRepository();
  repository.next = null;
  const storage = new FakeStorage();

  const result = await new SponsorLogoProcessingWorker(repository, storage, imageProcessor).runOnce();
  assert.deepEqual(result, { kind: 'idle' });
  assert.equal(storage.writtenKey, null);
});
