import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSuggestedFacebookCaption,
  buildNoWinnerBannerTelegramCaption,
  buildWinnerAdminMessage,
  buildWinnerBannerTelegramCaption,
  findStartedPrivateChat,
  sendTelegramPhoto,
  sendTelegramPhotoBytes,
} from './telegram-client.js';

test('builds a private winner message for the admin', () => {
  const message = buildWinnerAdminMessage({
    winnerName: 'Mekdes T.',
    phoneNumber: '+251911234567',
    gameTitle: 'Matchday Challenge',
    finalScore: '2 – 1',
    predictedScore: '2 – 1',
  });

  assert.match(message, /Mekdes T\./);
  assert.match(message, /\+251911234567/);
  assert.match(message, /ሽልማቱንም በቀጥታ ያስረክቡ/);
});

test('builds reviewed Amharic Telegram and Facebook copy without changing the winner name', () => {
  const winnerName = 'Mekdes T.';

  assert.equal(
    buildWinnerBannerTelegramCaption(winnerName),
    `የአሸናፊው ባነር ዝግጁ ነው።\nአሸናፊ፦ ${winnerName}\nወደ ፌስቡክ ከመለጠፍዎ በፊት ምስሉን ይመልከቱ።`,
  );
  assert.equal(
    buildSuggestedFacebookCaption(winnerName),
    `እንኳን ደስ አለዎት፣ ${winnerName}!\nየጨዋታውን ውጤት በትክክል ገምተዋል።\nለቀጣዩ የውጤት ግምት ውድድር ይከተሉን።`,
  );
});

test('builds a concise reviewed caption for a no-winner result banner', () => {
  assert.equal(
    buildNoWinnerBannerTelegramCaption(),
    'የጨዋታው ውጤት ባነር ዝግጁ ነው።\nትክክለኛ ገማች አልተገኘም።\nወደ ፌስቡክ ከመለጠፍዎ በፊት ምስሉን ይመልከቱ።',
  );
});

test('sends a generated banner through the Telegram Bot API', async () => {
  const photoUrl = 'http://127.0.0.1:4000/assets/winner.png';
  const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const capturedRequest: { url?: string; body?: BodyInit | null } = {};
  const fakeFetch: typeof fetch = async (input, init) => {
    if (String(input) === photoUrl) {
      return new Response(pngBytes, {
        status: 200,
        headers: { 'content-type': 'image/png' },
      });
    }

    capturedRequest.url = String(input);
    capturedRequest.body = init?.body;
    return Response.json({ ok: true, result: { message_id: 1 } });
  };

  await sendTelegramPhoto(
    'test-token',
    { chatId: '12345', photoUrl, caption: 'Winner banner ready' },
    fakeFetch,
  );

  assert.match(capturedRequest.url ?? '', /sendPhoto$/);
  const telegramRequestBody = capturedRequest.body;
  assert.ok(telegramRequestBody instanceof FormData);
  assert.equal(telegramRequestBody.get('chat_id'), '12345');
  assert.equal(telegramRequestBody.get('caption'), 'Winner banner ready');

  const uploadedPhoto = telegramRequestBody.get('photo');
  assert.ok(uploadedPhoto instanceof Blob);
  assert.equal(uploadedPhoto.type, 'image/png');
  assert.deepEqual(new Uint8Array(await uploadedPhoto.arrayBuffer()), pngBytes);
});

test('reports a clear error when the generated banner cannot be loaded', async () => {
  const fakeFetch: typeof fetch = async () => new Response('Not found', { status: 404 });

  await assert.rejects(
    sendTelegramPhoto(
      'test-token',
      { chatId: '12345', photoUrl: 'http://127.0.0.1:4000/missing.png', caption: 'Winner' },
      fakeFetch,
    ),
    /Winner banner could not be loaded \(status 404\)/,
  );
});

test('uploads trusted banner bytes directly to Telegram without a public asset request', async () => {
  const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  let requestUrl = '';
  let requestBody: BodyInit | null | undefined;
  const fakeFetch: typeof fetch = async (input, init) => {
    requestUrl = String(input);
    requestBody = init?.body;
    return Response.json({ ok: true, result: { message_id: 1 } });
  };

  await sendTelegramPhotoBytes('test-token', {
    chatId: '12345',
    body: pngBytes,
    contentType: 'image/png',
    filename: 'all-sport-winner-announcement.png',
    caption: 'Winner banner ready',
  }, fakeFetch);

  assert.match(requestUrl, /sendPhoto$/);
  assert.ok(requestBody instanceof FormData);
  const photo = requestBody.get('photo');
  assert.ok(photo instanceof Blob);
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()), pngBytes);
});

test('finds the private chat for a username only after /start', async () => {
  const fakeFetch: typeof fetch = async (input) => {
    if (String(input).endsWith('/getMe')) {
      return Response.json({ ok: true, result: { username: 'AllSportScoreBot' } });
    }
    return Response.json({
      ok: true,
      result: [
        {
          update_id: 10,
          message: {
            text: '/start',
            from: { username: 'Girma_Admin' },
            chat: { id: 7654321, type: 'private' },
          },
        },
      ],
    });
  };

  assert.deepEqual(
    await findStartedPrivateChat('token', '@AllSportScoreBot', '@girma_admin', fakeFetch),
    { chatId: '7654321', username: 'Girma_Admin' },
  );
});

test('does not connect a username that has not sent /start', async () => {
  const fakeFetch: typeof fetch = async (input) => String(input).endsWith('/getMe')
    ? Response.json({ ok: true, result: { username: 'AllSportScoreBot' } })
    : Response.json({
        ok: true,
        result: [{
          message: {
            text: 'hello',
            from: { username: 'girma_admin' },
            chat: { id: 7654321, type: 'private' },
          },
        }],
      });

  assert.equal(
    await findStartedPrivateChat('token', 'AllSportScoreBot', 'girma_admin', fakeFetch),
    null,
  );
});

