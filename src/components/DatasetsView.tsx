import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Download, FileText, Table } from 'lucide-react';
import { COURSE_META_BY_ID } from '../data/curriculum';
import { PRACTICE_DATASETS, triggerTextDownload } from '../data/datasets';
import type { CourseId, PracticeDataset } from '../data/types';

function parsePreviewRows(csv: string, limit: number = 5): { headers: string[]; rows: string[][] } {
  const lines = csv.trim().split('\n');
  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current);
    return out;
  };

  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = parseLine(lines[0]);
  const rows = lines.slice(1, 1 + limit).map(parseLine);
  return { headers, rows };
}

export function DatasetsView() {
  const [courseFilter, setCourseFilter] = useState<CourseId | 'all'>('all');
  const [openPreviewId, setOpenPreviewId] = useState<string | null>(PRACTICE_DATASETS[0].id);
  const [openReadmeId, setOpenReadmeId] = useState<string | null>(null);
  const [downloadedNotice, setDownloadedNotice] = useState<string | null>(null);

  const visibleDatasets = useMemo(() => {
    if (courseFilter === 'all') return PRACTICE_DATASETS;
    return PRACTICE_DATASETS.filter((d) => d.courseIds.includes(courseFilter));
  }, [courseFilter]);

  const handleDownloadCsv = (ds: PracticeDataset) => {
    const csv = ds.generateCsv();
    triggerTextDownload(ds.csvFilename, csv, 'text/csv;charset=utf-8;');
    setDownloadedNotice(`Downloaded ${ds.csvFilename}`);
    setTimeout(() => setDownloadedNotice(null), 2500);
  };

  const handleDownloadReadme = (ds: PracticeDataset) => {
    triggerTextDownload(ds.readmeFilename, ds.readmeContent, 'text/markdown;charset=utf-8;');
    setDownloadedNotice(`Downloaded ${ds.readmeFilename}`);
    setTimeout(() => setDownloadedNotice(null), 2500);
  };

  const filterOptions: { id: CourseId | 'all'; label: string }[] = [
    { id: 'all', label: 'All Datasets' },
    { id: 'excel', label: 'Excel' },
    { id: 'sql', label: 'SQL' },
    { id: 'powerbi', label: 'Power BI' },
    { id: 'statistics', label: 'Statistics' },
    { id: 'python', label: 'Python' },
    { id: 'projects', label: 'Projects' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Practice Datasets & READMEs
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Original synthetic CSV files generated locally in your browser—zero external dependencies, free for personal portfolios.
          </p>
        </div>

        {downloadedNotice && (
          <p
            role="status"
            aria-live="polite"
            className="text-xs font-medium text-teal-700 dark:text-teal-400"
          >
            {downloadedNotice}
          </p>
        )}
      </div>

      {/* Course Filter Buttons */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter datasets by course">
        {filterOptions.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setCourseFilter(opt.id)}
            aria-pressed={courseFilter === opt.id}
            className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              courseFilter === opt.id
                ? 'bg-teal-700 text-white dark:bg-teal-600'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Dataset Cards */}
      <div className="space-y-5">
        {visibleDatasets.map((ds) => {
          const isPreviewOpen = openPreviewId === ds.id;
          const isReadmeOpen = openReadmeId === ds.id;
          const previewData = isPreviewOpen ? parsePreviewRows(ds.generateCsv(), 5) : null;

          return (
            <section
              key={ds.id}
              aria-labelledby={`ds-${ds.id}`}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums">{ds.rowCount} rows</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{ds.columns.length} columns</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {ds.courseIds.map((cid) => COURSE_META_BY_ID[cid].shortName).join(', ')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Original Synthetic CSV</span>
                  </div>
                  <h2
                    id={`ds-${ds.id}`}
                    className="text-lg font-semibold text-slate-900 dark:text-slate-50"
                  >
                    {ds.title}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{ds.summary}</p>
                  <p className="font-telugu text-xs text-slate-500 dark:text-slate-400">
                    {ds.teluguSummary}
                  </p>
                </div>

                {/* Real Download Buttons */}
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownloadCsv(ds)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Download CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadReadme(ds)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-xs font-medium bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/70 transition-colors whitespace-nowrap"
                  >
                    <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Download README</span>
                  </button>
                </div>
              </div>

              {/* Action Bar for Preview & README */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4 text-xs">
                <button
                  type="button"
                  onClick={() => setOpenPreviewId(isPreviewOpen ? null : ds.id)}
                  aria-expanded={isPreviewOpen}
                  className="inline-flex items-center gap-1.5 font-medium text-teal-700 dark:text-teal-400 hover:underline min-h-[36px]"
                >
                  <Table className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isPreviewOpen ? 'Hide schema & 5-row preview' : 'Preview schema & sample rows'}</span>
                  {isPreviewOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setOpenReadmeId(isReadmeOpen ? null : ds.id)}
                  aria-expanded={isReadmeOpen}
                  className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300 hover:underline min-h-[36px]"
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isReadmeOpen ? 'Hide README' : 'Read README'}</span>
                  {isReadmeOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>

                <span className="font-mono text-slate-400 dark:text-slate-500 ml-auto">
                  {ds.csvFilename}
                </span>
              </div>

              {/* Sample Data Table & Column Dictionary */}
              {isPreviewOpen && previewData && (
                <div className="space-y-4 pt-2">
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                          {previewData.headers.map((h) => (
                            <th
                              key={h}
                              className="px-3 py-2 font-mono font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap"
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                        {previewData.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className="px-3 py-2 text-slate-700 dark:text-slate-300 whitespace-nowrap"
                              >
                                {cell === '' ? (
                                  <span className="text-slate-400 italic">blank</span>
                                ) : (
                                  cell
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs pt-1">
                    {ds.columns.map((col) => (
                      <div key={col.name} className="flex items-baseline gap-2">
                        <code className="font-semibold text-slate-800 dark:text-slate-200 shrink-0">
                          {col.name}
                        </code>
                        <span className="text-slate-500 dark:text-slate-400">
                          ({col.type}) — {col.description}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* README Inline Viewer */}
              {isReadmeOpen && (
                <pre className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300 font-mono overflow-x-auto">
                  {ds.readmeContent}
                </pre>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
