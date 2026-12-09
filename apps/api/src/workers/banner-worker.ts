import { env } from '../config/env.js';
import { SharpBannerRenderer } from '../modules/banners/banner-renderer.js';
import { BannerWorker } from '../modules/banners/banner.worker.js';
import { PostgresBannerWorkerRepository } from '../modules/banners/banner-worker.repository.js';
import { createBannerStorage } from '../modules/assets/asset-storage.module.js';
import { runWorkerLoop } from './worker-loop.js';

const worker = new BannerWorker(
  new PostgresBannerWorkerRepository(),
  new SharpBannerRenderer(env.BANNER_FONT_FILE),
  createBannerStorage(),
);

void runWorkerLoop('banner-worker', worker);
