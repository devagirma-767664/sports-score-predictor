import assert from 'node:assert/strict';
import test from 'node:test';
import type { AdminPredictionGame } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import type {
  AdminGameListResult,
  AdminGameRepository,
  FixtureCandidate,
} from './admin-game.repository.js';
import { AdminGameService } from './admin-game.service.js';
import type {
  AdminGameListQuery,
  CreateGameDraftInput,
  EditPublishedGameInput,
  PublishGameInput,
  TransitionGameInput,
  UpdateGameDraftInput,
} from './admin-game.types.js';

const game: AdminPredictionGame = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Matchday Challenge',
  titleAm: 'የጨዋታ ቀን ውድድር',
  status: 'draft',
  opensAt: '2026-10-16T08:00:00.000Z',
  predictionDeadlineAt: '2026-10-20T15:55:00.000Z',
  isFeatured: true,
  winnerLimit: 1,
  publishedAt: null,
  amharicCopyReviewedAt: null,
  createdAt: '2026-10-15T10:00:00.000Z',
  updatedAt: '2026-10-15T10:00:00.000Z',
  match: {
    id: '22222222-2222-4222-8222-222222222222',
    competitionName: 'Premier League',
    competitionNameAm: 'ፕሪሚየር ሊግ',
    homeTeam: {
      id: '33333333-3333-4333-8333-333333333333',
      name: 'Arsenal',
      nameAm: 'አርሰናል',
      crestUrl: null,
    },
    awayTeam: {
      id: '44444444-4444-4444-8444-444444444444',
      name: 'Chelsea',
      nameAm: 'ቼልሲ',
      crestUrl: null,
    },
    kickoffAt: '2026-10-20T16:00:00.000Z',
    status: 'scheduled',
  },
};

class FakeAdminGameRepository implements AdminGameRepository {
  editResult: Awaited<ReturnType<AdminGameRepository['editPublishedGame']>> = { kind: 'updated', game: { ...game, status: 'published' } };
  receivedEdit: EditPublishedGameInput | null = null;
  async editPublishedGame(input: EditPublishedGameInput) { this.receivedEdit = input; return this.editResult; }
  deleteOutcome: 'deleted' | 'not_found' | 'has_activity' = 'deleted';
  async deleteGame() { return this.deleteOutcome; }
  archiveReadiness: Awaited<ReturnType<AdminGameRepository['getArchiveReadiness']>> = {
    gameId: game.id,
    status: 'ready',
  };
  archiveOutcome: Awaited<ReturnType<AdminGameRepository['archiveCompletedGame']>> = 'archived';
  async getArchiveReadiness() { return this.archiveReadiness; }
  async archiveCompletedGame() { return this.archiveOutcome; }
  storedGame: AdminPredictionGame | null = game;
  fixture: FixtureCandidate | null = {
    id: game.match.id,
    status: 'scheduled',
    kickoffAt: new Date(game.match.kickoffAt),
  };
  createResult: AdminPredictionGame | null = game;
  updateResult: AdminPredictionGame | null = game;
  publishResult: AdminPredictionGame | null = { ...game, status: 'published' };
  transitionResult: AdminPredictionGame | null = { ...game, status: 'locked' };
  receivedCreate: CreateGameDraftInput | null = null;
  receivedUpdate: UpdateGameDraftInput | null = null;
  receivedPublish: PublishGameInput | null = null;
  receivedTransition: TransitionGameInput | null = null;

  async listGames(_query: AdminGameListQuery): Promise<AdminGameListResult> {
    return { games: this.storedGame ? [this.storedGame] : [], total: this.storedGame ? 1 : 0 };
  }
  async findGameById(): Promise<AdminPredictionGame | null> { return this.storedGame; }
  async findFixtureCandidate(): Promise<FixtureCandidate | null> { return this.fixture; }
  async createDraft(input: CreateGameDraftInput): Promise<AdminPredictionGame | null> {
    this.receivedCreate = input;
    return this.createResult;
  }
  async updateDraft(
    _gameId: string,
    input: UpdateGameDraftInput,
  ): Promise<AdminPredictionGame | null> {
    this.receivedUpdate = input;
    return this.updateResult;
  }
  async publishGame(input: PublishGameInput): Promise<AdminPredictionGame | null> {
    this.receivedPublish = input;
    return this.publishResult;
  }
  async transitionGame(input: TransitionGameInput): Promise<AdminPredictionGame | null> {
    this.receivedTransition = input;
    return this.transitionResult;
  }
}

function service(repository: AdminGameRepository): AdminGameService {
  return new AdminGameService(repository, {
    now: () => new Date('2026-10-15T10:00:00.000Z'),
  });
}

function createInput(): CreateGameDraftInput {
  return {
    matchId: game.match.id,
    title: ' Matchday Challenge ',
    titleAm: ' የጨዋታ ቀን ውድድር ',
    opensAt: new Date(game.opensAt),
    predictionDeadlineAt: new Date(game.predictionDeadlineAt),
    isFeatured: true,
  };
}

test('creates a normalized draft for a scheduled fixture with a valid window', async () => {
  const repository = new FakeAdminGameRepository();
  const result = await service(repository).createDraft(createInput(), 'staff-1');

  assert.equal(result.id, game.id);
  assert.equal(repository.receivedCreate?.title, 'Matchday Challenge');
  assert.equal(repository.receivedCreate?.titleAm, 'የጨዋታ ቀን ውድድር');
});

test('rejects a draft whose deadline is after kickoff', async () => {
  const repository = new FakeAdminGameRepository();
  const input = createInput();
  input.predictionDeadlineAt = new Date(new Date(game.match.kickoffAt).getTime() + 1);

  await assert.rejects(
    () => service(repository).createDraft(input, 'staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'DEADLINE_AFTER_KICKOFF',
  );
  assert.equal(repository.receivedCreate, null);
});

test('allows the prediction deadline to close exactly at kickoff', async () => {
  const repository = new FakeAdminGameRepository();
  const input = createInput();
  input.predictionDeadlineAt = new Date(game.match.kickoffAt);

  await service(repository).createDraft(input, 'staff-1');
  assert.equal(repository.receivedCreate?.predictionDeadlineAt.toISOString(), game.match.kickoffAt);
});

test('merges a partial patch while preserving the remaining draft fields', async () => {
  const repository = new FakeAdminGameRepository();
  await service(repository).updateDraft(game.id, { isFeatured: false }, 'staff-1');

  assert.equal(repository.receivedUpdate?.title, game.title);
  assert.equal(repository.receivedUpdate?.isFeatured, false);
  assert.equal(repository.receivedUpdate?.predictionDeadlineAt.toISOString(), game.predictionDeadlineAt);
});

test('publishes reviewed Amharic copy without creating a match-promotion banner job', async () => {
  const repository = new FakeAdminGameRepository();
  const result = await service(repository).publishGame(game.id, 3, 'staff-1');

  assert.equal(result.status, 'published');
  assert.equal(repository.receivedPublish?.expectedUpdatedAt.toISOString(), game.updatedAt);
  assert.deepEqual(Object.keys(repository.receivedPublish ?? {}).sort(), [
    'actorId', 'expectedUpdatedAt', 'gameId', 'publishedAt', 'winnerLimit',
  ]);
});

test('blocks publication until every dynamic Amharic field is available', async () => {
  const repository = new FakeAdminGameRepository();
  repository.storedGame = {
    ...game,
    match: { ...game.match, competitionNameAm: null },
  };

  await assert.rejects(
    () => service(repository).publishGame(game.id, 1, 'staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'AMHARIC_COPY_REQUIRED',
  );
  assert.equal(repository.receivedPublish, null);
});

test('requires a publish-time winner limit that the announcement can display', async () => {
  const repository = new FakeAdminGameRepository();
  await assert.rejects(
    () => service(repository).publishGame(game.id, 6, 'staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'INVALID_WINNER_LIMIT',
  );
  assert.equal(repository.receivedPublish, null);
});

test('locks a published game and rejects an invalid lifecycle transition', async () => {
  const repository = new FakeAdminGameRepository();
  repository.storedGame = { ...game, status: 'published' };
  repository.transitionResult = { ...game, status: 'locked' };

  const locked = await service(repository).lockGame(game.id, 'staff-1');
  assert.equal(locked.status, 'locked');
  assert.equal(repository.receivedTransition?.expectedStatus, 'published');

  repository.storedGame = { ...game, status: 'completed' };
  await assert.rejects(
    () => service(repository).cancelGame(game.id, 'Incorrect fixture', 'staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'INVALID_GAME_TRANSITION',
  );
});

test('edits a prediction-free published manual game without creating a promotion banner', async () => {
  const repository = new FakeAdminGameRepository();
  repository.storedGame = { ...game, status: 'published' };

  const updated = await service(repository).editPublishedGame(game.id, {
    competitionName: 'Premier League', competitionNameAm: 'ፕሪሚየር ሊግ',
    homeTeamName: 'Liverpool', homeTeamNameAm: 'ሊቨርፑል', homeTeamCrestUrl: 'https://assets.example.com/liverpool.png',
    awayTeamName: 'Arsenal', awayTeamNameAm: 'አርሰናል', awayTeamCrestUrl: 'https://assets.example.com/arsenal.png',
    kickoffAt: new Date('2026-10-21T16:00:00.000Z'),
  }, 'staff-1');

  assert.equal(updated.status, 'published');
  assert.equal(repository.receivedEdit?.title, 'Liverpool vs Arsenal Score Challenge');
  assert.equal(repository.receivedEdit?.titleAm, 'ሊቨርፑል ከ አርሰናል የውጤት ግምት');
  assert.equal('bannerSpec' in (repository.receivedEdit ?? {}), false);
});

test('blocks a published game edit after predictions exist', async () => {
  const repository = new FakeAdminGameRepository();
  repository.storedGame = { ...game, status: 'published' };
  repository.editResult = { kind: 'has_predictions' };

  await assert.rejects(
    () => service(repository).editPublishedGame(game.id, {
      competitionName: 'Premier League', competitionNameAm: 'ፕሪሚየር ሊግ',
      homeTeamName: 'Liverpool', homeTeamNameAm: 'ሊቨርፑል', homeTeamCrestUrl: null,
      awayTeamName: 'Arsenal', awayTeamNameAm: 'አርሰናል', awayTeamCrestUrl: null,
      kickoffAt: new Date('2026-10-21T16:00:00.000Z'),
    }, 'staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'GAME_EDIT_BLOCKED',
  );
});

test('archives a completed game only after Telegram delivery is confirmed', async () => {
  const repository = new FakeAdminGameRepository();
  repository.storedGame = { ...game, status: 'completed' };

  assert.equal((await service(repository).getArchiveReadiness(game.id)).status, 'ready');
  await service(repository).archiveCompletedGame(game.id, 'staff-1');

  repository.archiveOutcome = 'telegram_pending';
  await assert.rejects(
    () => service(repository).archiveCompletedGame(game.id, 'staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'TELEGRAM_DELIVERY_PENDING',
  );
});
