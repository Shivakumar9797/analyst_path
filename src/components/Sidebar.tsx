import {
  BookOpen,
  Database,
  HardDrive,
  LayoutDashboard,
  Moon,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import type { ActiveView, CourseId } from '../data/types';
import type { OverallProgressSummary } from '../lib/storage';

interface SidebarProps {
  activeView: ActiveView;
  selectedCourseFilter: CourseId | 'all';
  progress: OverallProgressSummary;
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (view: ActiveView) => void;
  onSelectCourse: (courseId: CourseId) => void;
  canUndo: boolean;
  undoLabel: string | null;
  onUndo: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeView,
  selectedCourseFilter,
  progress,
  isDark,
  onToggleTheme,
  onNavigate,
  onSelectCourse,
  canUndo,
  undoLabel,
  onUndo,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navItems: { id: ActiveView; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'curriculum', label: '180-Day Curriculum', icon: BookOpen },
    { id: 'datasets', label: 'Practice Datasets', icon: Database },
    { id: 'storage', label: 'Backup & Storage', icon: HardDrive },
  ];

  const handleNavClick = (view: ActiveView) => {
    onNavigate(view);
    onCloseMobile();
  };

  const handleCourseClick = (courseId: CourseId) => {
    onSelectCourse(courseId);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      {/* Brand header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => handleNavClick('dashboard')}
          className="text-left focus-visible:rounded-md"
        >
          <span className="block font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
            Analyst Path
          </span>
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            180 Days · 2 hrs/day · EN / తెలుగు
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary navigation */}
      <nav aria-label="Primary navigation" className="px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isCurrent =
            activeView === item.id ||
            (activeView === 'module' && item.id === 'curriculum');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              aria-current={isCurrent ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 min-h-[42px] rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isCurrent
                  ? 'bg-teal-50 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Course progress quick jump */}
      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex-1 overflow-y-auto">
        <div className="flex items-center justify-between mb-2.5 px-1">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Courses
          </span>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {progress.completedCount}/{progress.totalModules}
          </span>
        </div>

        <ul className="space-y-1" aria-label="Course shortcuts">
          {progress.perCourse.map((course) => {
            const isCourseSelected =
              activeView === 'curriculum' && selectedCourseFilter === course.courseId;
            return (
              <li key={course.courseId}>
                <button
                  type="button"
                  onClick={() => handleCourseClick(course.courseId)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors ${
                    isCourseSelected
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-50'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-medium">
                    <span className="truncate">{course.shortName}</span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {course.completed}/{course.total}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${course.accentBarClass}`}
                      style={{ width: `${course.percent}%` }}
                    />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Bottom utilities: Undo & Theme */}
      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
        {canUndo && (
          <button
            type="button"
            onClick={onUndo}
            title={undoLabel ? `Undo: ${undoLabel}` : 'Undo last change'}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Undo2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Undo Last Action</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full flex items-center justify-between px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
            )}
            <span>{isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
          </span>
        </button>

        <p className="px-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          Local storage · Self-reported progress
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:fixed lg:inset-y-0 lg:left-0 z-20">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 w-72 max-w-[85vw] h-full shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
