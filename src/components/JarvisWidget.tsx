import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  PhoneOff,
  Radio,
  RotateCcw,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { COURSE_META_BY_ID } from '../data/curriculum';
import type {
  DayModule,
  JarvisMessage,
  ServerApiStatus,
  TutorLanguage,
} from '../data/types';
import {
  buildLessonContextDTO,
  float32ToPcm16Base64,
  pcm24kBase64ToAudioBuffer,
  readAloudManager,
  sendJarvisChat,
} from '../lib/jarvisClient';

type AssistantStatus = 'Disconnected' | 'Connecting' | 'Listening' | 'Thinking' | 'Speaking' | 'Error';

interface JarvisWidgetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeModule: DayModule | null;
  selectedQuestionId: string | null;
  tutorLanguage: TutorLanguage;
  onChangeTutorLanguage: (lang: TutorLanguage) => void;
  apiStatus: ServerApiStatus | null;
  pendingPrompt: string | null;
  onClearPendingPrompt: () => void;
}

export function JarvisWidget({
  open,
  onOpenChange,
  activeModule,
  selectedQuestionId,
  tutorLanguage,
  onChangeTutorLanguage,
  apiStatus,
  pendingPrompt,
  onClearPendingPrompt,
}: JarvisWidgetProps) {
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState<AssistantStatus>('Disconnected');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [messages, setMessages] = useState<JarvisMessage[]>([]);
  const [textInput, setTextInput] = useState('');
  const [sendingText, setSendingText] = useState(false);

  // Voice live session state
  const [voiceActive, setVoiceActive] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [liveAssistantDraft, setLiveAssistantDraft] = useState('');
  const [readingMsgId, setReadingMsgId] = useState<string | null>(null);

  // Refs for audio & websocket (prevent stale closures inside onaudioprocess!)
  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const micMutedRef = useRef(false);
  const speakerMutedRef = useRef(false);
  const liveUserDraftRef = useRef('');
  const liveAssistantDraftRef = useRef('');
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  micMutedRef.current = micMuted;
  speakerMutedRef.current = speakerMuted;

  const currentModuleLabel = activeModule
    ? `Day ${activeModule.day} · ${COURSE_META_BY_ID[activeModule.courseId].shortName}`
    : 'Dashboard';

  const selectedQIndex =
    activeModule && selectedQuestionId
      ? activeModule.practiceQuestions.findIndex((q) => q.id === selectedQuestionId)
      : -1;

  // Scroll transcript to bottom on new message
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, liveUserDraft, liveAssistantDraft]);

  const stopScheduledAudio = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already ended
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  // Cleanly release microphone, AudioContexts, animation loop, and WebSocket
  const stopVoiceSession = useCallback(
    (preserveError: boolean = false) => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }

      if (processorRef.current) {
        try {
          processorRef.current.disconnect();
          processorRef.current.onaudioprocess = null;
        } catch {
          // ignore
        }
        processorRef.current = null;
      }

      if (mediaStreamRef.current) {
        for (const track of mediaStreamRef.current.getTracks()) {
          track.stop();
        }
        mediaStreamRef.current = null;
      }

      if (inputCtxRef.current) {
        inputCtxRef.current.close().catch(() => {});
        inputCtxRef.current = null;
      }

      stopScheduledAudio();
      if (outputCtxRef.current) {
        outputCtxRef.current.close().catch(() => {});
        outputCtxRef.current = null;
      }

      analyserRef.current = null;

      if (wsRef.current) {
        try {
          if (wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'stop' }));
          }
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }

      // Flush any trailing voice transcripts
      const trailingUser = liveUserDraftRef.current.trim();
      const trailingAssistant = liveAssistantDraftRef.current.trim();
      if (trailingUser || trailingAssistant) {
        setMessages((prev) => {
          const next = [...prev];
          if (trailingUser) {
            next.push({
              id: `u-${Date.now()}`,
              role: 'user',
              text: trailingUser,
              timestamp: new Date().toISOString(),
              mode: 'voice',
              moduleLabel: currentModuleLabel,
            });
          }
          if (trailingAssistant) {
            next.push({
              id: `a-${Date.now() + 1}`,
              role: 'assistant',
              text: trailingAssistant,
              timestamp: new Date().toISOString(),
              mode: 'voice',
              moduleLabel: currentModuleLabel,
            });
          }
          return next;
        });
      }
      liveUserDraftRef.current = '';
      liveAssistantDraftRef.current = '';
      setLiveUserDraft('');
      setLiveAssistantDraft('');
      setVoiceActive(false);
      setMicMuted(false);
      if (!preserveError) {
        setStatus('Disconnected');
      }
    },
    [currentModuleLabel, stopScheduledAudio]
  );

  // Release mic on unmount
  useEffect(() => {
    return () => {
      stopVoiceSession(false);
      readAloudManager.stop();
    };
  }, [stopVoiceSession]);

  // Waveform animation loop while voice is active
  useEffect(() => {
    if (!voiceActive) return;
    const draw = () => {
      const canvas = waveformCanvasRef.current;
      const analyser = analyserRef.current;
      if (canvas && analyser) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const data = new Uint8Array(analyser.frequencyBinCount);
          analyser.getByteFrequencyData(data);
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          const bars = 28;
          const step = Math.max(1, Math.floor(data.length / bars));
          const barWidth = canvas.width / bars - 2;
          const midY = canvas.height / 2;

          for (let i = 0; i < bars; i++) {
            const amp = micMutedRef.current ? 4 : Math.max(4, (data[i * step] / 255) * (canvas.height - 6));
            ctx.fillStyle = status === 'Speaking' ? '#0ea5e9' : '#0d9488';
            ctx.fillRect(i * (barWidth + 2), midY - amp / 2, barWidth, amp);
          }
        }
      }
      animFrameRef.current = requestAnimationFrame(draw);
    };
    animFrameRef.current = requestAnimationFrame(draw);
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [voiceActive, status]);

  const startVoiceSession = async () => {
    setErrorBanner(null);
    readAloudManager.stop();
    setReadingMsgId(null);

    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setStatus('Error');
      setErrorBanner(
        'Microphone capture is not supported in this browser. Use the text chat box below instead.'
      );
      return;
    }

    if (apiStatus && !apiStatus.geminiConfigured) {
      setStatus('Error');
      setErrorBanner(
        'Gemini API key is not configured on the server. Check Settings > Secrets in Google AI Studio.'
      );
      return;
    }

    setStatus('Connecting');

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      setStatus('Error');
      setErrorBanner(
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Microphone permission was denied. Allow microphone access in your browser bar to use voice mode, or type in the text box below.'
          : 'Could not access your microphone. Verify a mic is connected, or continue using text chat below.'
      );
      return;
    }

    mediaStreamRef.current = stream;

    try {
      const AudioCtxCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const inputCtx = new AudioCtxCtor({ sampleRate: 16000 });
      const outputCtx = new AudioCtxCtor({ sampleRate: 24000 });
      if (inputCtx.state === 'suspended') await inputCtx.resume();
      if (outputCtx.state === 'suspended') await outputCtx.resume();
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const source = inputCtx.createMediaStreamSource(stream);
      const analyser = inputCtx.createAnalyser();
      analyser.fftSize = 128;
      analyserRef.current = analyser;

      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      source.connect(analyser);
      analyser.connect(processor);
      // Connect through zero-gain node so local mic doesn't echo back to speakers
      const zeroGain = inputCtx.createGain();
      zeroGain.gain.value = 0;
      processor.connect(zeroGain);
      zeroGain.connect(inputCtx.destination);

      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${wsProto}//${window.location.host}/api/jarvis/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        const context = buildLessonContextDTO(activeModule, selectedQuestionId);
        ws.send(
          JSON.stringify({
            type: 'start',
            language: tutorLanguage,
            context,
          })
        );
      };

      processor.onaudioprocess = (event) => {
        if (micMutedRef.current) return;
        if (wsRef.current?.readyState !== WebSocket.OPEN) return;
        const channel = event.inputBuffer.getChannelData(0);
        const base64Pcm = float32ToPcm16Base64(channel);
        wsRef.current.send(JSON.stringify({ type: 'audio', audio: base64Pcm }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type: string;
            data?: string;
            text?: string;
            message?: string;
          };

          if (msg.type === 'ready') {
            setVoiceActive(true);
            setStatus('Listening');
            return;
          }

          if (msg.type === 'input_transcript' && msg.text) {
            liveUserDraftRef.current = (liveUserDraftRef.current + ' ' + msg.text).trim();
            setLiveUserDraft(liveUserDraftRef.current);
            setStatus('Thinking');
            return;
          }

          if (msg.type === 'output_transcript' && msg.text) {
            // Commit finished user utterance before assistant speaks
            if (liveUserDraftRef.current.trim()) {
              const userText = liveUserDraftRef.current.trim();
              liveUserDraftRef.current = '';
              setLiveUserDraft('');
              setMessages((prev) => [
                ...prev,
                {
                  id: `u-${Date.now()}`,
                  role: 'user',
                  text: userText,
                  timestamp: new Date().toISOString(),
                  mode: 'voice',
                  moduleLabel: currentModuleLabel,
                },
              ]);
            }
            liveAssistantDraftRef.current = (liveAssistantDraftRef.current + ' ' + msg.text).trim();
            setLiveAssistantDraft(liveAssistantDraftRef.current);
            return;
          }

          if (msg.type === 'audio' && msg.data && outputCtxRef.current) {
            setStatus('Speaking');
            if (!speakerMutedRef.current) {
              const ctx = outputCtxRef.current;
              const buffer = pcm24kBase64ToAudioBuffer(ctx, msg.data);
              const src = ctx.createBufferSource();
              src.buffer = buffer;
              src.connect(ctx.destination);
              const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
              src.start(startAt);
              nextStartTimeRef.current = startAt + buffer.duration;
              activeSourcesRef.current.push(src);
              src.onended = () => {
                activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== src);
                if (activeSourcesRef.current.length === 0 && wsRef.current?.readyState === WebSocket.OPEN) {
                  setStatus('Listening');
                }
              };
            }
            return;
          }

          if (msg.type === 'interrupted') {
            stopScheduledAudio();
            setStatus('Listening');
            return;
          }

          if (msg.type === 'turn_complete') {
            const assistantText = liveAssistantDraftRef.current.trim();
            if (assistantText) {
              liveAssistantDraftRef.current = '';
              setLiveAssistantDraft('');
              setMessages((prev) => [
                ...prev,
                {
                  id: `a-${Date.now()}`,
                  role: 'assistant',
                  text: assistantText,
                  timestamp: new Date().toISOString(),
                  mode: 'voice',
                  moduleLabel: currentModuleLabel,
                },
              ]);
            }
            if (activeSourcesRef.current.length === 0) {
              setStatus('Listening');
            }
            return;
          }

          if (msg.type === 'error') {
            setErrorBanner(msg.message || 'Voice session error. You can continue via text chat.');
            setStatus('Error');
            stopVoiceSession(true);
            return;
          }

          if (msg.type === 'closed') {
            stopVoiceSession(false);
          }
        } catch {
          // ignore malformed event
        }
      };

      ws.onerror = () => {
        setErrorBanner(
          'Live voice connection was interrupted. Text chat fallback remains ready below.'
        );
        setStatus('Error');
        stopVoiceSession(true);
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          stopVoiceSession(false);
        }
      };
    } catch {
      setStatus('Error');
      setErrorBanner('Could not initialize audio playback. Use text chat below.');
      stopVoiceSession(true);
    }
  };

  const handleSendText = useCallback(
    async (customMessage?: string) => {
      const content = (customMessage ?? textInput).trim();
      if (!content || sendingText) return;

      setErrorBanner(null);
      setTextInput('');

      const userMsg: JarvisMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: content,
        timestamp: new Date().toISOString(),
        mode: 'text',
        moduleLabel: currentModuleLabel,
      };
      setMessages((prev) => [...prev, userMsg]);
      setSendingText(true);
      if (!voiceActive) setStatus('Thinking');

      try {
        const context = buildLessonContextDTO(activeModule, selectedQuestionId);
        const historyPayload = messages.slice(-8).map((m) => ({ role: m.role, text: m.text }));
        const { reply } = await sendJarvisChat({
          message: content,
          language: tutorLanguage,
          history: historyPayload,
          context,
        });

        const assistantMsg: JarvisMessage = {
          id: `a-${Date.now() + 1}`,
          role: 'assistant',
          text: reply,
          timestamp: new Date().toISOString(),
          mode: 'text',
          moduleLabel: currentModuleLabel,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        if (!voiceActive) setStatus('Disconnected');
      } catch (err) {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : 'JARVIS could not reply right now. Your lessons and notes stay available offline.'
        );
        if (!voiceActive) setStatus('Error');
      } finally {
        setSendingText(false);
      }
    },
    [
      textInput,
      sendingText,
      currentModuleLabel,
      voiceActive,
      activeModule,
      selectedQuestionId,
      messages,
      tutorLanguage,
    ]
  );

  // Trigger quick prompt dispatched from inside a lesson ("Ask JARVIS")
  useEffect(() => {
    if (open && pendingPrompt) {
      const promptToRun = pendingPrompt;
      onClearPendingPrompt();
      handleSendText(promptToRun);
    }
  }, [open, pendingPrompt, onClearPendingPrompt, handleSendText]);

  const handleReadMessage = async (msg: JarvisMessage) => {
    if (readingMsgId === msg.id) {
      readAloudManager.stop();
      setReadingMsgId(null);
      if (!voiceActive) setStatus('Disconnected');
      return;
    }

    setReadingMsgId(msg.id);
    if (!voiceActive) setStatus('Speaking');
    await readAloudManager.speak(msg.text, tutorLanguage, {
      onEnd: () => {
        setReadingMsgId(null);
        if (!voiceActive) setStatus('Disconnected');
      },
      onError: () => {
        setReadingMsgId(null);
        if (!voiceActive) setStatus('Disconnected');
      },
    });
  };

  const handleRepeatLastResponse = () => {
    const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
    if (lastAssistant) {
      handleReadMessage(lastAssistant);
    }
  };

  const handleClearConversation = () => {
    readAloudManager.stop();
    setReadingMsgId(null);
    setMessages([]);
    setErrorBanner(null);
  };

  const statusTone: Record<AssistantStatus, string> = {
    Listening: 'text-emerald-700 dark:text-emerald-400',
    Thinking: 'text-amber-700 dark:text-amber-400',
    Speaking: 'text-sky-700 dark:text-sky-400',
    Connecting: 'text-slate-600 dark:text-slate-300',
    Disconnected: 'text-slate-500 dark:text-slate-400',
    Error: 'text-rose-700 dark:text-rose-400',
  };

  const hasLastAssistant = messages.some((m) => m.role === 'assistant');

  // Floating collapsed trigger button (bottom-right, never obstructs reading)
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        aria-label="Open JARVIS AI Learning Tutor"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 px-4 py-3 min-h-[48px] rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 shadow-lg border border-slate-700 dark:border-teal-400/40 transition-transform active:scale-95"
      >
        <Radio className="w-4 h-4 text-teal-400 dark:text-white shrink-0" aria-hidden="true" />
        <span className="text-sm font-semibold whitespace-nowrap">JARVIS Tutor</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="JARVIS AI Learning Tutor"
      className={`fixed z-50 bottom-0 right-0 sm:bottom-5 sm:right-5 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl sm:rounded-2xl overflow-hidden transition-all ${
        expanded
          ? 'w-full h-[90vh] sm:w-[560px] sm:h-[78vh] max-h-[820px]'
          : 'w-full h-[80vh] sm:w-[400px] sm:h-[600px] max-h-[85vh]'
      }`}
    >
      {/* Top Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-50 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-teal-400 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-sm font-bold tracking-tight truncate">
              JARVIS – AI Learning Tutor
            </h2>
          </div>
          <p className="text-[11px] text-slate-300 truncate mt-0.5">
            Context: {currentModuleLabel}
            {selectedQIndex >= 0 ? ` · Q${selectedQIndex + 1} selected` : ''}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? 'Compact panel size' : 'Expand panel size'}
            className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
          >
            {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              if (voiceActive) stopVoiceSession(false);
              onOpenChange(false);
            }}
            aria-label="Minimize JARVIS panel"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Status & Language Selector Row */}
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 font-medium" role="status" aria-live="polite">
          <span className="text-slate-500 dark:text-slate-400">Status:</span>
          <span className={statusTone[status]}>{status}</span>
        </div>

        <div className="inline-flex items-center gap-1" role="group" aria-label="Tutor language">
          {(
            [
              { id: 'te-en', label: 'తెలుగు + EN' },
              { id: 'te', label: 'తెలుగు' },
              { id: 'en', label: 'English' },
            ] as { id: TutorLanguage; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeTutorLanguage(opt.id)}
              aria-pressed={tutorLanguage === opt.id}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                tutorLanguage === opt.id
                  ? 'bg-teal-700 text-white dark:bg-teal-600'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Voice Controls & Live Audio Waveform */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5 bg-white dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!voiceActive ? (
            <button
              type="button"
              disabled={status === 'Connecting'}
              onClick={startVoiceSession}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
            >
              {status === 'Connecting' ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Mic className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{status === 'Connecting' ? 'Starting Voice...' : 'Start Live Voice'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stopVoiceSession(false)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold bg-rose-700 text-white hover:bg-rose-800 whitespace-nowrap"
              >
                <PhoneOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Stop Voice</span>
              </button>

              <button
                type="button"
                onClick={() => setMicMuted((m) => !m)}
                aria-pressed={micMuted}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium border whitespace-nowrap ${
                  micMuted
                    ? 'border-amber-400 bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{micMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
              </button>

              <button
                type="button"
                onClick={() => setSpeakerMuted((s) => !s)}
                aria-pressed={speakerMuted}
                aria-label={speakerMuted ? 'Unmute JARVIS speaker' : 'Mute JARVIS speaker'}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                {speakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          )}

          {/* Repeat Last & Clear Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!hasLastAssistant}
              onClick={handleRepeatLastResponse}
              title="Repeat last JARVIS response aloud"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Repeat</span>
            </button>
            <button
              type="button"
              disabled={messages.length === 0}
              onClick={handleClearConversation}
              title="Clear conversation history"
              aria-label="Clear conversation history"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Animated Microphone Indicator & Live Audio Waveform */}
        {voiceActive && (
          <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                micMuted
                  ? 'bg-slate-200 text-slate-500 dark:bg-slate-800'
                  : 'bg-teal-100 text-teal-700 dark:bg-teal-900/60 dark:text-teal-300 animate-pulse'
              }`}
              aria-hidden="true"
            >
              {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </div>
            <canvas
              ref={waveformCanvasRef}
              width={240}
              height={32}
              className="flex-1 h-8 w-full"
              aria-label="Live voice audio waveform"
            />
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-2.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorBanner}</span>
          </div>
        )}
      </div>

      {/* Conversation History & Live Transcripts */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50/50 dark:bg-slate-950/50">
        {messages.length === 0 && !liveUserDraft && !liveAssistantDraft && (
          <div className="space-y-3 py-2">
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Hello! I’m <strong>JARVIS</strong>, your Telugu-English Data Analyst mentor. Speak with <strong>Start Live Voice</strong> or type any question below—I already see your open lesson ({currentModuleLabel}).
            </p>
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Try asking:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'ఈ topic సింపుల్‌గా తెలుగులో explain చేయండి',
                  'ఈ question ఎలా solve చేయాలి?',
                  'Give a real business example in English',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => handleSendText(sample)}
                    className="text-left px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-500 transition-colors"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap font-telugu ${
                msg.role === 'user'
                  ? 'bg-teal-700 text-white dark:bg-teal-600'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
              }`}
            >
              {msg.text}
            </div>
            <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400 px-1">
              <span>{msg.role === 'user' ? 'You' : 'JARVIS'}</span>
              <span aria-hidden="true">·</span>
              <span>{msg.mode === 'voice' ? 'Voice' : 'Text'}</span>
              {msg.role === 'assistant' && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => handleReadMessage(msg)}
                    className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 hover:underline font-medium"
                  >
                    {readingMsgId === msg.id ? (
                      <>
                        <Square className="w-2.5 h-2.5" aria-hidden="true" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3 h-3" aria-hidden="true" />
                        <span>Read Aloud</span>
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        ))}

        {/* Live Voice Interim Transcripts */}
        {liveUserDraft && (
          <div className="flex flex-col items-end">
            <div className="max-w-[90%] rounded-xl px-3.5 py-2 text-xs sm:text-sm bg-teal-700/80 text-white font-telugu">
              {liveUserDraft}
            </div>
            <span className="text-[11px] text-slate-400 mt-0.5 px-1">You (speaking...)</span>
          </div>
        )}

        {liveAssistantDraft && (
          <div className="flex flex-col items-start">
            <div className="max-w-[90%] rounded-xl px-3.5 py-2 text-xs sm:text-sm bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-700 text-slate-800 dark:text-slate-100 font-telugu">
              {liveAssistantDraft}
            </div>
            <span className="text-[11px] text-teal-700 dark:text-teal-400 mt-0.5 px-1">
              JARVIS (live transcript)
            </span>
          </div>
        )}

        {sendingText && (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            <span>JARVIS is thinking...</span>
          </div>
        )}
        <div ref={transcriptEndRef} />
      </div>

      {/* Text Fallback / Chat Input Footer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendText();
        }}
        className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2"
      >
        <label htmlFor="jarvis-chat-input" className="sr-only">
          Ask JARVIS in Telugu or English
        </label>
        <input
          id="jarvis-chat-input"
          type="text"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder="Ask in Telugu or English (e.g. ఈ question ఎలా solve చేయాలి?)"
          className="flex-1 px-3 py-2.5 min-h-[42px] rounded-lg text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
        />
        <button
          type="submit"
          disabled={sendingText || !textInput.trim()}
          aria-label="Send message to JARVIS"
          className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-40 shrink-0"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>
    </aside>
  );
}
