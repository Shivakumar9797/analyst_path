import { useEffect, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  Loader2,
  Play,
  Plus,
  Search,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { COURSE_META_BY_ID } from '../data/curriculum';
import type {
  DayModule,
  LearningState,
  VideoBookmark,
  YouTubeSearchResponse,
} from '../data/types';
import { fetchModuleVideos } from '../lib/jarvisClient';

interface YouTubeTutorialsSectionProps {
  module: DayModule;
  state: LearningState;
  onToggleBookmark: (bookmark: Omit<VideoBookmark, 'savedAt'>) => void;
  onAddManualVideo: (
    moduleId: string,
    urlOrId: string,
    title: string,
    languageLabel: 'Telugu' | 'English Fallback' | 'Manual'
  ) => { ok: true } | { ok: false; error: string };
  onRemoveManualVideo: (moduleId: string, videoId: string) => void;
}

export function YouTubeTutorialsSection({
  module,
  state,
  onToggleBookmark,
  onAddManualVideo,
  onRemoveManualVideo,
}: YouTubeTutorialsSectionProps) {
  const courseMeta = COURSE_META_BY_ID[module.courseId];
  const [searchResult, setSearchResult] = useState<YouTubeSearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeEmbedId, setActiveEmbedId] = useState<string | null>(null);

  // Manual URL addition form
  const [showAddForm, setShowAddForm] = useState(false);
  const [manualUrl, setManualUrl] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualLang, setManualLang] = useState<'Telugu' | 'English Fallback' | 'Manual'>('Telugu');
  const [manualError, setManualError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setActiveEmbedId(null);

    fetchModuleVideos(module.id, courseMeta.shortName, module.title)
      .then((res) => {
        if (!cancelled) {
          setSearchResult(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg('Could not reach the video lookup route right now. Use the YouTube search links below.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [module.id, courseMeta.shortName, module.title]);

  const fallbackTeluguQuery = `${courseMeta.shortName} ${module.title} tutorial in Telugu`;
  const fallbackEnglishQuery = `${courseMeta.shortName} ${module.title} beginner tutorial`;
  const searchUrlTelugu =
    searchResult?.searchUrlTelugu ??
    `https://www.youtube.com/results?search_query=${encodeURIComponent(fallbackTeluguQuery)}`;
  const searchUrlEnglish =
    searchResult?.searchUrlEnglish ??
    `https://www.youtube.com/results?search_query=${encodeURIComponent(fallbackEnglishQuery)}`;

  const manualVideos = state.manualVideos[module.id] ?? [];
  const isBookmarked = (videoId: string) =>
    state.videoBookmarks.some((b) => b.moduleId === module.id && b.videoId === videoId);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setManualError(null);
    const res = onAddManualVideo(module.id, manualUrl, manualTitle, manualLang);
    if (!res.ok) {
      setManualError(res.error);
      return;
    }
    setManualUrl('');
    setManualTitle('');
    setShowAddForm(false);
  };

  return (
    <section
      aria-labelledby="video-tutorials-heading"
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2
            id="video-tutorials-heading"
            className="text-lg font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2"
          >
            <Video className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
            <span>5. Watch Video Explanation (Telugu YouTube Tutorials)</span>
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Watch embedded Telugu tutorials right inside this module, bookmark favorites, or pin your own YouTube link. Watching videos never auto-completes the lesson.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowAddForm((v) => !v);
            setManualError(null);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          {showAddForm ? (
            <>
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Close Form</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add YouTube URL</span>
            </>
          )}
        </button>
      </div>

      {/* Manual YouTube URL Form */}
      {showAddForm && (
        <form
          onSubmit={handleManualSubmit}
          className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
        >
          <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Pin a real YouTube tutorial URL to Day {module.day} (only official youtube.com / youtu.be links are accepted):
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="manual-yt-url" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                YouTube URL or 11-char Video ID
              </label>
              <input
                id="manual-yt-url"
                type="text"
                required
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full px-3 py-2 min-h-[40px] rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="manual-yt-title" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Custom Label (optional)
              </label>
              <input
                id="manual-yt-title"
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder={`${module.title} — Telugu Explanation`}
                className="w-full px-3 py-2 min-h-[40px] rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">Language:</span>
              {(['Telugu', 'English Fallback', 'Manual'] as const).map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setManualLang(lbl)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                    manualLang === lbl
                      ? 'bg-teal-700 text-white dark:bg-teal-600'
                      : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <button
              type="submit"
              className="px-4 py-2 min-h-[38px] rounded-lg text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              Save & Embed Video
            </button>
          </div>

          {manualError && (
            <p role="alert" className="text-xs text-rose-700 dark:text-rose-400">
              {manualError}
            </p>
          )}
        </form>
      )}

      {/* Active Embedded Official YouTube Player */}
      {activeEmbedId && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>Embedded YouTube Player</span>
            <div className="flex items-center gap-3">
              <a
                href={`https://www.youtube.com/watch?v=${activeEmbedId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 hover:underline"
              >
                <span>Open in YouTube</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => setActiveEmbedId(null)}
                className="text-slate-600 dark:text-slate-300 hover:underline"
              >
                Close player
              </button>
            </div>
          </div>
          <div className="aspect-video w-full rounded-lg overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-800">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${activeEmbedId}?rel=0`}
              title="YouTube video tutorial player"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full"
            />
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="flex items-center gap-2 py-4 text-xs text-slate-500 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>Checking verified Telugu YouTube tutorials for Day {module.day}...</span>
        </div>
      )}

      {/* Verified YouTube Data API Results */}
      {!loading && searchResult && searchResult.videos.length > 0 && (
        <div className="space-y-3">
          {searchResult.usedEnglishFallback && (
            <p className="text-xs text-amber-800 dark:text-amber-300">
              English Tutorial Fallback: No embeddable Telugu tutorial matched this exact topic, so verified English tutorials are shown below.
            </p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {searchResult.videos.map((video) => {
              const saved = isBookmarked(video.videoId);
              return (
                <div
                  key={video.videoId}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="relative aspect-video bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <img
                        src={video.thumbnailUrl}
                        alt={video.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-950/85 text-white text-[11px] font-mono tabular-nums">
                        {video.duration}
                      </span>
                    </div>
                    <div className="p-3.5 space-y-1">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <span className="font-medium text-teal-700 dark:text-teal-400">
                          {video.languageLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{video.channelTitle}</span>
                      </div>
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
                        {video.title}
                      </h3>
                    </div>
                  </div>

                  <div className="px-3.5 pb-3.5 pt-1 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {video.embeddable && (
                        <button
                          type="button"
                          onClick={() => setActiveEmbedId(video.videoId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-md text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
                        >
                          <Play className="w-3 h-3" aria-hidden="true" />
                          <span>Watch Here</span>
                        </button>
                      )}
                      <a
                        href={video.watchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <span>YouTube</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onToggleBookmark({
                          videoId: video.videoId,
                          moduleId: module.id,
                          title: video.title,
                          channelTitle: video.channelTitle,
                          duration: video.duration,
                          languageLabel: video.languageLabel,
                        })
                      }
                      aria-pressed={saved}
                      aria-label={saved ? 'Remove video bookmark' : 'Bookmark video'}
                      className={`inline-flex items-center justify-center w-8 h-8 rounded-md border ${
                        saved
                          ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                          : 'border-transparent text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Learner-Added Manual YouTube Videos */}
      {manualVideos.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Your Pinned Tutorials for Day {module.day}
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {manualVideos.map((mv) => {
              const saved = isBookmarked(mv.videoId);
              return (
                <div
                  key={mv.videoId}
                  className="p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {mv.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {mv.languageLabel} · ID: {mv.videoId}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveEmbedId(mv.videoId)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-md text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600"
                    >
                      <Play className="w-3 h-3" aria-hidden="true" />
                      <span>Watch Here</span>
                    </button>
                    <a
                      href={`https://www.youtube.com/watch?v=${mv.videoId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <span>Open in YouTube</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        onToggleBookmark({
                          videoId: mv.videoId,
                          moduleId: module.id,
                          title: mv.title,
                          channelTitle: 'Pinned by Learner',
                          duration: '',
                          languageLabel: mv.languageLabel,
                        })
                      }
                      aria-pressed={saved}
                      aria-label="Bookmark pinned video"
                      className={`inline-flex items-center justify-center w-9 h-9 rounded-md ${
                        saved
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeEmbedId === mv.videoId) setActiveEmbedId(null);
                        onRemoveManualVideo(module.id, mv.videoId);
                      }}
                      aria-label="Remove pinned video"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Honest Notice & Functional Topic-Specific YouTube Search Fallback Links */}
      {!loading && (errorMsg || searchResult?.notice) && (
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {errorMsg ?? searchResult?.notice}
        </p>
      )}

      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3">
        <a
          href={searchUrlTelugu}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 transition-colors whitespace-nowrap"
        >
          <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Search Telugu Tutorials on YouTube</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </a>

        <a
          href={searchUrlEnglish}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <span>English Fallback Search</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
