import React from 'react';
import { CheckCircle2, Download, Layers, Loader2 } from 'lucide-react';
import {
  MergeProgress,
  MergeResult,
  ParsedDeck,
  formatBytes,
} from '../lib/pptxMerger';

interface MergeInspectorProps {
  decks: ParsedDeck[];
  outputFilename: string;
  onOutputFilenameChange: (name: string) => void;
  dimensionSourceDeckId: string;
  onDimensionSourceChange: (deckId: string) => void;
  isMerging: boolean;
  progress: MergeProgress | null;
  mergeResult: MergeResult | null;
  onMerge: () => void;
  onDownloadResult: () => void;
}

export const MergeInspector: React.FC<MergeInspectorProps> = ({
  decks,
  outputFilename,
  onOutputFilenameChange,
  dimensionSourceDeckId,
  onDimensionSourceChange,
  isMerging,
  progress,
  mergeResult,
  onMerge,
  onDownloadResult,
}) => {
  const totalSelectedSlides = decks.reduce(
    (sum, d) => sum + d.slides.filter((s) => s.selected).length,
    0
  );
  const totalInputBytes = decks.reduce((sum, d) => sum + d.size, 0);

  // Deduplicate unique dimension labels across uploaded decks
  const uniqueDimensions = decks.reduce<
    Array<{ deckId: string; label: string; deckName: string }>
  >((acc, deck) => {
    const key = `${deck.dimensions.cx}x${deck.dimensions.cy}`;
    if (!acc.some((item) => item.label === deck.dimensions.label && key !== '')) {
      acc.push({
        deckId: deck.id,
        label: deck.dimensions.label,
        deckName: deck.name,
      });
    }
    return acc;
  }, []);

  const hasMixedDimensions = uniqueDimensions.length > 1;

  // Compute live slide ranges in current order
  let runningSlide = 1;
  const orderBreakdown = decks
    .map((deck, idx) => {
      const count = deck.slides.filter((s) => s.selected).length;
      const start = runningSlide;
      const end = count > 0 ? start + count - 1 : start;
      runningSlide += count;
      return {
        id: deck.id,
        orderNum: String(idx + 1).padStart(2, '0'),
        name: deck.name,
        count,
        range: count === 0 ? 'Skipped' : count === 1 ? `Slide ${start}` : `Slides ${start}–${end}`,
      };
    });

  const progressPct =
    progress && progress.totalSlides > 0
      ? Math.min(100, Math.round((progress.currentSlide / progress.totalSlides) * 100))
      : 0;

  return (
    <aside className="w-full lg:w-[360px] shrink-0 lg:sticky lg:top-24">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Output Configuration
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Slides are combined strictly in the queue order shown on the left.
        </p>

        {/* Output Filename */}
        <div className="mt-5">
          <label
            htmlFor="output-filename"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Output File Name
          </label>
          <div className="flex items-center border border-slate-300 rounded-lg focus-within:border-[#D9480F] focus-within:ring-2 focus-within:ring-[#D9480F]/20 bg-white overflow-hidden">
            <input
              id="output-filename"
              type="text"
              value={outputFilename}
              onChange={(e) => onOutputFilenameChange(e.target.value)}
              placeholder="merged-presentation"
              className="w-full px-3 py-2 text-sm text-slate-900 focus:outline-none bg-transparent"
            />
            <span className="px-3 py-2 text-xs font-mono text-slate-500 bg-slate-50 border-l border-slate-200 shrink-0">
              .pptx
            </span>
          </div>
        </div>

        {/* Slide Dimensions */}
        {decks.length > 0 && (
          <div className="mt-4">
            <label
              htmlFor="slide-dimensions"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Canvas Aspect Ratio
            </label>
            {hasMixedDimensions ? (
              <select
                id="slide-dimensions"
                value={dimensionSourceDeckId}
                onChange={(e) => onDimensionSourceChange(e.target.value)}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#D9480F] focus:ring-2 focus:ring-[#D9480F]/20"
              >
                {decks.map((d, i) => (
                  <option key={d.id} value={d.id}>
                    Deck {String(i + 1).padStart(2, '0')}: {d.dimensions.label}
                  </option>
                ))}
              </select>
            ) : (
              <div className="px-3 py-2 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg tabular-nums">
                {decks[0].dimensions.label}
              </div>
            )}
          </div>
        )}

        {/* Sequence Breakdown */}
        <div className="mt-5 pt-5 border-t border-slate-200/80">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-medium text-slate-700">
              Merged Slide Sequence
            </span>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {totalSelectedSlides} total
            </span>
          </div>

          {decks.length === 0 ? (
            <p className="text-xs text-slate-400 py-3">
              Upload presentations to preview the combined slide sequence.
            </p>
          ) : (
            <ul className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {orderBreakdown.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-slate-400 tabular-nums shrink-0">
                      {item.orderNum}
                    </span>
                    <span className="text-slate-700 truncate">{item.name}</span>
                  </div>
                  <span className="font-mono text-slate-500 tabular-nums shrink-0">
                    {item.range}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Summary Metrics */}
        <div className="mt-5 pt-4 border-t border-slate-200/80 grid grid-cols-3 gap-3 text-left">
          <div>
            <div className="text-[11px] text-slate-500">Decks</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {decks.length}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Slides</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {totalSelectedSlides}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Input Size</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {decks.length > 0 ? formatBytes(totalInputBytes) : '0 KB'}
            </div>
          </div>
        </div>

        {/* Progress State */}
        {isMerging && progress && (
          <div className="mt-5 pt-4 border-t border-slate-200/80">
            <div className="flex items-center justify-between text-xs text-slate-700 mb-2">
              <span className="truncate pr-2">{progress.message}</span>
              <span className="font-mono tabular-nums shrink-0">{progressPct}%</span>
            </div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#D9480F] transition-all duration-150"
                style={{ width: `${Math.max(8, progressPct)}%` }}
              />
            </div>
          </div>
        )}

        {/* Primary Merge Action */}
        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            disabled={isMerging || decks.length === 0 || totalSelectedSlides === 0}
            onClick={onMerge}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-sm font-semibold text-white bg-[#D9480F] hover:bg-[#B83B0B] disabled:bg-slate-200 disabled:text-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#D9480F]"
          >
            {isMerging ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                <span>Merging Presentations…</span>
              </>
            ) : (
              <>
                <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {decks.length === 1 ? 'Export Selected Slides' : 'Merge Presentations'}
                </span>
              </>
            )}
          </button>

          {/* Download Ready State */}
          {mergeResult && !isMerging && (
            <div className="pt-3 border-t border-slate-200/80">
              <div className="flex items-start gap-2 text-xs text-[#15803D]">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-slate-900">
                    Merged file ready ({mergeResult.totalSlides} slides ·{' '}
                    <span className="font-mono tabular-nums">
                      {formatBytes(mergeResult.size)}
                    </span>
                    )
                  </p>
                  <p className="text-slate-500 mt-0.5 truncate max-w-[260px]">
                    {mergeResult.filename}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onDownloadResult}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] text-sm font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9480F]"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Download {mergeResult.filename}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
