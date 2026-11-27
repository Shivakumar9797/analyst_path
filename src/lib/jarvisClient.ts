import { COURSE_META_BY_ID } from '../data/curriculum';
import type {
  DayModule,
  InteractiveToolAction,
  ServerApiStatus,
  TutorLanguage,
  YouTubeSearchResponse,
} from '../data/types';

export interface LessonContextDTO {
  courseName: string;
  courseId: string;
  day: number;
  title: string;
  teluguTitle: string;
  explanationEn: string;
  explanationTe: string;
  syntaxTitle: string;
  syntaxOrSteps: string;
  workedExample: DayModule['workedExample'];
  practiceQuestions: Array<{
    id: string;
    difficulty: string;
    promptEn: string;
    promptTe: string;
  }>;
  selectedQuestionId: string | null;
  selectedQuestionText: string | null;
}

export function buildLessonContextDTO(
  mod: DayModule | null,
  selectedQuestionId: string | null
): LessonContextDTO | undefined {
  if (!mod) return undefined;
  const course = COURSE_META_BY_ID[mod.courseId];
  const selectedQ = selectedQuestionId
    ? mod.practiceQuestions.find((q) => q.id === selectedQuestionId)
    : null;

  return {
    courseName: course.name,
    courseId: mod.courseId,
    day: mod.day,
    title: mod.title,
    teluguTitle: mod.teluguTitle,
    explanationEn: mod.explanationEn,
    explanationTe: mod.explanationTe,
    syntaxTitle: mod.syntaxTitle,
    syntaxOrSteps: mod.syntaxOrSteps,
    workedExample: mod.workedExample,
    practiceQuestions: mod.practiceQuestions.map((q) => ({
      id: q.id,
      difficulty: q.difficulty,
      promptEn: q.promptEn,
      promptTe: q.promptTe,
    })),
    selectedQuestionId: selectedQ ? selectedQ.id : null,
    selectedQuestionText: selectedQ
      ? `[${selectedQ.difficulty.toUpperCase()}] EN: ${selectedQ.promptEn} | TE: ${selectedQ.promptTe}`
      : null,
  };
}

export async function fetchApiStatus(): Promise<ServerApiStatus | null> {
  try {
    const res = await fetch('/api/status');
    if (!res.ok) return null;
    return (await res.json()) as ServerApiStatus;
  } catch {
    return null;
  }
}

export async function sendJarvisChat(params: {
  message: string;
  language: TutorLanguage;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  context?: LessonContextDTO;
}): Promise<{ reply: string; model: string }> {
  const res = await fetch('/api/jarvis/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as {
    reply?: string;
    model?: string;
    error?: string;
  };
  if (!res.ok || !data.reply) {
    throw new Error(data.error || 'Unable to reach JARVIS right now.');
  }
  return { reply: data.reply, model: data.model ?? 'gemini-4-hydrogen' };
}

export async function runModuleTool(params: {
  action: InteractiveToolAction;
  language: TutorLanguage;
  context: LessonContextDTO;
  userAnswer?: string;
  interviewQuestion?: string;
  questionIndex?: number;
}): Promise<{ reply: string; disclaimer?: string }> {
  const res = await fetch('/api/jarvis/tool', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as {
    reply?: string;
    disclaimer?: string;
    error?: string;
  };
  if (!res.ok || !data.reply) {
    throw new Error(data.error || 'Could not complete that tutor action right now.');
  }
  return { reply: data.reply, disclaimer: data.disclaimer };
}

export async function fetchModuleVideos(
  moduleId: string,
  courseShortName: string,
  topicTitle: string
): Promise<YouTubeSearchResponse> {
  const params = new URLSearchParams({
    moduleId,
    course: courseShortName,
    topic: topicTitle,
  });
  const res = await fetch(`/api/youtube/search?${params.toString()}`);
  if (!res.ok) {
    throw new Error('Could not load YouTube search info.');
  }
  return (await res.json()) as YouTubeSearchResponse;
}

// Raw PCM 16kHz encoder & 24kHz decoder for Gemini Live API
export function float32ToPcm16Base64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function pcm24kBase64ToAudioBuffer(
  audioCtx: AudioContext,
  base64: string
): AudioBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  const buffer = audioCtx.createBuffer(1, float32.length, 24000);
  buffer.copyToChannel(float32, 0);
  return buffer;
}

// Unified Read Aloud manager (Gemini TTS male voice primary + Browser SpeechSynthesis fallback)
class ReadAloudManager {
  private currentAudio: HTMLAudioElement | null = null;
  private currentUrl: string | null = null;
  private abortController: AbortController | null = null;

  stop(): void {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
    if (this.currentUrl) {
      URL.revokeObjectURL(this.currentUrl);
      this.currentUrl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  async speak(
    text: string,
    language: TutorLanguage,
    callbacks: { onStart?: () => void; onEnd?: () => void; onError?: (msg: string) => void } = {}
  ): Promise<void> {
    this.stop();
    const controller = new AbortController();
    this.abortController = controller;

    // 1. Try server-side Gemini 3.8 Flash Lite TTS (natural male voice Charon)
    try {
      const res = await fetch('/api/jarvis/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.slice(0, 1600), language }),
        signal: controller.signal,
      });
      if (res.ok) {
        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (data.audioBase64 && !controller.signal.aborted) {
          const binary = atob(data.audioBase64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
          const url = URL.createObjectURL(blob);
          this.currentUrl = url;
          const audio = new Audio(url);
          this.currentAudio = audio;
          audio.onended = () => {
            this.stop();
            callbacks.onEnd?.();
          };
          audio.onerror = () => {
            this.stop();
            this.speakWithBrowserFallback(text, language, callbacks);
          };
          callbacks.onStart?.();
          await audio.play();
          return;
        }
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
    }

    // 2. Fallback to Browser SpeechSynthesis (prefer British English male or Telugu)
    this.speakWithBrowserFallback(text, language, callbacks);
  }

  private speakWithBrowserFallback(
    text: string,
    language: TutorLanguage,
    callbacks: { onStart?: () => void; onEnd?: () => void; onError?: (msg: string) => void }
  ): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      callbacks.onError?.('Speech playback is not supported in this browser.');
      callbacks.onEnd?.();
      return;
    }

    const clean = text.replace(/```[\s\S]*?```/g, ' ').replace(/[*#`_]/g, ' ').trim();
    if (!clean) {
      callbacks.onEnd?.();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(clean.slice(0, 1400));
    const voices = window.speechSynthesis.getVoices();
    const hasTeluguScript = /[\u0C00-\u0C7F]/.test(clean);

    let chosenVoice: SpeechSynthesisVoice | undefined;
    if (hasTeluguScript && language !== 'en') {
      chosenVoice = voices.find((v) => v.lang.toLowerCase().startsWith('te'));
    }
    if (!chosenVoice) {
      chosenVoice =
        voices.find((v) => v.lang === 'en-GB' && /male|daniel|george|oliver|arthur/i.test(v.name)) ??
        voices.find((v) => v.lang === 'en-GB') ??
        voices.find((v) => v.lang.startsWith('en'));
    }

    if (chosenVoice) {
      utterance.voice = chosenVoice;
      utterance.lang = chosenVoice.lang;
    } else {
      utterance.lang = hasTeluguScript ? 'te-IN' : 'en-GB';
    }
    utterance.rate = 0.98;
    utterance.onstart = () => callbacks.onStart?.();
    utterance.onend = () => callbacks.onEnd?.();
    utterance.onerror = () => callbacks.onEnd?.();

    window.speechSynthesis.speak(utterance);
  }
}

export const readAloudManager = new ReadAloudManager();
