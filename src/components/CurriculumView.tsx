import { useMemo } from 'react';
import {
  Bookmark,
  Check,
  FileText,
  Search,
  X,
} from 'lucide-react';
import { ALL_MODULES, COURSE_META_BY_ID, COURSES_META } from '../data/curriculum';
import type { CourseId, LearningState } from '../data/types';

export type CompletionFilter = 'all' | 'incomplete' | 'completed' | 'revision' | 'notes';

interface CurriculumViewProps {
  state: LearningState;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  courseFilter: CourseId | 'all';
  onCourseFilterChange: (course: CourseId | 'all') => void;
  statusFilter: CompletionFilter;
  onStatusFilterChange: (status: CompletionFilter) => void;
  onOpenModule: (moduleId: string) => void;
  onToggleComplete: (moduleId: string) => void;
  onToggleRevision: (moduleId: string) => void;
}

export function CurriculumView({
  state,
  searchQuery,
  onSearchChange,
  courseFilter,
  onCourseFilterChange,
  statusFilter,
  onStatusFilterChange,
  onOpenModule,
  onToggleComplete,
  onToggleRevision,
}: CurriculumViewProps) {
  const completedSet = useMemo(() => new Set(state.completedIds), [state.completedIds]);
  const revisionSet = useMemo(() => new Set(state.revisionIds), [state.revisionIds]);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const numericDayMatch = q.match(/^(?:day\s*)?(\d{1,3})$/i);
    const exactDayNum = numericDayMatch ? Number.parseInt(numericDayMatch[1], 10) : null;

    return ALL_MODULES.filter((mod) => {
      if (courseFilter !== 'all' && mod.courseId !== courseFilter) {
        return false;
      }

      const isDone = completedSet.has(mod.id);
      const isRev = revisionSet.has(mod.id);
      const noteText = state.notes[mod.id] ?? '';
      const hasNote = noteText.trim().length > 0;

      if (statusFilter === 'completed' && !isDone) return false;
      if (statusFilter === 'incomplete' && isDone) return false;
      if (statusFilter === 'revision' && !isRev) return false;
      if (statusFilter === 'notes' && !hasNote) return false;

      if (!q) return true;

      if (exactDayNum !== null && mod.day === exactDayNum) {
        return true;
      }

      const haystack = [
        `day ${mod.day}`,
        mod.title,
        mod.teluguTitle,
        mod.explanationEn,
        mod.syntaxOrSteps,
        COURSE_META_BY_ID[mod.courseId].name,
        noteText,
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [courseFilter, statusFilter, searchQuery, completedSet, revisionSet, state.notes]);

  const statusButtons: { id: CompletionFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'incomplete', label: 'Incomplete' },
    { id: 'completed', label: 'Completed' },
    { id: 'revision', label: 'Needs Revision' },
    { id: 'notes', label: 'Has Notes' },
  ];

  const resetFilters = () => {
    onSearchChange('');
    onCourseFilterChange('all');
    onStatusFilterChange('all');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          180-Day Study Curriculum
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Search by topic, Telugu title, day number (e.g. “Day 46” or “XLOOKUP”), or filter by course and completion status.
        </p>
      </div>

      {/* Search & Filter Controls */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        {/* Search Input */}
        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by topic, SQL/DAX keyword, day number (1–180), or your personal notes..."
            aria-label="Search curriculum modules"
            className="w-full pl-10 pr-10 py-2.5 min-h-[44px] rounded-lg text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search query"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Course Segmented Selector */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by course">
          <button
            type="button"
            onClick={() => onCourseFilterChange('all')}
            aria-pressed={courseFilter === 'all'}
            className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              courseFilter === 'all'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            All (180)
          </button>
          {COURSES_META.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onCourseFilterChange(c.id)}
              aria-pressed={courseFilter === c.id}
              className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                courseFilter === c.id
                  ? 'bg-teal-700 text-white dark:bg-teal-600'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {c.shortName} ({c.totalModules})
            </button>
          ))}
        </div>

        {/* Status Filter + Results Counter */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter by status">
            {statusButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => onStatusFilterChange(btn.id)}
                aria-pressed={statusFilter === btn.id}
                className={`px-3 py-1.5 min-h-[36px] rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === btn.id
                    ? 'bg-teal-50 text-teal-900 dark:bg-teal-950/70 dark:text-teal-200 border border-teal-200 dark:border-teal-800'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            <span>
              Showing {filteredModules.length} of {ALL_MODULES.length}
            </span>
            {(searchQuery || courseFilter !== 'all' || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={resetFilters}
                className="font-sans font-medium text-teal-700 dark:text-teal-400 hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filtered Module List */}
      {filteredModules.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center">
          <p className="text-base font-medium text-slate-800 dark:text-slate-200">
            No daily modules match your current search or filters.
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Try clearing your search term or switching back to “All” modules.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 inline-flex items-center px-4 py-2 min-h-[40px] rounded-lg text-sm font-medium bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
          {filteredModules.map((mod) => {
            const isDone = completedSet.has(mod.id);
            const isRev = revisionSet.has(mod.id);
            const hasNote = Boolean(state.notes[mod.id]?.trim());
            const hasSource = Boolean(state.sourceOverrides[mod.id]);
            const courseMeta = COURSE_META_BY_ID[mod.courseId];

            return (
              <div
                key={mod.id}
                className="p-4 sm:px-5 sm:py-4 flex items-start sm:items-center gap-3.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
              >
                {/* Self-reported completion checkbox */}
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isDone}
                  aria-label={`Mark Day ${mod.day}: ${mod.title} as ${isDone ? 'incomplete' : 'completed'}`}
                  onClick={() => onToggleComplete(mod.id)}
                  className={`mt-0.5 sm:mt-0 w-6 h-6 min-w-[24px] rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                    isDone
                      ? 'bg-teal-700 border-teal-700 text-white dark:bg-teal-500 dark:border-teal-500 dark:text-slate-950'
                      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-teal-600'
                  }`}
                >
                  {isDone && <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />}
                </button>

                {/* Module details button */}
                <button
                  type="button"
                  onClick={() => onOpenModule(mod.id)}
                  className="flex-1 text-left min-w-0 group"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                      Day {String(mod.day).padStart(3, '0')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={courseMeta.accentTextClass}>{courseMeta.shortName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{hasSource ? 'Source Attached' : 'Supplement'}</span>
                    <span aria-hidden="true">·</span>
                    <span>2 hrs</span>
                    {isDone && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Completed
                        </span>
                      </>
                    )}
                    {isRev && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          Revision
                        </span>
                      </>
                    )}
                    {hasNote && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                          <FileText className="w-3 h-3" aria-hidden="true" />
                          Note
                        </span>
                      </>
                    )}
                  </div>

                  <h3
                    className={`mt-1 text-sm sm:text-base font-semibold transition-colors ${
                      isDone
                        ? 'text-slate-500 dark:text-slate-400 group-hover:text-teal-700 dark:group-hover:text-teal-400'
                        : 'text-slate-900 dark:text-slate-50 group-hover:text-teal-700 dark:group-hover:text-teal-400'
                    }`}
                  >
                    {mod.title}
                  </h3>
                  <p className="font-telugu text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {mod.teluguTitle}
                  </p>
                </button>

                {/* Quick Revision Toggle */}
                <button
                  type="button"
                  onClick={() => onToggleRevision(mod.id)}
                  aria-pressed={isRev}
                  aria-label={`${isRev ? 'Remove revision flag from' : 'Flag for revision'} Day ${mod.day}`}
                  title={isRev ? 'Remove revision flag' : 'Flag for revision'}
                  className={`inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-colors shrink-0 ${
                    isRev
                      ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                      : 'border-transparent text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <Bookmark className={`w-4 h-4 ${isRev ? 'fill-current' : ''}`} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
