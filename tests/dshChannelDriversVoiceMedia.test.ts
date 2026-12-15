import { afterEach, describe, expect, test, vi } from 'vitest';

const TELEGRAM_DRIVER_PATH = '../dsh-bundles/lobsterai-channels/plugins/drivers/telegram.mjs';
const DISCORD_DRIVER_PATH = '../dsh-bundles/lobsterai-channels/plugins/drivers/discord.mjs';
const MEDIA_UTILS_PATH = '../dsh-bundles/lobsterai-channels/plugins/drivers/media-utils.mjs';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x11, 0x22]);
const OGG_OPUS_SAMPLE = Buffer.from('OggS\x00\x02\x00\x00\x00\x00\x00\x00\x00\x00OpusHead', 'binary');

describe('DSH IM Channel Drivers — Voice & Image Inbound Support', () => {
  test('TelegramChannelDriver and DiscordChannelDriver download inbound voice and image attachments', async () => {
    const { TelegramChannelDriver } = await import(TELEGRAM_DRIVER_PATH);
    const { DiscordChannelDriver } = await import(DISCORD_DRIVER_PATH);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === 'https://api.telegram.org/bottest-tg-tok/getFile') {
          return new Response(
            JSON.stringify({ ok: true, result: { file_path: 'voice/file_1.oga' } }),
            { status: 200 },
          );
        }
        if (url === 'https://api.telegram.org/file/bottest-tg-tok/voice/file_1.oga') {
          return new Response(new Uint8Array(OGG_OPUS_SAMPLE), { status: 200 });
        }
        if (url === 'https://cdn.discordapp.com/attachments/1/2/voice-message.ogg') {
          return new Response(new Uint8Array(OGG_OPUS_SAMPLE), { status: 200 });
        }
        throw new Error(`Unexpected URL: ${url}`);
      }),
    );

    const tgDriver = new TelegramChannelDriver({
      instanceId: 'tg-1',
      config: { botToken: 'test-tg-tok' },
      onInbound: async () => {},
    });
    const tgRes = await tgDriver.extractInboundPayload(
      { message_id: 7, voice: { file_id: 'tg-v1', duration: 4 } },
      undefined,
    );
    expect(tgRes).toEqual({
      text: '',
      attachments: [
        {
          kind: 'voice',
          dataBase64: OGG_OPUS_SAMPLE.toString('base64'),
          playtimeMs: 4000,
        },
      ],
    });

    const dcDriver = new DiscordChannelDriver({
      instanceId: 'dc-1',
      config: { botToken: 'test-dc-tok' },
      onInbound: async () => {},
    });
    dcDriver.botUserId = '999';
    const dcRes = await dcDriver.extractInboundPayload(
      {
        id: 'dc-m1',
        content: '<@999>',
        attachments: [
          {
            filename: 'voice-message.ogg',
            content_type: 'audio/ogg',
            duration_secs: 2.6,
            url: 'https://cdn.discordapp.com/attachments/1/2/voice-message.ogg',
          },
        ],
      },
      undefined,
    );
    expect(dcRes).toEqual({
      text: '',
      attachments: [
        {
          kind: 'voice',
          dataBase64: OGG_OPUS_SAMPLE.toString('base64'),
          playtimeMs: 2600,
        },
      ],
    });
  });

  test('Telegram and Discord download direct/quoted/file images without placeholders', async () => {
    const { TelegramChannelDriver } = await import(TELEGRAM_DRIVER_PATH);
    const { DiscordChannelDriver } = await import(DISCORD_DRIVER_PATH);

    // Telegram: replying to a photo downloads the largest original photo from reply_to_message
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === 'https://api.telegram.org/bottest-tg/getFile') {
          expect(JSON.parse(String(init?.body))).toEqual({ file_id: 'photo-hd' });
          return new Response(JSON.stringify({ ok: true, result: { file_path: 'photos/hd.png' } }), { status: 200 });
        }
        if (url === 'https://api.telegram.org/file/bottest-tg/photos/hd.png') {
          return new Response(new Uint8Array(PNG_MAGIC), { status: 200 });
        }
        throw new Error(`Unexpected Telegram URL: ${url}`);
      }),
    );
    const tgDriver = new TelegramChannelDriver({
      instanceId: 'tg-2',
      config: { botToken: 'test-tg' },
      onInbound: async () => {},
    });
    const tgQuotedRes = await tgDriver.extractInboundPayload(
      {
        message_id: 22,
        text: 'What is in this photo?',
        reply_to_message: {
          photo: [
            { file_id: 'photo-hd', width: 1280, height: 960, file_size: 200_000 },
            { file_id: 'photo-thumb', width: 90, height: 67, file_size: 2_000 },
          ],
        },
      },
      undefined,
    );
    expect(tgQuotedRes).toEqual({
      text: 'What is in this photo?',
      attachments: [
        {
          kind: 'image',
          mimeType: 'image/png',
          dataBase64: PNG_MAGIC.toString('base64'),
          sizeBytes: PNG_MAGIC.byteLength,
          name: 'telegram-image-22.png',
        },
      ],
    });

    // Discord: replying to a message with image attachments downloads the original image
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new Uint8Array(PNG_MAGIC), { status: 200, headers: { 'content-type': 'image/png' } })),
    );
    const dcDriver = new DiscordChannelDriver({
      instanceId: 'dc-2',
      config: { botToken: 'test-dc' },
      onInbound: async () => {},
    });
    const dcQuotedRes = await dcDriver.extractInboundPayload(
      {
        id: 'dc-q1',
        content: 'check this',
        attachments: [],
        referenced_message: {
          content: '',
          attachments: [
            {
              filename: 'screenshot.png',
              content_type: 'image/png',
              url: 'https://cdn.discordapp.com/attachments/1/2/screenshot.png',
            },
          ],
        },
      },
      undefined,
    );
    expect(dcQuotedRes).toEqual({
      text: 'check this',
      attachments: [
        {
          kind: 'image',
          mimeType: 'image/png',
          dataBase64: PNG_MAGIC.toString('base64'),
          sizeBytes: PNG_MAGIC.byteLength,
          name: 'screenshot.png',
        },
      ],
    });
  });

  test('validateMediaDownloadUrl and fetchBinaryWithLimit block SSRF targets and unsafe redirects', async () => {
    const { fetchBinaryWithLimit, validateMediaDownloadUrl } = await import(MEDIA_UTILS_PATH);

    expect(validateMediaDownloadUrl('//cdn.discordapp.com/voice.wav?sig=abc%2B1')).toBe(
      'https://cdn.discordapp.com/voice.wav?sig=abc%2B1',
    );
    expect(validateMediaDownloadUrl('https://cdn.discordapp.com:443/attachments/1/2/photo%20[1].png')).toBe(
      'https://cdn.discordapp.com/attachments/1/2/photo%20[1].png',
    );

    for (const blockedUrl of [
      'file:///etc/passwd',
      'data:image/png;base64,AAAA',
      'https://user:pass@cdn.example.com/a.png',
      'http://localhost/secret',
      'http://sub.localhost:8080/secret',
      'http://service.internal/meta',
      'http://printer.local/status',
      'http://127.0.0.1:9000/api/lobsterai/ops',
      'http://0x7f000001/secret',
      'http://10.0.0.1/internal',
      'http://172.16.5.4/internal',
      'http://192.168.1.1/router',
      'http://169.254.169.254/latest/meta-data/',
      'http://[::1]:8080/secret',
      'http://[::ffff:127.0.0.1]/secret',
      'https://cdn.example.com/a/%2e%2e/secret',
    ]) {
      expect(() => validateMediaDownloadUrl(blockedUrl), blockedUrl).toThrow();
    }

    // Follows a safe redirect and strips Authorization on cross-origin redirect
    const fetchCalls: Array<{ url: string; auth: string | null }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        fetchCalls.push({ url, auth: headers.get('authorization') });
        if (url === 'https://cdn-a.example.test/start.png') {
          return new Response(null, {
            status: 302,
            headers: { location: 'https://cdn-b.example.test/final.png' },
          });
        }
        if (url === 'https://cdn-b.example.test/final.png') {
          return new Response(new Uint8Array(PNG_MAGIC), {
            status: 200,
            headers: { 'content-type': 'image/png' },
          });
        }
        if (url === 'https://cdn-a.example.test/evil-redirect') {
          return new Response(null, {
            status: 302,
            headers: { location: 'http://127.0.0.1:8080/api/lobsterai/ops' },
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      }),
    );

    const ok = await fetchBinaryWithLimit('https://cdn-a.example.test/start.png', {
      headers: { authorization: 'Bearer secret-token' },
    });
    expect(ok.buffer.equals(PNG_MAGIC)).toBe(true);
    expect(fetchCalls).toEqual([
      { url: 'https://cdn-a.example.test/start.png', auth: 'Bearer secret-token' },
      { url: 'https://cdn-b.example.test/final.png', auth: null },
    ]);

    await expect(fetchBinaryWithLimit('https://cdn-a.example.test/evil-redirect')).rejects.toThrow(
      /not allowed/i,
    );
  });

  test('DiscordChannelDriver clamps out-of-range heartbeat intervals', async () => {
    const { DiscordChannelDriver } = await import(DISCORD_DRIVER_PATH);

    const intervals: number[] = [];
    const realSetInterval = globalThis.setInterval;
    const setIntervalSpy = vi
      .spyOn(globalThis, 'setInterval')
      .mockImplementation(((fn: TimerHandler, ms?: number) => {
        intervals.push(Number(ms));
        return realSetInterval(fn, 60_000);
      }) as typeof globalThis.setInterval);

    class FakeWebSocket extends EventTarget {
      readyState = 1;
      sent: string[] = [];
      send(data: string) {
        this.sent.push(data);
      }
      close() {
        this.readyState = 3;
        this.dispatchEvent(new Event('close'));
      }
    }

    const sockets: FakeWebSocket[] = [];
    vi.stubGlobal(
      'WebSocket',
      class extends FakeWebSocket {
        constructor() {
          super();
          sockets.push(this);
        }
      },
    );

    const discord = new DiscordChannelDriver({
      instanceId: 'dc-hb',
      config: { botToken: 'tok' },
      onInbound: async () => {},
    });
    const dcAbort = new AbortController();
    const dcLoop = discord.runGateway('wss://gateway.discord.gg/?v=10&encoding=json', { id: '1', username: 'b' }, dcAbort.signal);
    const dcWs = sockets[0];
    dcWs.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ op: 10, d: { heartbeat_interval: 1 } }) }));
    dcWs.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ op: 10, d: { heartbeat_interval: 9_999_999 } }) }));
    dcWs.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ op: 10, d: { heartbeat_interval: 45_000 } }) }));
    dcAbort.abort();
    await dcLoop;

    setIntervalSpy.mockRestore();
    expect(intervals).toEqual([41_250, 41_250, 45_000]);
  });
});
