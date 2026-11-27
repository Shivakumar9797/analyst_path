import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Server,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { parseSourceCurriculumText } from '../data/curriculum';
import { triggerTextDownload } from '../data/datasets';
import type { LearningState, ServerApiStatus, SourceOverride } from '../data/types';
import {
  createBackupPayload,
  localDateKey,
  validateBackupJson,
  type BackupValidationResult,
  type OverallProgressSummary,
} from '../lib/storage';

interface BackupStorageViewProps {
  state: LearningState;
  progress: OverallProgressSummary;
  apiStatus: ServerApiStatus | null;
  onReplaceStateFromBackup: (nextState: LearningState) => void;
  onAttachSourceOverrides: (overrides: SourceOverride[], fileName: string) => void;
  onClearSourceOverrides: () => void;
  onResetAllProgress: () => void;
}

export function BackupStorageView({
  state,
  progress,
  apiStatus,
  onReplaceStateFromBackup,
  onAttachSourceOverrides,
  onClearSourceOverrides,
  onResetAllProgress,
}: BackupStorageViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sourceTxtInputRef = useRef<HTMLInputElement | null>(null);

  const [pasteJson, setPasteJson] = useState('');
  const [validationResult, setValidationResult] = useState<BackupValidationResult | null>(null);
  const [confirmReplaceChecked, setConfirmReplaceChecked] = useState(false);
  const [importSuccessMsg, setImportSuccessMsg] = useState<string | null>(null);
  const [exportSuccessMsg, setExportSuccessMsg] = useState<string | null>(null);

  const [sourceImportReport, setSourceImportReport] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const handleExportJson = () => {
    const payload = createBackupPayload(state);
    const filename = `analyst-path-backup-${localDateKey()}.json`;
    triggerTextDownload(filename, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8;');
    setExportSuccessMsg(
      `Exported ${filename} (${payload.summary.completedCount} completed, ${payload.summary.notesCount} notes, ${payload.summary.videoBookmarksCount ?? 0} video bookmarks).`
    );
    setTimeout(() => setExportSuccessMsg(null), 4000);
  };

  const runValidation = (rawText: string) => {
    setImportSuccessMsg(null);
    setConfirmReplaceChecked(false);
    const result = validateBackupJson(rawText);
    setValidationResult(result);
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setPasteJson(text);
      runValidation(text);
    } catch {
      setValidationResult({ ok: false, errors: ['Unable to read the selected file.'] });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmImport = () => {
    if (!validationResult || !validationResult.ok || !confirmReplaceChecked) return;
    onReplaceStateFromBackup(validationResult.state);
    setImportSuccessMsg(
      `Restored backup (${validationResult.summary.completedCount} completed modules, ${validationResult.summary.notesCount} notes). You can click Undo if needed.`
    );
    setValidationResult(null);
    setPasteJson('');
    setConfirmReplaceChecked(false);
  };

  const handleSourceTxtSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const allMatched: SourceOverride[] = [];
    const fileNames: string[] = [];
    const unmatched: number[] = [];

    for (const file of Array.from(files)) {
      const text = await file.text();
      fileNames.push(file.name);
      const { matched, unmatchedDays } = parseSourceCurriculumText(text, file.name);
      allMatched.push(...matched);
      unmatched.push(...unmatchedDays);
    }

    if (allMatched.length === 0) {
      setSourceImportReport(
        `No "Day N:" headers (1–180) were detected in ${fileNames.join(', ')}. Format sections starting with lines like "Day 1: Topic Title" to attach source lessons.`
      );
    } else {
      onAttachSourceOverrides(allMatched, fileNames.join(', '));
      const extra =
        unmatched.length > 0
          ? ` Ignored out-of-range days: ${Array.from(new Set(unmatched)).join(', ')}.`
          : '';
      setSourceImportReport(
        `Attached ${allMatched.length} source day sections from ${fileNames.join(', ')}. Built-in supplements remain preserved below your source text.${extra}`
      );
    }
    if (sourceTxtInputRef.current) sourceTxtInputRef.current.value = '';
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Backup, Storage & API Configuration
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Server-side API readiness, validated JSON backup export/import (v1 & v2 compatible), local source attachment, and setup guide.
        </p>
      </div>

      {/* 1. Server-Side API Integration Status & Beginner Setup Guide */}
      <section
        aria-labelledby="api-config-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <Server className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-3 flex-1">
            <h2
              id="api-config-heading"
              className="text-base font-semibold text-slate-900 dark:text-slate-50"
            >
              API Integrations (Server-Side Secrets · Free-Tier Models)
            </h2>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 text-xs">
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <dt className="font-semibold text-slate-800 dark:text-slate-200">
                  Gemini API (JARVIS Chat, Live Voice & Read Aloud)
                </dt>
                <dd className="text-slate-600 dark:text-slate-400">
                  Status:{' '}
                  <strong
                    className={
                      apiStatus?.geminiConfigured
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }
                  >
                    {apiStatus
                      ? apiStatus.geminiConfigured
                        ? 'Connected automatically via server secret'
                        : 'Not detected — check Settings > Secrets'
                      : 'Checking server...'}
                  </strong>
                </dd>
                <dd className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  Models: {apiStatus?.models.chat ?? 'gemini-4-hydrogen'} · {apiStatus?.models.live ?? 'gemini-3.8-live'} · {apiStatus?.models.tts ?? 'gemini-3.8-flash-lite-tts'}
                </dd>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <dt className="font-semibold text-slate-800 dark:text-slate-200">
                  YouTube Data API v3 (Optional Auto Video Search)
                </dt>
                <dd className="text-slate-600 dark:text-slate-400">
                  Status:{' '}
                  <strong
                    className={
                      apiStatus?.youtubeConfigured
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }
                  >
                    {apiStatus
                      ? apiStatus.youtubeConfigured
                        ? 'Connected (cached Telugu search active)'
                        : 'Optional — using direct YouTube search links + manual URL embedding'
                      : 'Checking server...'}
                  </strong>
                </dd>
                <dd className="text-[11px] text-slate-500 dark:text-slate-400">
                  Secret name: <code>YOUTUBE_API_KEY</code> (server environment variable only)
                </dd>
              </div>
            </dl>

            <div className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 space-y-1.5 pt-1">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                Simple Setup Steps (No Coding Required):
              </p>
              <ol className="list-decimal pl-5 space-y-1">
                <li>
                  <strong>Gemini AI (JARVIS):</strong> Provided automatically by Google AI Studio. You can view it in <strong>Settings &gt; Secrets</strong> (<code>GEMINI_API_KEY</code>). No paid billing is enabled automatically.
                </li>
                <li>
                  <strong>Optional YouTube Auto-Search:</strong> If you want embedded Telugu video cards fetched automatically, create a free Google Cloud API key with <em>YouTube Data API v3</em> enabled and add it in <strong>Settings &gt; Secrets</strong> as <code>YOUTUBE_API_KEY</code>. Without it, every lesson still provides direct Telugu/English YouTube search links and lets you paste any YouTube URL to embed it cleanly.
                </li>
                <li>
                  <strong>Offline Access:</strong> All 180 curriculum modules, syntax examples, 6 practice questions per day, personal notes, and CSV datasets continue working even if external APIs are offline.
                </li>
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Storage Mode & Self-Reported Disclosure */}
      <section
        aria-labelledby="storage-status-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-2">
            <h2
              id="storage-status-heading"
              className="text-base font-semibold text-slate-900 dark:text-slate-50"
            >
              Learning Data Storage: Local Browser Storage (Upgraded Safely from v1 to v2)
            </h2>
            <ul className="list-disc pl-5 text-sm text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
              <li>
                <strong>Automatic data preservation:</strong> Your existing v1 completed modules, timestamps, revision flags, personal notes, plus new v2 practice answers, video bookmarks, manual YouTube URLs, and language preferences are all saved automatically in <code>localStorage</code>.
              </li>
              <li>
                <strong>Self-reported completion:</strong> Watching a YouTube video or getting an AI explanation never automatically ticks a module as completed—only your explicit completion button does.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* 3. JSON Backup Export & Validated Import */}
      <section
        aria-labelledby="backup-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="backup-heading"
              className="text-lg font-semibold text-slate-900 dark:text-slate-50"
            >
              JSON Backup Export
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {progress.completedCount} completed · {progress.revisionCount} revision · {progress.notesCount} notes · {progress.practiceAnswersCount} practice drafts · {progress.videoBookmarksCount} video bookmarks
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg text-sm font-semibold bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Export JSON Backup</span>
          </button>
        </div>

        {exportSuccessMsg && (
          <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            {exportSuccessMsg}
          </p>
        )}

        <div className="space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Import & Restore JSON Backup (Supports v1 & v2 Files)
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Uploaded backups are validated against the 180-module schema and require explicit confirmation before replacing your current local data.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleBackupFileSelected}
              className="hidden"
              id="backup-file-upload"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700/70 whitespace-nowrap"
            >
              <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Choose Backup .json File</span>
            </button>

            <button
              type="button"
              disabled={!pasteJson.trim()}
              onClick={() => runValidation(pasteJson)}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-xs font-medium border border-teal-600 text-teal-700 dark:text-teal-300 dark:border-teal-500 hover:bg-teal-50 dark:hover:bg-teal-950/50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              Validate Pasted JSON
            </button>
          </div>

          <div>
            <label htmlFor="paste-backup-json" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Or paste backup JSON directly:
            </label>
            <textarea
              id="paste-backup-json"
              rows={4}
              value={pasteJson}
              onChange={(e) => setPasteJson(e.target.value)}
              placeholder='{"app": "Analyst Path", "schemaVersion": 2, ...}'
              className="w-full rounded-lg p-3 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200"
            />
          </div>

          {importSuccessMsg && (
            <div
              role="status"
              className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{importSuccessMsg}</span>
            </div>
          )}

          {validationResult && !validationResult.ok && (
            <div
              role="alert"
              className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-4 space-y-1.5"
            >
              <p className="text-xs font-semibold text-rose-800 dark:text-rose-200 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                Backup validation failed — current data was NOT modified:
              </p>
              <ul className="list-disc pl-5 text-xs text-rose-700 dark:text-rose-300 space-y-1">
                {validationResult.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {validationResult && validationResult.ok && (
            <div className="rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 p-4 space-y-3">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Valid Analyst Path backup detected (exported {validationResult.exportedAt})
                  </p>
                  <p className="text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                    Incoming: {validationResult.summary.completedCount} completed · {validationResult.summary.revisionCount} revision · {validationResult.summary.notesCount} notes · {validationResult.summary.videoBookmarksCount} bookmarks
                  </p>
                  <p className="text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                    Current:  {progress.completedCount} completed · {progress.revisionCount} revision · {progress.notesCount} notes · {progress.videoBookmarksCount} bookmarks
                  </p>
                  {validationResult.ignoredUnknownIds > 0 && (
                    <p className="text-amber-800 dark:text-amber-300">
                      Note: {validationResult.ignoredUnknownIds} unrecognized module ID(s) in the file were safely filtered out.
                    </p>
                  )}
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmReplaceChecked}
                  onChange={(e) => setConfirmReplaceChecked(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-teal-700"
                />
                <span>
                  I understand this will replace my current local progress and notes with the imported backup (reversible via Undo).
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={!confirmReplaceChecked}
                  onClick={handleConfirmImport}
                  className="px-4 py-2 min-h-[40px] rounded-lg text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Confirm & Replace Local Data
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setValidationResult(null);
                    setConfirmReplaceChecked(false);
                  }}
                  className="px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. Optional Local Curriculum Source Text File Importer */}
      <section
        aria-labelledby="source-txt-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        <div>
          <h2
            id="source-txt-heading"
            className="text-lg font-semibold text-slate-900 dark:text-slate-50"
          >
            Attach Your Own Curriculum Text Files (.txt / .md)
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Load your own <code>.txt</code> curriculum files containing headings like <code>Day 1: ...</code> through <code>Day 180: ...</code> to display source text inside each module without overwriting labeled supplements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={sourceTxtInputRef}
            type="file"
            accept=".txt,.md,text/plain,text/markdown"
            multiple
            onChange={handleSourceTxtSelected}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => sourceTxtInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700/70 whitespace-nowrap"
          >
            <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Load Source Curriculum .txt File(s)</span>
          </button>

          {progress.sourceAttachedCount > 0 && (
            <button
              type="button"
              onClick={() => {
                onClearSourceOverrides();
                setSourceImportReport('Removed attached source text overrides. Built-in labeled supplements remain intact.');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-lg text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              Remove Attached Source ({progress.sourceAttachedCount} days)
            </button>
          )}
        </div>

        {sourceImportReport && (
          <p role="status" className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
            {sourceImportReport}
          </p>
        )}
      </section>

      {/* 5. Danger Zone: Clear Local Progress */}
      <section
        aria-labelledby="reset-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2
              id="reset-heading"
              className="text-base font-semibold text-slate-900 dark:text-slate-50"
            >
              Reset Local Progress
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Export a JSON backup first. Resetting clears checkboxes, revision flags, notes, practice drafts, and video bookmarks on this browser (reversible via Undo).
            </p>
          </div>

          {!confirmResetOpen ? (
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset All Local Data</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetAllProgress();
                  setConfirmResetOpen(false);
                }}
                className="px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold bg-rose-700 text-white hover:bg-rose-800 whitespace-nowrap"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
