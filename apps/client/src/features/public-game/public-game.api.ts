import type {
  GuestPredictionReceipt,
  PublicPredictionGame,
  PublicSponsorPlacementKey,
  SponsorPlacementResponse,
  SubmitGuestPredictionInput,
} from '@kickoff/shared';

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}

export class PublicApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'PublicApiError';
  }
}

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/u, '');

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      Accept: 'application/json',
      ...init?.headers,
    },
  });

  const body = await response.json().catch(() => null) as T | ApiErrorBody | null;
  if (!response.ok) {
    const error = body as ApiErrorBody | null;
    throw new PublicApiError(
      error?.error?.code ?? 'REQUEST_FAILED',
      error?.error?.message ?? 'The request could not be completed.',
      response.status,
    );
  }

  return body as T;
}

export async function fetchPublicGames(signal?: AbortSignal): Promise<PublicPredictionGame[]> {
  const response = await requestJson<{ data: { games: PublicPredictionGame[] } }>(
    '/api/v1/games?limit=20',
    { signal, cache: 'no-store' },
  );
  return response.data.games;
}

export async function fetchSponsorPlacement(
  gameId: string,
  placement: PublicSponsorPlacementKey,
  signal?: AbortSignal,
): Promise<SponsorPlacementResponse> {
  const response = await requestJson<{ data: SponsorPlacementResponse }>(
    `/api/v1/games/${gameId}/sponsor-slots/${placement}?device=mobile`,
    { signal },
  );
  return response.data;
}

export async function submitPrediction(
  gameId: string,
  input: SubmitGuestPredictionInput,
  idempotencyKey: string,
): Promise<GuestPredictionReceipt> {
  const response = await requestJson<{ data: { prediction: GuestPredictionReceipt } }>(
    `/api/v1/games/${gameId}/predictions`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(input),
    },
  );
  return response.data.prediction;
}

export function recordSponsorEvent(
  eventKind: 'impression' | 'click',
  impressionId: string,
): void {
  void fetch(`${apiBaseUrl}/api/v1/sponsor-events`, {
    method: 'POST',
    credentials: 'include',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventKind, impressionId }),
  }).catch(() => undefined);
}
