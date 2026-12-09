export interface TelegramPhotoDelivery {
  chatId: string;
  photoUrl: string;
  caption: string;
}

/**
 * A generated banner is stored privately.  The worker reads it with its
 * storage credentials and hands the bytes to Telegram, rather than making
 * delivery depend on the public website being reachable from the worker.
 */
export interface TelegramPhotoBytesDelivery {
  chatId: string;
  body: Buffer;
  contentType: 'image/png' | 'image/jpeg' | 'image/webp';
  filename: string;
  caption: string;
}

export interface TelegramTextDelivery {
  chatId: string;
  text: string;
}

export interface TelegramStartedChat {
  chatId: string;
  username: string;
}

export interface TelegramBotProfile {
  username: string;
}

interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
}

interface TelegramUser {
  username?: string;
}

interface TelegramUpdate {
  message?: {
    text?: string;
    from?: TelegramUser;
    chat?: {
      id: number;
      type: string;
    };
  };
}

export interface WinnerAdminNotificationInput {
  winnerName: string;
  phoneNumber: string;
  gameTitle: string;
  finalScore: string;
  predictedScore: string;
}

export function buildWinnerAdminMessage(input: WinnerAdminNotificationInput): string {
  return [
    'አሸናፊ ተመርጧል',
    'የአሸናፊው የግል መገናኛ መረጃ — ለአስተዳዳሪ ብቻ',
    `ጨዋታ፦ ${input.gameTitle}`,
    `አሸናፊ፦ ${input.winnerName}`,
    `ስልክ፦ ${input.phoneNumber}`,
    `የጨዋታው ውጤት፦ ${input.finalScore}`,
    `የአሸናፊው ግምት፦ ${input.predictedScore}`,
    'እባክዎ ለአሸናፊው ይደውሉ፤ ሽልማቱንም በቀጥታ ያስረክቡ።',
  ].join('\n');
}

export function buildWinnerBannerTelegramCaption(winnerName: string): string {
  return [
    'የአሸናፊው ባነር ዝግጁ ነው።',
    `አሸናፊ፦ ${winnerName}`,
    'ወደ ፌስቡክ ከመለጠፍዎ በፊት ምስሉን ይመልከቱ።',
  ].join('\n');
}

export function buildNoWinnerBannerTelegramCaption(): string {
  return [
    'የጨዋታው ውጤት ባነር ዝግጁ ነው።',
    'ትክክለኛ ገማች አልተገኘም።',
    'ወደ ፌስቡክ ከመለጠፍዎ በፊት ምስሉን ይመልከቱ።',
  ].join('\n');
}

export function buildGameBannerTelegramCaption(): string {
  return [
    'የጨዋታው የግምት ባነር ዝግጁ ነው።',
    'ወደ ፌስቡክ ከመለጠፍዎ በፊት ምስሉን ይመልከቱ።',
  ].join('\n');
}

export function buildSuggestedFacebookCaption(winnerName: string): string {
  return [
    `እንኳን ደስ አለዎት፣ ${winnerName}!`,
    'የጨዋታውን ውጤት በትክክል ገምተዋል።',
    'ለቀጣዩ የውጤት ግምት ውድድር ይከተሉን።',
  ].join('\n');
}

async function callTelegram(
  botToken: string,
  method: 'sendMessage' | 'sendPhoto',
  body: Record<string, string>,
  fetchImplementation: typeof fetch,
): Promise<void> {
  const response = await fetchImplementation(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Telegram ${method} failed with status ${response.status}.`);
  }
}

function bannerFilename(photoUrl: string, contentType: string): string {
  try {
    const filename = decodeURIComponent(new URL(photoUrl).pathname.split('/').pop() ?? '');
    if (filename) return filename;
  } catch {
    // Fall back to a safe filename when the asset URL is not a fully qualified URL.
  }

  return contentType === 'image/jpeg' ? 'announcement.jpg' : 'announcement.png';
}

export function sendTelegramText(
  botToken: string,
  delivery: TelegramTextDelivery,
  fetchImplementation: typeof fetch = fetch,
): Promise<void> {
  return callTelegram(
    botToken,
    'sendMessage',
    { chat_id: delivery.chatId, text: delivery.text },
    fetchImplementation,
  );
}

export async function sendTelegramPhoto(
  botToken: string,
  delivery: TelegramPhotoDelivery,
  fetchImplementation: typeof fetch = fetch,
): Promise<void> {
  // Telegram cannot download development assets from a localhost URL. Fetch the
  // generated banner here and upload its bytes so this works in every environment.
  const photoResponse = await fetchImplementation(delivery.photoUrl, {
    headers: { accept: 'image/png,image/jpeg,image/webp' },
  });
  if (!photoResponse.ok) {
    throw new Error(`Winner banner could not be loaded (status ${photoResponse.status}).`);
  }

  const contentType = photoResponse.headers.get('content-type')?.split(';')[0]?.trim() || 'image/png';
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(contentType)) {
    throw new Error(`Winner banner has an unsupported content type: ${contentType}.`);
  }

  const photoBytes = await photoResponse.arrayBuffer();
  if (photoBytes.byteLength === 0) {
    throw new Error('Winner banner is empty.');
  }

  await sendTelegramPhotoBytes(botToken, {
    chatId: delivery.chatId,
    body: Buffer.from(photoBytes),
    contentType: contentType as TelegramPhotoBytesDelivery['contentType'],
    filename: bannerFilename(delivery.photoUrl, contentType),
    caption: delivery.caption,
  }, fetchImplementation);
}

export async function sendTelegramPhotoBytes(
  botToken: string,
  delivery: TelegramPhotoBytesDelivery,
  fetchImplementation: typeof fetch = fetch,
): Promise<void> {
  if (delivery.body.byteLength === 0) {
    throw new Error('Winner banner is empty.');
  }

  const form = new FormData();
  form.set('chat_id', delivery.chatId);
  form.set('caption', delivery.caption);
  form.set(
    'photo',
    new Blob([new Uint8Array(delivery.body)], { type: delivery.contentType }),
    delivery.filename,
  );

  const response = await fetchImplementation(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
    method: 'POST',
    body: form,
  });
  const body = await response.json().catch(() => null) as TelegramApiResponse<unknown> | null;
  if (!response.ok || !body?.ok) {
    throw new Error(body?.description ?? `Telegram sendPhoto failed with status ${response.status}.`);
  }
}

function normalizeTelegramUsername(username: string): string {
  return username.trim().replace(/^@/u, '').toLowerCase();
}

async function readTelegramResult<T>(
  response: Response,
  method: string,
): Promise<T> {
  const body = await response.json().catch(() => null) as TelegramApiResponse<T> | null;
  if (!response.ok || !body?.ok || body.result === undefined) {
    throw new Error(body?.description ?? `Telegram ${method} failed with status ${response.status}.`);
  }
  return body.result;
}

/**
 * Resolves a private Telegram chat only after the named user has sent /start to
 * the configured bot. Numeric chat IDs stay server-side and never need to be
 * copied by an administrator.
 */
export async function findStartedPrivateChat(
  botToken: string,
  configuredBotUsername: string,
  adminUsername: string,
  fetchImplementation: typeof fetch = fetch,
): Promise<TelegramStartedChat | null> {
  const bot = await getTelegramBotProfile(botToken, fetchImplementation);
  if (normalizeTelegramUsername(bot.username) !== normalizeTelegramUsername(configuredBotUsername)) {
    throw new Error('The configured Telegram bot username does not match the BotFather token.');
  }

  const updatesResponse = await fetchImplementation(`https://api.telegram.org/bot${botToken}/getUpdates`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      offset: -100,
      limit: 100,
      timeout: 0,
      allowed_updates: ['message'],
    }),
  });
  const updates = await readTelegramResult<TelegramUpdate[]>(updatesResponse, 'getUpdates');
  const expectedUsername = normalizeTelegramUsername(adminUsername);
  const matchingUpdate = [...updates].reverse().find(({ message }) => (
    message?.chat?.type === 'private'
    && typeof message.chat.id === 'number'
    && normalizeTelegramUsername(message.from?.username ?? '') === expectedUsername
    && /^\/start(?:@[A-Za-z0-9_]+)?(?:\s|$)/u.test(message.text ?? '')
  ));

  if (!matchingUpdate?.message?.chat || !matchingUpdate.message.from?.username) return null;
  return {
    chatId: String(matchingUpdate.message.chat.id),
    username: matchingUpdate.message.from.username,
  };
}

export async function getTelegramBotProfile(
  botToken: string,
  fetchImplementation: typeof fetch = fetch,
): Promise<TelegramBotProfile> {
  const getMeResponse = await fetchImplementation(`https://api.telegram.org/bot${botToken}/getMe`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  const bot = await readTelegramResult<TelegramUser>(getMeResponse, 'getMe');
  if (!bot.username) throw new Error('The BotFather token does not have a Telegram bot username.');
  return { username: bot.username };
}

