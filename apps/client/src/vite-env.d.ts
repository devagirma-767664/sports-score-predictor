/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PROMOTION_PHONE?: string;
  readonly VITE_PROMOTION_EMAIL?: string;
  readonly VITE_PROMOTION_TELEGRAM_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
