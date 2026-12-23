import type { FastifyInstance, FastifyRequest } from 'fastify';
import { authenticateRequest as requireUserAuth } from '../auth/routes.js';
import type { ProxyStore } from '../proxy/store.js';

export interface DesktopToolsRoutesOptions {
  sessionSecret: string;
  proxyStore: ProxyStore;
  geminiApiKey?: string;
  bharatRouterApiKey?: string;
}

const TRANSLATION_MAX_CHARS = 5_000;
const TTS_MAX_CHARS = 100_000;
const DAILY_LIMIT = 200;

function todayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function nextMidnightIso(): string {
  const now = new Date();
  const tomorrow = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  return tomorrow.toISOString();
}

function buildQuotas(used = 0) {
  const usageDate = todayDateString();
  const resetsAt = nextMidnightIso();
  const remaining = Math.max(0, DAILY_LIMIT - used);
  const quota = {
    usageDate,
    usedRequests: used,
    limitRequests: DAILY_LIMIT,
    remainingRequests: remaining,
    usedCharacters: 0,
    limitCharacters: null,
    remainingCharacters: null,
    resetsAt,
    unlimitedRequests: false,
    unlimitedAfterLogin: true,
  };
  return {
    tools: {
      translate: quota,
      tts: quota,
    },
    translationMaxCharacters: TRANSLATION_MAX_CHARS,
    ttsMaxCharacters: TTS_MAX_CHARS,
  };
}

function pcm16ToWavBase64(pcmBase64: string, sampleRate = 24_000, channels = 1): string {
  const pcm = Buffer.from(pcmBase64, 'base64');
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * channels * 2;
  const blockAlign = channels * 2;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]).toString('base64');
}

function sendSse(reply: { raw: NodeJS.WritableStream }, event: string, data: unknown): void {
  reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function hasBearerAuth(req: FastifyRequest): boolean {
  const auth = req.headers.authorization;
  return typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ');
}

export async function registerDesktopToolsRoutes(
  app: FastifyInstance,
  opts: DesktopToolsRoutesOptions,
): Promise<void> {
  app.get('/api/desktop-tools/quota', async (req, reply) => {
    const auth = await requireUserAuth(req, reply, opts.sessionSecret);
    if (!auth) return;
    return reply.send({ code: 0, data: buildQuotas(0) });
  });

  app.get('/api/desktop-tools/translate/quota', async (req, reply) => {
    if (hasBearerAuth(req)) {
      const auth = await requireUserAuth(req, reply, opts.sessionSecret);
      if (!auth) return;
    }
    return reply.send({ code: 0, data: buildQuotas(0) });
  });

  app.post('/api/desktop-tools/translate', async (req, reply) => {
    if (hasBearerAuth(req)) {
      const auth = await requireUserAuth(req, reply, opts.sessionSecret);
      if (!auth) return;
    }
    const body = (req.body ?? {}) as { text?: string; targetLanguage?: string };
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      return reply.status(400).send({ code: 42501, error: 'Invalid text' });
    }
    if ([...text].length > TRANSLATION_MAX_CHARS) {
      return reply.status(400).send({ code: 42502, error: 'Text too long' });
    }
    if (!opts.geminiApiKey) {
      return reply.status(503).send({ code: 42500, error: 'Translation service unavailable' });
    }

    const target = body.targetLanguage === 'zh-CHS'
      ? 'Simplified Chinese'
      : body.targetLanguage === 'en'
        ? 'English'
        : 'English (unless the input is already English, in which case translate to Simplified Chinese)';

    let geminiRes: Response | null = null;
    let lastErrBody = '';
    for (const model of ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-2.5-flash']) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(opts.geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              role: 'user',
              parts: [{
                text: `Translate the following text to ${target}. Return ONLY the translated text with no extra commentary.\n\n${text}`,
              }],
            }],
          }),
        },
      );
      if (res.ok) {
        geminiRes = res;
        break;
      }
      lastErrBody = `${res.status}: ${await res.text().catch(() => '')}`;
    }
    if (!geminiRes) {
      req.log.warn({ lastErrBody }, 'desktop-tools translate upstream failed');
      return reply.status(502).send({ code: 42506, error: 'Upstream translation failed', details: lastErrBody.slice(0, 300) });
    }
    const payload = (await geminiRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const translated = payload.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? '';
    if (!translated) {
      return reply.status(502).send({ code: 42506, error: 'Empty translation response' });
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    sendSse(reply, 'delta', { text: translated, language: body.targetLanguage ?? 'auto' });
    sendSse(reply, 'done', { quota: buildQuotas(1) });
    reply.raw.end();
  });

  app.post('/api/desktop-tools/tts', async (req, reply) => {
    const auth = await requireUserAuth(req, reply, opts.sessionSecret);
    if (!auth) return;

    const userPlan = await opts.proxyStore.getUserPlan(auth.sub);
    const hasPaidAccess =
      userPlan.planId === 'pro' ||
      userPlan.planId === 'team' ||
      (userPlan.paidCreditBalanceMicros ?? 0) > 0;
    if (!hasPaidAccess) {
      return reply.status(403).send({
        code: 42503,
        error: 'Voice (Read aloud) is a premium feature. Please upgrade to Pro or Team, or purchase credits to unlock it.',
      });
    }

    const body = (req.body ?? {}) as { text?: string };
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      return reply.status(400).send({ code: 42501, error: 'Invalid text' });
    }
    if ([...text].length > TTS_MAX_CHARS) {
      return reply.status(400).send({ code: 42502, error: 'Text too long' });
    }
    if (!opts.bharatRouterApiKey && !opts.geminiApiKey) {
      return reply.status(503).send({ code: 42500, error: 'Speech service unavailable' });
    }

    const clipped = text.slice(0, 4_000);
    let audioBase64 = '';
    let mimeType = 'audio/mpeg';
    let lastTtsErr = '';

    // 1. Try BharatRouter Kokoro TTS first (fast, low-cost INR billing)
    if (opts.bharatRouterApiKey) {
      try {
        const brRes = await fetch('https://api.bharatrouter.com/v1/audio/speech', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${opts.bharatRouterApiKey}`,
          },
          body: JSON.stringify({
            model: 'kokoro',
            input: clipped,
            response_format: 'mp3',
          }),
        });
        if (brRes.ok) {
          const buf = Buffer.from(await brRes.arrayBuffer());
          if (buf.length > 0) {
            audioBase64 = buf.toString('base64');
            mimeType = 'audio/mpeg';
          }
        } else {
          lastTtsErr = `bharatrouter ${brRes.status}: ${await brRes.text().catch(() => '')}`;
        }
      } catch (err) {
        lastTtsErr = `bharatrouter error: ${err instanceof Error ? err.message : String(err)}`;
      }
    }

    // 2. Fallback to Gemini TTS if BharatRouter did not return audio
    if (!audioBase64 && opts.geminiApiKey) {
      let ttsRes: Response | null = null;
      for (const ttsModel of ['gemini-2.5-flash-preview-tts', 'gemini-3.5-flash-preview-tts', 'gemini-3.5-flash']) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${ttsModel}:generateContent?key=${encodeURIComponent(opts.geminiApiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: clipped }] }],
              generationConfig: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: 'Kore' },
                  },
                },
              },
            }),
          },
        );
        if (res.ok) {
          ttsRes = res;
          break;
        }
        lastTtsErr = `${res.status}: ${await res.text().catch(() => '')}`;
      }

      if (ttsRes) {
        const ttsJson = (await ttsRes.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{
                inlineData?: { mimeType?: string; data?: string };
              }>;
            };
          }>;
        };
        const inline = ttsJson.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
        if (inline?.data) {
          const rawMime = (inline.mimeType || 'audio/L16;rate=24000').toLowerCase();
          const isPcm = rawMime.includes('l16') || rawMime.includes('pcm');
          audioBase64 = isPcm ? pcm16ToWavBase64(inline.data, 24_000, 1) : inline.data;
          mimeType = isPcm ? 'audio/wav' : rawMime;
        }
      }
    }

    if (!audioBase64) {
      req.log.warn({ lastTtsErr }, 'desktop-tools tts upstream failed');
      return reply.status(502).send({ code: 42506, error: 'Upstream TTS failed', details: lastTtsErr.slice(0, 300) });
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    sendSse(reply, 'audio', { index: 0, total: 1, mimeType, audioBase64 });
    sendSse(reply, 'done', { quota: buildQuotas(1) });
    reply.raw.end();
  });
}
