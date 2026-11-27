import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  HelpCircle,
  Lightbulb,
  Loader2,
  RefreshCw,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import type {
  DayModule,
  InteractiveToolAction,
  LearningState,
  TutorLanguage,
} from '../data/types';
import { buildLessonContextDTO, readAloudManager, runModuleTool } from '../lib/jarvisClient';

interface InteractiveToolsSectionProps {
  module: DayModule;
  state: LearningState;
  selectedQuestionId: string;
  onSelectQuestionId: (qId: string) => void;
  tutorLanguage: TutorLanguage;
  onUpdatePracticeAnswer: (questionId: string, text: string) => void;
}

export function InteractiveToolsSection({
  module,
  state,
  selectedQuestionId,
  onSelectQuestionId,
  tutorLanguage,
  onUpdatePracticeAnswer,
}: InteractiveToolsSectionProps) {
  const [busyAction, setBusyAction] = useState<InteractiveToolAction | null>(null);
  const [resultTitle, setResultTitle] = useState<string | null>(null);
  const [resultText, setResultText] = useState<string | null>(null);
  const [resultDisclaimer, setResultDisclaimer] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [copiedOutput, setCopiedOutput] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Interview Mode interactive loop
  const [interviewActive, setInterviewActive] = useState(false);
  const [interviewRound, setInterviewRound] = useState(1);
  const [currentInterviewQuestion, setCurrentInterviewQuestion] = useState<string | null>(null);
  const [interviewDraft, setInterviewDraft] = useState('');
  const [interviewFeedback, setInterviewFeedback] = useState<string | null>(null);

  useEffect(() => {
    setResultTitle(null);
    setResultText(null);
    setResultDisclaimer(null);
    setErrorText(null);
    setInterviewActive(false);
    setInterviewRound(1);
    setCurrentInterviewQuestion(null);
    setInterviewDraft('');
    setInterviewFeedback(null);
    readAloudManager.stop();
    setIsSpeaking(false);
  }, [module.id]);

  const selectedQIndex = Math.max(
    0,
    module.practiceQuestions.findIndex((q) => q.id === selectedQuestionId)
  );
  const selectedQ = module.practiceQuestions[selectedQIndex] ?? module.practiceQuestions[0];
  const answerDraft = state.practiceAnswers[selectedQ.id] ?? '';

  const invokeTool = async (action: InteractiveToolAction, label: string) => {
    const context = buildLessonContextDTO(module, selectedQ.id);
    if (!context) return;

    setBusyAction(action);
    setErrorText(null);
    setCopiedOutput(false);

    try {
      const res = await runModuleTool({
        action,
        language: tutorLanguage,
        context,
        userAnswer: action === 'check_answer' ? answerDraft : undefined,
      });
      setResultTitle(label);
      setResultText(res.reply);
      setResultDisclaimer(res.disclaimer ?? null);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Unable to reach JARVIS tutor right now.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const startInterviewQuestion = async (roundNum: number) => {
    const context = buildLessonContextDTO(module, selectedQ.id);
    if (!context) return;

    setInterviewActive(true);
    setInterviewRound(roundNum);
    setInterviewFeedback(null);
    setInterviewDraft('');
    setBusyAction('interview_start');
    setErrorText(null);

    try {
      const res = await runModuleTool({
        action: 'interview_start',
        language: tutorLanguage,
        context,
        questionIndex: roundNum,
      });
      setCurrentInterviewQuestion(res.reply);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not start Interview Mode.');
    } finally {
      setBusyAction(null);
    }
  };

  const evaluateInterviewAnswer = async () => {
    if (!currentInterviewQuestion || !interviewDraft.trim()) return;
    const context = buildLessonContextDTO(module, selectedQ.id);
    if (!context) return;

    setBusyAction('interview_evaluate');
    setErrorText(null);

    try {
      const res = await runModuleTool({
        action: 'interview_evaluate',
        language: tutorLanguage,
        context,
        interviewQuestion: currentInterviewQuestion,
        userAnswer: interviewDraft,
      });
      setInterviewFeedback(res.reply);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not evaluate your interview answer.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReadOutput = async (textToRead: string) => {
    if (isSpeaking) {
      readAloudManager.stop();
      setIsSpeaking(false);
      return;
    }
    await readAloudManager.speak(textToRead, tutorLanguage, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedOutput(true);
      setTimeout(() => setCopiedOutput(false), 1800);
    } catch {
      setCopiedOutput(false);
    }
  };

  const isBusy = busyAction !== null;

  return (
    <section
      aria-labelledby="interactive-tools-heading"
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6"
    >
      <div>
        <h2
          id="interactive-tools-heading"
          className="text-lg font-semibold text-slate-900 dark:text-slate-50"
        >
          7. Interactive Answer Checking & AI Study Tools
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Select any practice question below, test your Excel formula / SQL / DAX / Python code, request hints before full solutions, or run Interview Mode.
        </p>
      </div>

      {/* Selected Question Switcher */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            Active Practice Question for Hints, Solution & Answer Check:
          </span>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Select question">
            {module.practiceQuestions.map((q, idx) => (
              <button
                key={q.id}
                type="button"
                onClick={() => onSelectQuestionId(q.id)}
                aria-pressed={q.id === selectedQ.id}
                className={`px-2.5 py-1 min-h-[32px] rounded-md font-mono text-xs font-medium transition-colors ${
                  q.id === selectedQ.id
                    ? 'bg-teal-700 text-white dark:bg-teal-600'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                Q{idx + 1}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
          <span className="font-mono font-semibold text-teal-700 dark:text-teal-400 mr-1.5">
            Q{selectedQIndex + 1} ({selectedQ.difficulty}):
          </span>
          {selectedQ.promptEn}
        </p>
      </div>

      {/* Core 6 One-Click Interactive Tool Buttons */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => invokeTool('explain_again', 'Simpler Telugu Explanation')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'explain_again' ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Explain Again</span>
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => invokeTool('another_example', 'Another Business Example')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Give Another Example</span>
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => invokeTool('hint', `Hint for Q${selectedQIndex + 1}`)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
        >
          <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Give Me a Hint</span>
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => invokeTool('full_solution', `Step-by-Step Solution for Q${selectedQIndex + 1}`)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
        >
          <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Show Full Solution</span>
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => invokeTool('generate_questions', 'Extra Practice Questions (Basic / Medium / Advanced)')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
        >
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Generate Practice Questions</span>
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => startInterviewQuestion(1)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 disabled:opacity-50 whitespace-nowrap"
        >
          <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Interview Mode</span>
        </button>
      </div>

      {/* Check My Answer Input Workspace */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="practice-answer-editor"
            className="text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Check My Answer (Q{selectedQIndex + 1})
          </label>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Draft auto-saved locally · AI feedback (not live execution)
          </span>
        </div>

        <textarea
          id="practice-answer-editor"
          rows={4}
          value={answerDraft}
          onChange={(e) => onUpdatePracticeAnswer(selectedQ.id, e.target.value)}
          placeholder="Type your Excel formula (e.g., =SUMIFS(...)), SQL query, DAX measure, Python code, or written explanation..."
          className="w-full rounded-lg p-3.5 text-xs sm:text-sm font-mono leading-relaxed bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:text-slate-400"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={isBusy || !answerDraft.trim()}
            onClick={() => invokeTool('check_answer', `AI Review of Your Q${selectedQIndex + 1} Answer`)}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
          >
            {busyAction === 'check_answer' ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            )}
            <span>Check My Answer</span>
          </button>

          {answerDraft.trim() && (
            <button
              type="button"
              onClick={() => onUpdatePracticeAnswer(selectedQ.id, '')}
              className="text-xs text-slate-500 hover:text-rose-700 dark:hover:text-rose-400"
            >
              Clear draft
            </button>
          )}
        </div>
      </div>

      {/* Loading Indicator */}
      {isBusy && (
        <div role="status" className="flex items-center gap-2 text-xs text-teal-700 dark:text-teal-400">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>JARVIS is preparing your personalized response...</span>
        </div>
      )}

      {/* Error Box */}
      {errorText && (
        <div
          role="alert"
          className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorText}</span>
        </div>
      )}

      {/* Tool Output Display */}
      {resultText && (
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-teal-800 dark:text-teal-300">
              {resultTitle}
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleReadOutput(resultText)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {isSpeaking ? (
                  <>
                    <Square className="w-3 h-3" aria-hidden="true" />
                    <span>Stop Reading</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Read Aloud</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleCopy(resultText)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {copiedOutput ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {resultDisclaimer && (
            <p className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
              Note: {resultDisclaimer}
            </p>
          )}

          <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-200 font-telugu">
            {resultText}
          </div>
        </div>
      )}

      {/* Interactive Interview Mode Panel */}
      {interviewActive && (
        <div className="rounded-lg border border-teal-300 dark:border-teal-800 bg-teal-50/40 dark:bg-teal-950/20 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-teal-900 dark:text-teal-200">
              Interview Mode — Question #{interviewRound} (Day {module.day})
            </h3>
            <button
              type="button"
              onClick={() => setInterviewActive(false)}
              className="text-xs text-slate-600 dark:text-slate-400 hover:underline"
            >
              Exit Interview Mode
            </button>
          </div>

          {currentInterviewQuestion && (
            <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-900 dark:text-slate-100 font-telugu">
              {currentInterviewQuestion}
            </div>
          )}

          <div className="space-y-2.5">
            <label htmlFor="interview-answer-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Your Interview Answer:
            </label>
            <textarea
              id="interview-answer-input"
              rows={3}
              value={interviewDraft}
              onChange={(e) => setInterviewDraft(e.target.value)}
              placeholder="Write how you would explain this to an interviewer..."
              className="w-full rounded-lg p-3 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isBusy || !interviewDraft.trim()}
                onClick={evaluateInterviewAnswer}
                className="px-4 py-2 min-h-[40px] rounded-lg text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 disabled:opacity-45"
              >
                Evaluate My Answer
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => startInterviewQuestion(interviewRound + 1)}
                className="px-4 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Next Interview Question
              </button>
            </div>
          </div>

          {interviewFeedback && (
            <div className="pt-3 border-t border-teal-200 dark:border-teal-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                  Interviewer Coaching Feedback (AI Review)
                </span>
                <button
                  type="button"
                  onClick={() => handleReadOutput(interviewFeedback)}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                >
                  {isSpeaking ? 'Stop Reading' : 'Read Aloud'}
                </button>
              </div>
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-200 font-telugu">
                {interviewFeedback}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
