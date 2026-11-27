import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { Modality, type LiveServerMessage } from '@google/genai';
import {
  buildJarvisSystemInstruction,
  CHAT_MODEL,
  generateSpeechWavBase64,
  generateTutorReply,
  getGeminiBetaClient,
  isGeminiConfigured,
  LIVE_MODEL,
  MALE_VOICE_NAME,
  normalizeGeminiError,
  runInteractiveTutorTool,
  TTS_MODEL,
  type InteractiveToolAction,
  type LessonContextPayload,
  type TutorLanguage,
} from './server/gemini.ts';
import { isYouTubeConfigured, searchModuleTutorials } from './server/youtube.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const parsedPort = Number.parseInt(process.env.PORT ?? '3000', 10);
const PORT = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;
const VALID_TOOLS = new Set<InteractiveToolAction>([
  'explain_again',
  'another_example',
  'hint',
  'full_solution',
  'check_answer',
  'generate_questions',
  'interview_start',
  'interview_evaluate',
]);
const VALID_LANGS = new Set<TutorLanguage>(['te-en', 'te', 'en']);

function sanitizeLang(input: unknown): TutorLanguage {
  return typeof input === 'string' && VALID_LANGS.has(input as TutorLanguage)
    ? (input as TutorLanguage)
    : 'te-en';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // 0. Health Check Endpoints (Cloud Run readiness/liveness — never expose secrets)
  const handleHealth = (_req: express.Request, res: express.Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'analyst-path',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      features: {
        geminiConfigured: isGeminiConfigured(),
        youtubeConfigured: isYouTubeConfigured(),
      },
    });
  };
  app.get('/health', handleHealth);
  app.get('/api/health', handleHealth);

  // 1. Safe Integration Status (returns booleans only, never exposes secrets)
  app.get('/api/status', (_req, res) => {
    res.json({
      geminiConfigured: isGeminiConfigured(),
      youtubeConfigured: isYouTubeConfigured(),
      models: {
        chat: CHAT_MODEL,
        live: LIVE_MODEL,
        tts: TTS_MODEL,
      },
      voice: MALE_VOICE_NAME,
    });
  });

  // 2. JARVIS Context-Aware Text Chat
  app.post('/api/jarvis/chat', async (req, res) => {
    try {
      const body = req.body as {
        message?: unknown;
        language?: unknown;
        history?: unknown;
        context?: LessonContextPayload;
      };

      if (typeof body.message !== 'string' || !body.message.trim()) {
        res.status(400).json({ error: 'Please enter a question for JARVIS.' });
        return;
      }

      const language = sanitizeLang(body.language);
      const history = Array.isArray(body.history)
        ? body.history
            .filter(
              (item): item is { role: 'user' | 'assistant'; text: string } =>
                Boolean(
                  item &&
                    typeof item === 'object' &&
                    (item.role === 'user' || item.role === 'assistant') &&
                    typeof item.text === 'string'
                )
            )
            .slice(-10)
        : [];

      const reply = await generateTutorReply({
        message: body.message.trim(),
        language,
        history,
        context: body.context,
      });

      res.json({ reply, model: CHAT_MODEL });
    } catch (err) {
      const norm = normalizeGeminiError(err);
      res.status(norm.status).json({ error: norm.message, code: norm.code });
    }
  });

  // 3. JARVIS Interactive Module Learning Tools
  app.post('/api/jarvis/tool', async (req, res) => {
    try {
      const body = req.body as {
        action?: unknown;
        language?: unknown;
        context?: LessonContextPayload;
        userAnswer?: unknown;
        interviewQuestion?: unknown;
        questionIndex?: unknown;
      };

      if (typeof body.action !== 'string' || !VALID_TOOLS.has(body.action as InteractiveToolAction)) {
        res.status(400).json({ error: 'Unsupported interactive tool action.' });
        return;
      }

      if (!body.context || typeof body.context !== 'object') {
        res.status(400).json({ error: 'Lesson context is required.' });
        return;
      }

      const action = body.action as InteractiveToolAction;
      if (
        (action === 'check_answer' || action === 'interview_evaluate') &&
        (typeof body.userAnswer !== 'string' || !body.userAnswer.trim())
      ) {
        res.status(400).json({ error: 'Please enter your answer before submitting.' });
        return;
      }

      const reply = await runInteractiveTutorTool({
        action,
        language: sanitizeLang(body.language),
        context: body.context,
        userAnswer: typeof body.userAnswer === 'string' ? body.userAnswer : undefined,
        interviewQuestion:
          typeof body.interviewQuestion === 'string' ? body.interviewQuestion : undefined,
        questionIndex: typeof body.questionIndex === 'number' ? body.questionIndex : 1,
      });

      res.json({
        reply,
        model: CHAT_MODEL,
        disclaimer:
          action === 'check_answer'
            ? 'AI Tutor Review — conceptual & syntax feedback only, not verified by live Excel/SQL/Python code execution.'
            : undefined,
      });
    } catch (err) {
      const norm = normalizeGeminiError(err);
      res.status(norm.status).json({ error: norm.message, code: norm.code });
    }
  });

  // 4. Read Aloud TTS via Gemini 3.8 Flash Lite TTS (Unary WAV)
  app.post('/api/jarvis/tts', async (req, res) => {
    try {
      const body = req.body as { text?: unknown; language?: unknown };
      if (typeof body.text !== 'string' || !body.text.trim()) {
        res.status(400).json({ error: 'Text is required for speech playback.' });
        return;
      }

      const wavBase64 = await generateSpeechWavBase64(
        body.text,
        sanitizeLang(body.language)
      );
      res.json({ audioBase64: wavBase64, mimeType: 'audio/wav', voice: MALE_VOICE_NAME });
    } catch (err) {
      const norm = normalizeGeminiError(err);
      res.status(norm.status).json({ error: norm.message, code: norm.code });
    }
  });

  // 5. YouTube Data API v3 Telugu Tutorial Search + Caching + Fallback Links
  app.get('/api/youtube/search', async (req, res) => {
    const moduleId = typeof req.query.moduleId === 'string' ? req.query.moduleId.slice(0, 40) : 'general';
    const course = typeof req.query.course === 'string' ? req.query.course.slice(0, 60) : 'Data Analyst';
    const topic = typeof req.query.topic === 'string' ? req.query.topic.slice(0, 140) : '';

    if (!topic.trim()) {
      res.status(400).json({ error: 'Topic query parameter is required.' });
      return;
    }

    const result = await searchModuleTutorials(moduleId, course, topic);
    res.json(result);
  });

  // Mount Vite dev middleware in development, or serve static production dist build
  const distDir = path.resolve(__dirname, 'dist');
  const hasDistBuild = fs.existsSync(path.join(distDir, 'index.html'));
  const useViteDev =
    process.env.NODE_ENV === 'development' ||
    (!hasDistBuild && process.env.NODE_ENV !== 'production');

  if (useViteDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (hasDistBuild) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.status(503).send('Production build not found. Run "npm run build" before starting.');
    });
  }

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const server = http.createServer(app);

  // 6. WebSocket Bridge for JARVIS Gemini Live Voice API (/api/jarvis/live)
  const wss = new WebSocketServer({ noServer: true, maxPayload: 512 * 1024 });

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
      if (url.pathname === '/api/jarvis/live') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<ReturnType<typeof getGeminiBetaClient>['live']['connect']>> | null =
      null;
    let isClosing = false;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const closeLiveSession = () => {
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore close errors
        }
        liveSession = null;
      }
    };

    clientWs.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          language?: TutorLanguage;
          context?: LessonContextPayload;
          audio?: string;
          text?: string;
        };

        if (msg.type === 'start') {
          if (!isGeminiConfigured()) {
            sendSafe({
              type: 'error',
              code: 'GEMINI_NOT_CONFIGURED',
              message:
                'Gemini API key is not configured in Settings > Secrets. Use text study mode or verify GEMINI_API_KEY.',
            });
            return;
          }

          closeLiveSession();
          const ai = getGeminiBetaClient();
          const language = sanitizeLang(msg.language);
          const systemInstruction = buildJarvisSystemInstruction(msg.context, language, true);

          liveSession = await ai.live.connect({
            model: LIVE_MODEL,
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: MALE_VOICE_NAME },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction,
            },
            callbacks: {
              onopen: () => {
                // Ready event is emitted right after ai.live.connect resolves so liveSession is guaranteed ready
              },
              onmessage: (liveMsg: LiveServerMessage) => {
                const content = liveMsg.serverContent;
                if (!content) return;

                if (content.inputTranscription?.text) {
                  sendSafe({
                    type: 'input_transcript',
                    text: content.inputTranscription.text,
                  });
                }

                if (content.outputTranscription?.text) {
                  sendSafe({
                    type: 'output_transcript',
                    text: content.outputTranscription.text,
                  });
                }

                for (const part of content.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendSafe({ type: 'audio', data: part.inlineData.data });
                  }
                }

                if (content.interrupted) {
                  sendSafe({ type: 'interrupted' });
                }

                if (content.turnComplete) {
                  sendSafe({ type: 'turn_complete' });
                }
              },
              onerror: (errEvent) => {
                if (!isClosing) {
                  const errMsg =
                    errEvent instanceof Error
                      ? errEvent.message
                      : 'Voice session encountered a connection error.';
                  sendSafe({ type: 'error', message: errMsg });
                }
              },
              onclose: () => {
                if (!isClosing) {
                  sendSafe({ type: 'closed' });
                }
              },
            },
          });
          if (!isClosing) {
            sendSafe({ type: 'ready', model: LIVE_MODEL, voice: MALE_VOICE_NAME });
          }
          return;
        }

        if (msg.type === 'audio' && typeof msg.audio === 'string' && liveSession) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
          return;
        }

        if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim() && liveSession) {
          liveSession.sendRealtimeInput({ text: msg.text.trim().slice(0, 2000) });
          return;
        }

        if (msg.type === 'stop') {
          isClosing = true;
          closeLiveSession();
          sendSafe({ type: 'closed' });
        }
      } catch (err) {
        const norm = normalizeGeminiError(err);
        sendSafe({ type: 'error', code: norm.code, message: norm.message });
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      closeLiveSession();
    });

    clientWs.on('error', () => {
      isClosing = true;
      closeLiveSession();
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    const mode = useViteDev ? 'development (Vite middleware)' : 'production (static dist)';
    console.log(
      `Analyst Path v2.0 server listening on http://0.0.0.0:${PORT} [${mode}] | Gemini: ${isGeminiConfigured() ? 'configured' : 'not set'} | YouTube: ${isYouTubeConfigured() ? 'configured' : 'not set'}`
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down cleanly...`);
    wss.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start Analyst Path server:', err);
  process.exit(1);
});
