import type { AdminPredictionGame, GameArchiveReadiness, PredictionGameStatus } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import { canTransitionGame } from './game-lifecycle.js';
import type { AdminGameListResult, AdminGameRepository } from './admin-game.repository.js';
import type {
  AdminGameListQuery,
  CreateGameDraftInput,
  EditPublishedGameFields,
  PatchGameDraftInput,
  UpdateGameDraftInput,
} from './admin-game.types.js';

export interface AdminGameServicePort {
  listGames(query: AdminGameListQuery): Promise<AdminGameListResult>;
  getGame(gameId: string): Promise<AdminPredictionGame>;
  createDraft(input: CreateGameDraftInput, actorId: string): Promise<AdminPredictionGame>;
  updateDraft(gameId: string, patch: PatchGameDraftInput, actorId: string): Promise<AdminPredictionGame>;
  publishGame(gameId: string, winnerLimit: number, actorId: string): Promise<AdminPredictionGame>;
  editPublishedGame(gameId: string, input: EditPublishedGameFields, actorId: string): Promise<AdminPredictionGame>;
  lockGame(gameId: string, actorId: string): Promise<AdminPredictionGame>;
  cancelGame(gameId: string, reason: string, actorId: string): Promise<AdminPredictionGame>;
  getArchiveReadiness(gameId: string): Promise<GameArchiveReadiness>;
  archiveCompletedGame(gameId: string, actorId: string): Promise<void>;
  deleteGame(gameId: string, actorId: string): Promise<void>;
}

export interface AdminGameServiceOptions {
  now?: () => Date;
}

export class AdminGameService implements AdminGameServicePort {
  private readonly now: () => Date;

  constructor(
    private readonly repository: AdminGameRepository,
    options: AdminGameServiceOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
  }

  listGames(query: AdminGameListQuery): Promise<AdminGameListResult> {
    return this.repository.listGames({ ...query, search: query.search?.trim() || null });
  }

  async getGame(gameId: string): Promise<AdminPredictionGame> {
    const game = await this.repository.findGameById(gameId);
    if (!game) throw gameNotFound();
    return game;
  }

  async createDraft(input: CreateGameDraftInput, actorId: string): Promise<AdminPredictionGame> {
    const fixture = await this.repository.findFixtureCandidate(input.matchId);
    if (!fixture) throw new ApiError(404, 'FIXTURE_NOT_FOUND', 'The selected fixture was not found.');
    if (fixture.status !== 'scheduled') {
      throw new ApiError(409, 'FIXTURE_NOT_AVAILABLE', 'Only a scheduled fixture can become a prediction game.');
    }

    validateWindow(input.opensAt, input.predictionDeadlineAt, fixture.kickoffAt, this.now());
    const game = await this.repository.createDraft(normalizeDraft(input), actorId);
    if (!game) {
      throw new ApiError(409, 'GAME_ALREADY_EXISTS', 'A prediction game already exists for this fixture.');
    }
    return game;
  }

  async updateDraft(
    gameId: string,
    patch: PatchGameDraftInput,
    actorId: string,
  ): Promise<AdminPredictionGame> {
    const current = await this.getGame(gameId);
    if (current.status !== 'draft') throw invalidTransition(current.status, 'draft edit');

    const next: UpdateGameDraftInput = {
      title: patch.title ?? current.title,
      titleAm: patch.titleAm === undefined ? current.titleAm : patch.titleAm,
      opensAt: patch.opensAt ?? new Date(current.opensAt),
      predictionDeadlineAt: patch.predictionDeadlineAt ?? new Date(current.predictionDeadlineAt),
      isFeatured: patch.isFeatured ?? current.isFeatured,
    };
    validateWindow(next.opensAt, next.predictionDeadlineAt, new Date(current.match.kickoffAt), this.now());

    const updated = await this.repository.updateDraft(gameId, normalizeUpdate(next), actorId);
    if (!updated) throw concurrentChange();
    return updated;
  }

  async publishGame(gameId: string, winnerLimit: number, actorId: string): Promise<AdminPredictionGame> {
    if (!Number.isInteger(winnerLimit) || winnerLimit < 1 || winnerLimit > 5) {
      throw new ApiError(400, 'INVALID_WINNER_LIMIT', 'Choose between one and five winners.');
    }
    const game = await this.getGame(gameId);
    if (!canTransitionGame(game.status, 'published')) throw invalidTransition(game.status, 'published');
    if (game.match.status !== 'scheduled') {
      throw new ApiError(409, 'FIXTURE_NOT_AVAILABLE', 'Only a scheduled fixture can be published.');
    }

    const now = this.now();
    validateWindow(
      new Date(game.opensAt),
      new Date(game.predictionDeadlineAt),
      new Date(game.match.kickoffAt),
      now,
    );
    requireAmharic(game.titleAm, 'game title');
    requireAmharic(game.match.competitionNameAm, 'competition name');
    requireAmharic(game.match.homeTeam.nameAm, 'home-team name');
    requireAmharic(game.match.awayTeam.nameAm, 'away-team name');

    const published = await this.repository.publishGame({
      gameId,
      actorId,
      publishedAt: now,
      expectedUpdatedAt: new Date(game.updatedAt),
      winnerLimit,
    });
    if (!published) throw concurrentChange();
    return published;
  }

  async editPublishedGame(
    gameId: string,
    input: EditPublishedGameFields,
    actorId: string,
  ): Promise<AdminPredictionGame> {
    const current = await this.getGame(gameId);
    if (current.status !== 'published' || Boolean(current.match.providerId)) {
      throw invalidTransition(current.status, 'published game edit');
    }
    const now = this.now();
    if (new Date(current.match.kickoffAt).getTime() <= now.getTime()) {
      throw new ApiError(409, 'GAME_EDIT_CLOSED', 'A game cannot be edited after kickoff.');
    }
    if (input.kickoffAt.getTime() <= now.getTime()) {
      throw new ApiError(400, 'FIXTURE_KICKOFF_MUST_BE_FUTURE', 'The new kickoff must be in the future.');
    }
    if (input.homeTeamName.trim().toLocaleLowerCase() === input.awayTeamName.trim().toLocaleLowerCase()) {
      throw new ApiError(400, 'FIXTURE_TEAMS_MUST_DIFFER', 'The home and away teams must be different.');
    }

    const normalized: EditPublishedGameFields = {
      competitionName: input.competitionName.trim(),
      competitionNameAm: requireAmharic(input.competitionNameAm.trim(), 'competition name'),
      homeTeamName: input.homeTeamName.trim(),
      homeTeamNameAm: requireAmharic(input.homeTeamNameAm.trim(), 'home-team name'),
      homeTeamCrestUrl: input.homeTeamCrestUrl?.trim() || null,
      awayTeamName: input.awayTeamName.trim(),
      awayTeamNameAm: requireAmharic(input.awayTeamNameAm.trim(), 'away-team name'),
      awayTeamCrestUrl: input.awayTeamCrestUrl?.trim() || null,
      kickoffAt: input.kickoffAt,
    };
    const title = `${normalized.homeTeamName} vs ${normalized.awayTeamName} Score Challenge`;
    const titleAm = `${normalized.homeTeamNameAm} ከ ${normalized.awayTeamNameAm} የውጤት ግምት`;
    const outcome = await this.repository.editPublishedGame({
      ...normalized,
      gameId,
      actorId,
      title,
      titleAm,
      expectedUpdatedAt: new Date(current.updatedAt),
    });
    if (outcome.kind === 'updated') return outcome.game;
    if (outcome.kind === 'not_found') throw gameNotFound();
    if (outcome.kind === 'has_predictions') {
      throw new ApiError(
        409,
        'GAME_EDIT_BLOCKED',
        'This game already has predictions. Deactivate it and publish a corrected game instead.',
      );
    }
    throw concurrentChange();
  }

  lockGame(gameId: string, actorId: string): Promise<AdminPredictionGame> {
    return this.transition(gameId, 'locked', actorId, null);
  }

  cancelGame(gameId: string, reason: string, actorId: string): Promise<AdminPredictionGame> {
    return this.transition(gameId, 'cancelled', actorId, reason.trim());
  }

  async getArchiveReadiness(gameId: string): Promise<GameArchiveReadiness> {
    const readiness = await this.repository.getArchiveReadiness(gameId);
    if (!readiness) throw gameNotFound();
    return readiness;
  }

  async archiveCompletedGame(gameId: string, actorId: string): Promise<void> {
    const outcome = await this.repository.archiveCompletedGame(gameId, actorId, this.now());
    if (outcome === 'archived') return;
    if (outcome === 'not_found') throw gameNotFound();
    if (outcome === 'not_completed') {
      throw new ApiError(409, 'GAME_NOT_COMPLETED', 'Only a completed game can be moved to records.');
    }
    throw new ApiError(
      409,
      'TELEGRAM_DELIVERY_PENDING',
      'The winner banner and private winner details must both be delivered to Telegram first.',
    );
  }

  async deleteGame(gameId: string, actorId: string): Promise<void> {
    const outcome = await this.repository.deleteGame(gameId, actorId);
    if (outcome === 'deleted') return;
    if (outcome === 'not_found') throw gameNotFound();
    throw new ApiError(
      409,
      'GAME_DELETE_BLOCKED',
      'This game has protected activity. An unpublished draft can be removed before any participant activity; a completed game can be deleted only when no exact-score participant was found.',
    );
  }

  private async transition(
    gameId: string,
    nextStatus: PredictionGameStatus,
    actorId: string,
    reason: string | null,
  ): Promise<AdminPredictionGame> {
    const game = await this.getGame(gameId);
    if (!canTransitionGame(game.status, nextStatus)) throw invalidTransition(game.status, nextStatus);

    const transitioned = await this.repository.transitionGame({
      gameId,
      actorId,
      expectedStatus: game.status,
      nextStatus,
      reason,
    });
    if (!transitioned) throw concurrentChange();
    return transitioned;
  }
}

function validateWindow(opensAt: Date, deadline: Date, kickoff: Date, now: Date): void {
  if (
    Number.isNaN(opensAt.getTime())
    || Number.isNaN(deadline.getTime())
    || Number.isNaN(kickoff.getTime())
    || opensAt.getTime() >= deadline.getTime()
  ) {
    throw new ApiError(400, 'INVALID_GAME_WINDOW', 'The prediction deadline must be after the opening time.');
  }
  if (deadline.getTime() > kickoff.getTime()) {
    throw new ApiError(400, 'DEADLINE_AFTER_KICKOFF', 'The prediction deadline cannot be after kickoff.');
  }
  if (deadline.getTime() <= now.getTime()) {
    throw new ApiError(400, 'DEADLINE_IN_PAST', 'The prediction deadline must be in the future.');
  }
}

function normalizeDraft(input: CreateGameDraftInput): CreateGameDraftInput {
  return { ...input, ...normalizeText(input) };
}

function normalizeUpdate(input: UpdateGameDraftInput): UpdateGameDraftInput {
  return { ...input, ...normalizeText(input) };
}

function normalizeText(input: { title: string; titleAm: string | null }): Pick<UpdateGameDraftInput, 'title' | 'titleAm'> {
  return {
    title: input.title.trim(),
    titleAm: input.titleAm?.trim() || null,
  };
}

function requireAmharic(value: string | null, field: string): string {
  if (!value) {
    throw new ApiError(409, 'AMHARIC_COPY_REQUIRED', `A reviewed Amharic ${field} is required before publication.`);
  }
  return value;
}

function gameNotFound(): ApiError {
  return new ApiError(404, 'GAME_NOT_FOUND', 'The prediction game was not found.');
}

function invalidTransition(current: PredictionGameStatus, requested: string): ApiError {
  return new ApiError(
    409,
    'INVALID_GAME_TRANSITION',
    `A ${current} game cannot transition to ${requested}.`,
  );
}

function concurrentChange(): ApiError {
  return new ApiError(409, 'GAME_CHANGED_RETRY', 'The prediction game changed. Reload it and try again.');
}
