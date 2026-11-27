import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  FileText,
  Radio,
  Square,
  Target,
  Volume2,
} from 'lucide-react';
import { COURSE_META_BY_ID, MODULE_BY_DAY, TOTAL_MODULES_COUNT } from '../data/curriculum';
import type {
  DayModule,
  LearningState,
  QuestionDifficulty,
  TutorLanguage,
  VideoBookmark,
} from '../data/types';
import { readAloudManager } from '../lib/jarvisClient';
import { YouTubeTutorialsSection } from './YouTubeTutorialsSection';
import { InteractiveToolsSection } from './InteractiveToolsSection';

type ReadingLanguage = 'bilingual' | 'en' | 'te';

interface ModuleDetailViewProps {
  module: DayModule;
  state: LearningState;
  selectedQuestionId: string;
  onSelectQuestionId: (qId: string) => void;
  tutorLanguage: TutorLanguage;
  onChangeReadingLanguage: (lang: ReadingLanguage) => void;
  onBackToCurriculum: () => void;
  onNavigateModule: (moduleId: string) => void;
  onToggleComplete: (moduleId: string) => void;
  onToggleRevision: (moduleId: string) => void;
  onUpdateNote: (moduleId: string, text: string) => void;
  onUpdatePracticeAnswer: (questionId: string, text: string) => void;
  onToggleChecklistItem: (moduleId: string, itemKey: string) => void;
  onToggleVideoBookmark: (bookmark: Omit<VideoBookmark, 'savedAt'>) => void;
  onAddManualVideo: (
    moduleId: string,
    urlOrId: string,
    title: string,
    languageLabel: 'Telugu' | 'English Fallback' | 'Manual'
  ) => { ok: true } | { ok: false; error: string };
  onRemoveManualVideo: (moduleId: string, videoId: string) => void;
  onAskJarvis: (prompt?: string) => void;
  onOpenDatasets: () => void;
}

const CHECKLIST_ITEMS = [
  { key: 'concept', label: 'Reviewed Telugu & English explanation and key syntax' },
  { key: 'example', label: 'Reproduced the worked example hands-on' },
  { key: 'practice', label: 'Attempted the 6 practice questions (Basic, Medium, Practical)' },
  { key: 'notes', label: 'Saved personal summary notes for revision' },
];

export function ModuleDetailView({
  module,
  state,
  selectedQuestionId,
  onSelectQuestionId,
  tutorLanguage,
  onChangeReadingLanguage,
  onBackToCurriculum,
  onNavigateModule,
  onToggleComplete,
  onToggleRevision,
  onUpdateNote,
  onUpdatePracticeAnswer,
  onToggleChecklistItem,
  onToggleVideoBookmark,
  onAddManualVideo,
  onRemoveManualVideo,
  onAskJarvis,
  onOpenDatasets,
}: ModuleDetailViewProps) {
  const [copiedSyntax, setCopiedSyntax] = useState(false);
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [readingExplanation, setReadingExplanation] = useState(false);

  const langMode = state.preferences?.readingLanguage ?? 'bilingual';

  useEffect(() => {
    setCopiedSyntax(false);
    setOpenHints({});
    readAloudManager.stop();
    setReadingExplanation(false);
  }, [module.id]);

  const isDone = state.completedIds.includes(module.id);
  const isRevision = state.revisionIds.includes(module.id);
  const completedDate = state.completionTimestamps[module.id];
  const noteValue = state.notes[module.id] ?? '';
  const noteUpdatedAt = state.noteUpdatedAt[module.id];
  const sourceOverride = state.sourceOverrides[module.id];
  const checkedItems = state.moduleChecklists?.[module.id] ?? [];

  const courseMeta = COURSE_META_BY_ID[module.courseId];
  const prevModule = module.day > 1 ? MODULE_BY_DAY[module.day - 1] : null;
  const nextModule = module.day < TOTAL_MODULES_COUNT ? MODULE_BY_DAY[module.day + 1] : null;

  const learningObjectives = [
    `Understand the purpose, inputs, and business role of ${module.title} in ${courseMeta.name}.`,
    `Write and verify ${module.syntaxTitle.toLowerCase()} cleanly without syntax or edge-case bugs.`,
    `Apply the concept to ${module.workedExample.scenario.toLowerCase().replace(/\.$/, '')}.`,
    `Solve 6 progressive practice questions (2 Basic, 2 Medium, 2 Practical) and summarize key takeaways in your own notes.`,
  ];

  const handleCopySyntax = async () => {
    try {
      await navigator.clipboard.writeText(module.syntaxOrSteps);
      setCopiedSyntax(true);
      setTimeout(() => setCopiedSyntax(false), 1800);
    } catch {
      setCopiedSyntax(false);
    }
  };

  const handleReadExplanation = async () => {
    if (readingExplanation) {
      readAloudManager.stop();
      setReadingExplanation(false);
      return;
    }
    const spokenText =
      langMode === 'en'
        ? `${module.title}. ${module.explanationEn}`
        : langMode === 'te'
          ? `${module.teluguTitle}. ${module.explanationTe}`
          : `${module.title}. ${module.explanationTe} ${module.explanationEn}`;

    await readAloudManager.speak(spokenText, tutorLanguage, {
      onStart: () => setReadingExplanation(true),
      onEnd: () => setReadingExplanation(false),
      onError: () => setReadingExplanation(false),
    });
  };

  const toggleHint = (qId: string) => {
    setOpenHints((prev) => ({ ...prev, [qId]: !prev[qId] }));
  };

  const difficultyLabels: Record<QuestionDifficulty, { en: string; te: string; color: string }> = {
    basic: {
      en: 'Basic',
      te: 'ప్రాథమికం',
      color: 'text-emerald-700 dark:text-emerald-400',
    },
    medium: {
      en: 'Medium',
      te: 'మధ్యస్థం',
      color: 'text-amber-700 dark:text-amber-400',
    },
    practical: {
      en: 'Practical',
      te: 'ప్రాక్టికల్',
      color: 'text-sky-700 dark:text-sky-400',
    },
  };

  const groupedQuestions: { level: QuestionDifficulty; items: DayModule['practiceQuestions'] }[] = [
    {
      level: 'basic',
      items: module.practiceQuestions.filter((q) => q.difficulty === 'basic'),
    },
    {
      level: 'medium',
      items: module.practiceQuestions.filter((q) => q.difficulty === 'medium'),
    },
    {
      level: 'practical',
      items: module.practiceQuestions.filter((q) => q.difficulty === 'practical'),
    },
  ];

  const selectedQIndex = Math.max(
    0,
    module.practiceQuestions.findIndex((q) => q.id === selectedQuestionId)
  );

  const formatTimestamp = (iso: string | undefined) => {
    if (!iso) return null;
    try {
      return new Date(iso).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <article className="max-w-4xl mx-auto space-y-8 pb-16">
      {/* Top Breadcrumb & Prev/Next Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToCurriculum}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Curriculum</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!prevModule}
            onClick={() => prevModule && onNavigateModule(prevModule.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{prevModule ? `Day ${prevModule.day}` : 'Start'}</span>
          </button>
          <button
            type="button"
            disabled={!nextModule}
            onClick={() => nextModule && onNavigateModule(nextModule.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <span>{nextModule ? `Day ${nextModule.day}` : 'End'}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Lesson Header Card */}
      <header className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
            Day {module.day} of {TOTAL_MODULES_COUNT}
          </span>
          <span aria-hidden="true">·</span>
          <span className={`font-medium ${courseMeta.accentTextClass}`}>
            {courseMeta.name} (Lesson {module.courseDay}/{courseMeta.totalModules})
          </span>
          <span aria-hidden="true">·</span>
          <span>{module.studyHours} Study Hours</span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {sourceOverride
              ? `Source Attached (${sourceOverride.sourceFileName}) + Supplement`
              : 'Labeled Supplement'}
          </span>
        </div>

        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {module.title}
          </h1>
          <p className="font-telugu mt-1.5 text-base sm:text-lg text-slate-600 dark:text-slate-300">
            {module.teluguTitle}
          </p>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Suggested 2-hour split: {module.studySplit}
        </p>

        {/* Quick Controls Row */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2.5 px-4 py-2.5 min-h-[44px] rounded-lg border cursor-pointer select-none transition-colors bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 hover:border-teal-600">
              <input
                type="checkbox"
                checked={isDone}
                onChange={() => onToggleComplete(module.id)}
                className="w-4 h-4 accent-teal-700 dark:accent-teal-500 rounded cursor-pointer"
              />
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {isDone ? 'Completed' : 'Mark Day Complete'}
              </span>
            </label>

            <button
              type="button"
              onClick={() => onToggleRevision(module.id)}
              aria-pressed={isRevision}
              className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg text-sm font-medium border transition-colors whitespace-nowrap ${
                isRevision
                  ? 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-700'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isRevision ? 'fill-current' : ''}`} aria-hidden="true" />
              <span>{isRevision ? 'Flagged for Revision' : 'Flag for Revision'}</span>
            </button>
          </div>

          <div
            className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start md:self-auto"
            role="group"
            aria-label="Lesson language display"
          >
            {(
              [
                { id: 'bilingual', label: 'EN + తెలుగు' },
                { id: 'en', label: 'English' },
                { id: 'te', label: 'తెలుగు' },
              ] as { id: ReadingLanguage; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeReadingLanguage(opt.id)}
                aria-pressed={langMode === opt.id}
                className={`px-3 py-1.5 min-h-[34px] rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  langMode === opt.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Optional User-Attached Source Curriculum Text */}
      {sourceOverride && (
        <section
          aria-labelledby="source-override-heading"
          className="rounded-xl bg-teal-50/60 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 p-6 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="source-override-heading"
              className="text-base font-semibold text-teal-900 dark:text-teal-200 flex items-center gap-2"
            >
              <FileText className="w-4 h-4" aria-hidden="true" />
              Imported Source Curriculum Text
            </h2>
            <span className="text-xs text-teal-800 dark:text-teal-300 font-mono">
              Source: {sourceOverride.sourceFileName}
            </span>
          </div>
          <pre className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-200 font-sans">
            {sourceOverride.rawText}
          </pre>
        </section>
      )}

      {/* SECTION 1: Learning Objectives */}
      <section
        aria-labelledby="objectives-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-4"
      >
        <h2
          id="objectives-heading"
          className="text-lg font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2"
        >
          <Target className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
          <span>1. Learning Objectives</span>
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300 max-w-[70ch]">
          {learningObjectives.map((obj, idx) => (
            <li key={idx}>{obj}</li>
          ))}
        </ul>
      </section>

      {/* SECTION 2: Theoretical Explanation (+ Read Aloud) */}
      <section
        aria-labelledby="explanation-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="explanation-heading"
              className="text-lg font-semibold text-slate-900 dark:text-slate-50"
            >
              2. Theoretical Explanation
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Bilingual Telugu-English guide · Supplement reference
            </span>
          </div>

          <button
            type="button"
            onClick={handleReadExplanation}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {readingExplanation ? (
              <>
                <Square className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                <span>Stop Reading</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                <span>Read Aloud</span>
              </>
            )}
          </button>
        </div>

        {(langMode === 'bilingual' || langMode === 'en') && (
          <div className="max-w-[70ch]">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              English
            </h3>
            <p className="text-[15px] leading-7 text-slate-800 dark:text-slate-200">
              {module.explanationEn}
            </p>
          </div>
        )}

        {(langMode === 'bilingual' || langMode === 'te') && (
          <div
            className={`max-w-[70ch] ${
              langMode === 'bilingual'
                ? 'pt-4 border-t border-slate-100 dark:border-slate-800'
                : ''
            }`}
          >
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              తెలుగు వివరణ (Telugu Explanation)
            </h3>
            <p className="font-telugu text-[15px] text-slate-800 dark:text-slate-200">
              {module.explanationTe}
            </p>
          </div>
        )}
      </section>

      {/* SECTION 3: Syntax and Formulas */}
      <section
        aria-labelledby="syntax-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="syntax-heading"
              className="text-lg font-semibold text-slate-900 dark:text-slate-50"
            >
              3. Syntax and Formulas
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {module.syntaxTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopySyntax}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {copiedSyntax ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy Formula / Code</span>
              </>
            )}
          </button>
        </div>

        <pre className="p-4 sm:p-5 rounded-lg bg-slate-950 text-slate-100 dark:border dark:border-slate-800 overflow-x-auto text-xs sm:text-sm leading-relaxed font-mono">
          <code>{module.syntaxOrSteps}</code>
        </pre>
      </section>

      {/* SECTION 4: Step-by-Step Worked Examples */}
      <section
        aria-labelledby="example-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="example-heading"
            className="text-lg font-semibold text-slate-900 dark:text-slate-50"
          >
            4. Step-by-Step Worked Examples
          </h2>
          <button
            type="button"
            onClick={onOpenDatasets}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
          >
            <Database className="w-3.5 h-3.5" aria-hidden="true" />
            Open Practice Datasets
          </button>
        </div>

        <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300 max-w-[70ch]">
          <div>
            <span className="font-semibold text-slate-900 dark:text-slate-100">Scenario: </span>
            {module.workedExample.scenario}
          </div>

          <div>
            <span className="font-semibold text-slate-900 dark:text-slate-100">Sample Input: </span>
            <span className="font-mono text-xs sm:text-sm text-slate-800 dark:text-slate-200">
              {module.workedExample.inputSample}
            </span>
          </div>

          <div className="pt-2">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              Walkthrough Steps
            </h3>
            <ol className="list-decimal pl-5 space-y-2 leading-relaxed">
              {module.workedExample.steps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ol>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <p>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Expected Output:{' '}
              </span>
              {module.workedExample.outputResult}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              <strong className="text-slate-800 dark:text-slate-200">Analyst Takeaway: </strong>
              {module.workedExample.takeaway}
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 5: Telugu Video Tutorials */}
      <YouTubeTutorialsSection
        module={module}
        state={state}
        onToggleBookmark={onToggleVideoBookmark}
        onAddManualVideo={onAddManualVideo}
        onRemoveManualVideo={onRemoveManualVideo}
      />

      {/* SECTION 6: Six Practice Questions (Selectable for JARVIS & Answer Checking) */}
      <section
        aria-labelledby="practice-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6"
      >
        <div>
          <h2
            id="practice-heading"
            className="text-lg font-semibold text-slate-900 dark:text-slate-50"
          >
            6. Six Practice Questions (2 Basic · 2 Medium · 2 Practical)
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Click “Select for JARVIS” on any question so JARVIS and the Interactive Answer Checker automatically focus on that exact question.
          </p>
        </div>

        <div className="space-y-6">
          {groupedQuestions.map((group) => {
            const meta = difficultyLabels[group.level];
            return (
              <div key={group.level} className="space-y-3">
                <h3 className={`text-sm font-semibold ${meta.color}`}>
                  {meta.en} ({meta.te})
                </h3>
                <ol className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                  {group.items.map((q, idx) => {
                    const isHintOpen = Boolean(openHints[q.id]);
                    const isSelected = q.id === selectedQuestionId;
                    const hasSavedDraft = Boolean(state.practiceAnswers?.[q.id]?.trim());
                    const globalNum =
                      group.level === 'basic'
                        ? idx + 1
                        : group.level === 'medium'
                          ? idx + 3
                          : idx + 5;
                    return (
                      <li
                        key={q.id}
                        className={`py-4 px-3 -mx-3 rounded-lg transition-colors space-y-2 ${
                          isSelected ? 'bg-teal-50/60 dark:bg-teal-950/30' : ''
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <span className="font-mono text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400 pt-1 shrink-0">
                            Q{globalNum}.
                          </span>
                          <div className="space-y-1.5 flex-1 max-w-[70ch]">
                            {(langMode === 'bilingual' || langMode === 'en') && (
                              <p className="text-sm leading-relaxed text-slate-900 dark:text-slate-100">
                                {q.promptEn}
                              </p>
                            )}
                            {(langMode === 'bilingual' || langMode === 'te') && (
                              <p className="font-telugu text-sm text-slate-600 dark:text-slate-300">
                                {q.promptTe}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-3 pt-1.5">
                              <button
                                type="button"
                                onClick={() => onSelectQuestionId(q.id)}
                                aria-pressed={isSelected}
                                className={`text-xs font-semibold ${
                                  isSelected
                                    ? 'text-teal-800 dark:text-teal-300 underline'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400'
                                }`}
                              >
                                {isSelected ? 'Selected for JARVIS' : 'Select for JARVIS'}
                              </button>

                              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>

                              <button
                                type="button"
                                onClick={() => toggleHint(q.id)}
                                aria-expanded={isHintOpen}
                                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                              >
                                <span>{isHintOpen ? 'Hide built-in hint' : 'Show built-in hint'}</span>
                                {isHintOpen ? (
                                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </button>

                              {hasSavedDraft && (
                                <>
                                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                                  <span className="text-xs text-emerald-700 dark:text-emerald-400">
                                    Answer draft saved
                                  </span>
                                </>
                              )}
                            </div>

                            {isHintOpen && (
                              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 mt-2">
                                <strong className="text-slate-800 dark:text-slate-100">
                                  Hint:{' '}
                                </strong>
                                {q.hint}
                              </p>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 7: Interactive Answer Checking & AI Learning Tools */}
      <InteractiveToolsSection
        module={module}
        state={state}
        selectedQuestionId={selectedQuestionId}
        onSelectQuestionId={onSelectQuestionId}
        tutorLanguage={tutorLanguage}
        onUpdatePracticeAnswer={onUpdatePracticeAnswer}
      />

      {/* SECTION 8: Ask JARVIS Contextual Strip */}
      <section
        aria-labelledby="ask-jarvis-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2
              id="ask-jarvis-heading"
              className="text-lg font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2"
            >
              <Radio className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
              <span>8. Ask JARVIS (Voice or Text Tutor)</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              JARVIS already knows you are studying Day {module.day} ({module.title}) with Q{selectedQIndex + 1} selected. Ask in Telugu, English, or mixed Telugu-English.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onAskJarvis()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open JARVIS Tutor</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            'ఈ question ఎలా solve చేయాలి? స్టెప్ బై స్టెప్ hint ఇవ్వండి.',
            `Day ${module.day} (${module.title}) ను తెలుగులో సులభంగా వివరించండి.`,
            'Explain the syntax line by line and warn me about common mistakes.',
            'Take a quick 3-question mini quiz on this lesson.',
          ].map((quickPrompt) => (
            <button
              key={quickPrompt}
              type="button"
              onClick={() => onAskJarvis(quickPrompt)}
              className="text-left px-3.5 py-2 min-h-[38px] rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-500 transition-colors font-telugu"
            >
              {quickPrompt}
            </button>
          ))}
        </div>
      </section>

      {/* SECTION 9: Personal Notes and Summary */}
      <section
        aria-labelledby="notes-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="notes-heading"
              className="text-lg font-semibold text-slate-900 dark:text-slate-50"
            >
              9. Personal Notes and Summary (Day {module.day})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Auto-saved immediately to localStorage. Preserved across reloads and included in JSON backups.
            </p>
          </div>
          {noteUpdatedAt && (
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Saved {formatTimestamp(noteUpdatedAt)}
            </span>
          )}
        </div>

        <label htmlFor="module-notes-input" className="sr-only">
          Personal notes for Day {module.day}
        </label>
        <textarea
          id="module-notes-input"
          rows={6}
          value={noteValue}
          onChange={(e) => onUpdateNote(module.id, e.target.value)}
          placeholder="Write your Telugu/English summary, tricky formula edge cases, SQL queries you tested, or follow-up questions..."
          className="w-full rounded-lg p-3.5 text-sm leading-relaxed bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
        />

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono tabular-nums">{noteValue.length} characters</span>
          {noteValue.length > 0 && (
            <button
              type="button"
              onClick={() => onUpdateNote(module.id, '')}
              className="text-rose-700 dark:text-rose-400 hover:underline font-medium"
            >
              Clear note
            </button>
          )}
        </div>
      </section>

      {/* SECTION 10: Completion Checklist */}
      <section
        aria-labelledby="checklist-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2
              id="checklist-heading"
              className="text-lg font-semibold text-slate-900 dark:text-slate-50"
            >
              10. Completion Checklist
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Self-check your 2-hour study session before marking the day complete below.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {checkedItems.length}/{CHECKLIST_ITEMS.length}
          </span>
        </div>

        <ul className="space-y-2.5">
          {CHECKLIST_ITEMS.map((item) => {
            const checked = checkedItems.includes(item.key);
            return (
              <li key={item.key}>
                <label className="flex items-center gap-3 cursor-pointer text-sm text-slate-700 dark:text-slate-300 min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleChecklistItem(module.id, item.key)}
                    className="w-4 h-4 accent-teal-700 dark:accent-teal-500 rounded cursor-pointer"
                  />
                  <span className={checked ? 'line-through text-slate-400 dark:text-slate-500' : ''}>
                    {item.label}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </section>

      {/* SECTION 11: Mark as Complete Button */}
      <section
        aria-labelledby="complete-action-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div className="space-y-1">
          <h2
            id="complete-action-heading"
            className="text-lg font-semibold text-slate-900 dark:text-slate-50"
          >
            11. Finish Day {module.day}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isDone && completedDate
              ? `Marked complete on ${completedDate} (self-reported). You can unmark or undo anytime.`
              : 'Completion is strictly self-reported — watching videos or asking JARVIS will never auto-complete a module.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleComplete(module.id)}
            className={`inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              isDone
                ? 'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500'
                : 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>{isDone ? 'Completed (Click to Unmark)' : 'Mark as Complete'}</span>
          </button>
        </div>
      </section>

      {/* Bottom Prev / Next Module Navigation */}
      <nav
        aria-label="Lesson pagination"
        className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2"
      >
        {prevModule ? (
          <button
            type="button"
            onClick={() => onNavigateModule(prevModule.id)}
            className="flex-1 text-left px-4 py-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-500/60 transition-colors"
          >
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              ← Previous Module (Day {prevModule.day})
            </span>
            <span className="mt-0.5 block text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {prevModule.title}
            </span>
          </button>
        ) : (
          <div className="flex-1" />
        )}

        {nextModule ? (
          <button
            type="button"
            onClick={() => onNavigateModule(nextModule.id)}
            className="flex-1 text-right px-4 py-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-500/60 transition-colors"
          >
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              Next Module (Day {nextModule.day}) →
            </span>
            <span className="mt-0.5 block text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {nextModule.title}
            </span>
          </button>
        ) : (
          <div className="flex-1" />
        )}
      </nav>
    </article>
  );
}
