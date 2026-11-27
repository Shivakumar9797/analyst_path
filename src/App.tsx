import { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, Moon, Sun, Undo2 } from 'lucide-react';
import { ALL_MODULES, MODULE_BY_ID } from './data/curriculum';
import type {
  ActiveView,
  CourseId,
  LearningState,
  ServerApiStatus,
  SourceOverride,
  TutorLanguage,
  VideoBookmark,
} from './data/types';
import {
  addManualVideoState,
  computeProgress,
  createInitialState,
  loadLearningState,
  removeManualVideoState,
  saveLearningState,
  THEME_KEY,
  toggleChecklistItemState,
  toggleModuleCompletionState,
  toggleModuleRevisionState,
  toggleVideoBookmarkState,
  updateModuleNoteState,
  updatePracticeAnswerState,
  updatePreferencesState,
  updateTutorLanguageState,
} from './lib/storage';
import { fetchApiStatus } from './lib/jarvisClient';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { CurriculumView, type CompletionFilter } from './components/CurriculumView';
import { ModuleDetailView } from './components/ModuleDetailView';
import { DatasetsView } from './components/DatasetsView';
import { BackupStorageView } from './components/BackupStorageView';
import { UndoBanner } from './components/UndoBanner';
import { JarvisWidget } from './components/JarvisWidget';

interface UndoEntry {
  previousState: LearningState;
  label: string;
}

export default function App() {
  const [state, setState] = useState<LearningState>(() => loadLearningState());
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [apiStatus, setApiStatus] = useState<ServerApiStatus | null>(null);

  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [activeModuleId, setActiveModuleId] = useState<string>(
    () => loadLearningState().lastViewedModuleId ?? ALL_MODULES[0].id
  );
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>(
    () => (MODULE_BY_ID[loadLearningState().lastViewedModuleId ?? ALL_MODULES[0].id] ?? ALL_MODULES[0]).practiceQuestions[0].id
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // JARVIS floating tutor state
  const [jarvisOpen, setJarvisOpen] = useState(false);
  const [jarvisPendingPrompt, setJarvisPendingPrompt] = useState<string | null>(null);

  // Curriculum search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState<CourseId | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<CompletionFilter>('all');

  // Dark mode state synced with <html> class & localStorage
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage quota errors
    }
  }, [isDark]);

  // Persist learning state to localStorage on every update
  useEffect(() => {
    saveLearningState(state);
  }, [state]);

  // Fetch safe boolean server API readiness status on mount
  useEffect(() => {
    fetchApiStatus().then((res) => {
      if (res) setApiStatus(res);
    });
  }, []);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileMenuOpen]);

  const progress = useMemo(() => computeProgress(state), [state]);
  const activeModule = MODULE_BY_ID[activeModuleId] ?? ALL_MODULES[0];

  // Keep selectedQuestionId valid whenever activeModule changes
  useEffect(() => {
    const belongs = activeModule.practiceQuestions.some((q) => q.id === selectedQuestionId);
    if (!belongs && activeModule.practiceQuestions[0]) {
      setSelectedQuestionId(activeModule.practiceQuestions[0].id);
    }
  }, [activeModule, selectedQuestionId]);

  const commitUndoableChange = useCallback(
    (nextState: LearningState, label: string) => {
      setUndoStack((prev) => [...prev.slice(-19), { previousState: state, label }]);
      setState(nextState);
      setBannerMessage(label);
    },
    [state]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setState(last.previousState);
      setBannerMessage(null);
      return prev.slice(0, -1);
    });
  }, []);

  const handleOpenModule = useCallback((moduleId: string) => {
    const mod = MODULE_BY_ID[moduleId];
    if (!mod) return;
    setActiveModuleId(moduleId);
    setSelectedQuestionId(mod.practiceQuestions[0]?.id ?? '');
    setActiveView('module');
    setState((prev) => ({
      ...prev,
      lastViewedModuleId: moduleId,
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleToggleComplete = useCallback(
    (moduleId: string) => {
      const mod = MODULE_BY_ID[moduleId];
      if (!mod) return;
      const { nextState, markedComplete } = toggleModuleCompletionState(state, moduleId);
      commitUndoableChange(
        nextState,
        markedComplete ? `Marked Day ${mod.day} complete` : `Unmarked Day ${mod.day}`
      );
    },
    [state, commitUndoableChange]
  );

  const handleToggleRevision = useCallback(
    (moduleId: string) => {
      const mod = MODULE_BY_ID[moduleId];
      if (!mod) return;
      const { nextState, flagged } = toggleModuleRevisionState(state, moduleId);
      commitUndoableChange(
        nextState,
        flagged
          ? `Flagged Day ${mod.day} for revision`
          : `Removed revision flag on Day ${mod.day}`
      );
    },
    [state, commitUndoableChange]
  );

  const handleUpdateNote = useCallback(
    (moduleId: string, text: string) => {
      const existing = state.notes[moduleId] ?? '';
      if (text === '' && existing.trim().length > 0) {
        const mod = MODULE_BY_ID[moduleId];
        const nextState = updateModuleNoteState(state, moduleId, '');
        commitUndoableChange(nextState, `Cleared note for Day ${mod?.day ?? ''}`);
        return;
      }
      setState((prev) => updateModuleNoteState(prev, moduleId, text));
    },
    [state, commitUndoableChange]
  );

  const handleUpdatePracticeAnswer = useCallback((questionId: string, text: string) => {
    setState((prev) => updatePracticeAnswerState(prev, questionId, text));
  }, []);

  const handleToggleChecklistItem = useCallback((moduleId: string, itemKey: string) => {
    setState((prev) => toggleChecklistItemState(prev, moduleId, itemKey));
  }, []);

  const handleToggleVideoBookmark = useCallback(
    (bookmark: Omit<VideoBookmark, 'savedAt'>) => {
      const { nextState, bookmarked } = toggleVideoBookmarkState(state, bookmark);
      commitUndoableChange(
        nextState,
        bookmarked ? 'Bookmarked YouTube tutorial' : 'Removed video bookmark'
      );
    },
    [state, commitUndoableChange]
  );

  const handleAddManualVideo = useCallback(
    (
      moduleId: string,
      urlOrId: string,
      title: string,
      languageLabel: 'Telugu' | 'English Fallback' | 'Manual'
    ): { ok: true } | { ok: false; error: string } => {
      const res = addManualVideoState(state, moduleId, urlOrId, title, languageLabel);
      if (!res.ok) return { ok: false, error: res.error };
      commitUndoableChange(res.nextState, 'Pinned YouTube video to module');
      return { ok: true };
    },
    [state, commitUndoableChange]
  );

  const handleRemoveManualVideo = useCallback(
    (moduleId: string, videoId: string) => {
      const nextState = removeManualVideoState(state, moduleId, videoId);
      commitUndoableChange(nextState, 'Removed pinned YouTube video');
    },
    [state, commitUndoableChange]
  );

  const handleChangeTutorLanguage = useCallback((lang: TutorLanguage) => {
    setState((prev) => updateTutorLanguageState(prev, lang));
  }, []);

  const handleChangeReadingLanguage = useCallback((readingLanguage: 'bilingual' | 'en' | 'te') => {
    setState((prev) => updatePreferencesState(prev, { readingLanguage }));
  }, []);

  const handleAskJarvis = useCallback((prompt?: string) => {
    setJarvisOpen(true);
    if (prompt) {
      setJarvisPendingPrompt(prompt);
    }
  }, []);

  const handleSelectCourse = useCallback((courseId: CourseId) => {
    setCourseFilter(courseId);
    setStatusFilter('all');
    setActiveView('curriculum');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenRevisionFilter = useCallback(() => {
    setCourseFilter('all');
    setStatusFilter('revision');
    setSearchQuery('');
    setActiveView('curriculum');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleReplaceStateFromBackup = useCallback(
    (importedState: LearningState) => {
      commitUndoableChange(importedState, 'Restored data from JSON backup');
    },
    [commitUndoableChange]
  );

  const handleAttachSourceOverrides = useCallback(
    (overrides: SourceOverride[], fileName: string) => {
      const merged = { ...state.sourceOverrides };
      for (const ov of overrides) {
        merged[ov.moduleId] = ov;
      }
      commitUndoableChange(
        { ...state, sourceOverrides: merged },
        `Attached ${overrides.length} source lessons (${fileName})`
      );
    },
    [state, commitUndoableChange]
  );

  const handleClearSourceOverrides = useCallback(() => {
    commitUndoableChange(
      { ...state, sourceOverrides: {} },
      'Removed attached source text files'
    );
  }, [state, commitUndoableChange]);

  const handleResetAllProgress = useCallback(() => {
    commitUndoableChange(createInitialState(), 'Reset all local progress & notes');
  }, [commitUndoableChange]);

  const latestUndoLabel =
    undoStack.length > 0 ? undoStack[undoStack.length - 1].label : null;
  const tutorLanguage = state.preferences?.tutorLanguage ?? 'te-en';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Accessible Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-teal-700 focus:text-white focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Compact Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between gap-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex items-center justify-center w-10 h-10 -ml-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setActiveView('dashboard')}
            className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap truncate"
          >
            Analyst Path
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mr-1">
            {progress.completedCount}/180
          </span>
          {undoStack.length > 0 && (
            <button
              type="button"
              onClick={handleUndo}
              aria-label="Undo last action"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Undo2 className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Sidebar Navigation */}
      <Sidebar
        activeView={activeView}
        selectedCourseFilter={courseFilter}
        progress={progress}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onNavigate={(view) => {
          setActiveView(view);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSelectCourse={handleSelectCourse}
        canUndo={undoStack.length > 0}
        undoLabel={latestUndoLabel}
        onUndo={handleUndo}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <main id="main-content" className="flex-1 lg:pl-64 min-w-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 lg:py-10">
          {activeView === 'dashboard' && (
            <DashboardView
              state={state}
              progress={progress}
              apiStatus={apiStatus}
              onOpenModule={handleOpenModule}
              onSelectCourse={handleSelectCourse}
              onOpenRevisionFilter={handleOpenRevisionFilter}
              onOpenJarvis={() => setJarvisOpen(true)}
              onNavigate={(view) => {
                setActiveView(view);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {activeView === 'curriculum' && (
            <CurriculumView
              state={state}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              courseFilter={courseFilter}
              onCourseFilterChange={setCourseFilter}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              onOpenModule={handleOpenModule}
              onToggleComplete={handleToggleComplete}
              onToggleRevision={handleToggleRevision}
            />
          )}

          {activeView === 'module' && (
            <ModuleDetailView
              module={activeModule}
              state={state}
              selectedQuestionId={selectedQuestionId}
              onSelectQuestionId={setSelectedQuestionId}
              tutorLanguage={tutorLanguage}
              onChangeReadingLanguage={handleChangeReadingLanguage}
              onBackToCurriculum={() => setActiveView('curriculum')}
              onNavigateModule={handleOpenModule}
              onToggleComplete={handleToggleComplete}
              onToggleRevision={handleToggleRevision}
              onUpdateNote={handleUpdateNote}
              onUpdatePracticeAnswer={handleUpdatePracticeAnswer}
              onToggleChecklistItem={handleToggleChecklistItem}
              onToggleVideoBookmark={handleToggleVideoBookmark}
              onAddManualVideo={handleAddManualVideo}
              onRemoveManualVideo={handleRemoveManualVideo}
              onAskJarvis={handleAskJarvis}
              onOpenDatasets={() => {
                setActiveView('datasets');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {activeView === 'datasets' && <DatasetsView />}

          {activeView === 'storage' && (
            <BackupStorageView
              state={state}
              progress={progress}
              apiStatus={apiStatus}
              onReplaceStateFromBackup={handleReplaceStateFromBackup}
              onAttachSourceOverrides={handleAttachSourceOverrides}
              onClearSourceOverrides={handleClearSourceOverrides}
              onResetAllProgress={handleResetAllProgress}
            />
          )}
        </div>
      </main>

      {/* Undo Toast Banner (shifted left of JARVIS launcher on desktop so they never collide) */}
      {bannerMessage && undoStack.length > 0 && (
        <div className="sm:mr-44">
          <UndoBanner
            message={bannerMessage}
            onUndo={handleUndo}
            onDismiss={() => setBannerMessage(null)}
          />
        </div>
      )}

      {/* Floating JARVIS – AI Learning Tutor (Available on Every Page) */}
      <JarvisWidget
        open={jarvisOpen}
        onOpenChange={setJarvisOpen}
        activeModule={activeView === 'module' ? activeModule : null}
        selectedQuestionId={activeView === 'module' ? selectedQuestionId : null}
        tutorLanguage={tutorLanguage}
        onChangeTutorLanguage={handleChangeTutorLanguage}
        apiStatus={apiStatus}
        pendingPrompt={jarvisPendingPrompt}
        onClearPendingPrompt={() => setJarvisPendingPrompt(null)}
      />
    </div>
  );
}
