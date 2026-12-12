import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Check,
  Trash2,
} from 'lucide-react';
import { ParsedDeck, formatBytes } from '../lib/pptxMerger';

interface DeckQueueRowProps {
  deck: ParsedDeck;
  position: number;
  totalDecks: number;
  startSlideNumber: number;
  isDragging: boolean;
  isDragOver: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
  onToggleSlide: (slideIndex: number) => void;
  onToggleAllSlides: (selected: boolean) => void;
  onDragStart: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
  onDrop: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
}

function isDarkHex(hex: string | null): boolean {
  if (!hex) return false;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.5;
}

export const DeckQueueRow: React.FC<DeckQueueRowProps> = ({
  deck,
  position,
  totalDecks,
  startSlideNumber,
  isDragging,
  isDragOver,
  onMoveUp,
  onMoveDown,
  onRemove,
  onToggleSlide,
  onToggleAllSlides,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}) => {
  const [expanded, setExpanded] = useState(false);

  const selectedCount = deck.slides.filter((s) => s.selected).length;
  const endSlideNumber = selectedCount > 0 ? startSlideNumber + selectedCount - 1 : startSlideNumber;
  const orderLabel = String(position + 1).padStart(2, '0');

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={`bg-white border rounded-xl transition-all duration-150 ${
        isDragging
          ? 'opacity-50 border-slate-300'
          : isDragOver
          ? 'border-[#D9480F] ring-2 ring-[#D9480F]/20'
          : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      {/* Main Deck Row */}
      <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
          {/* Drag handle & sequence number */}
          <div className="flex items-center gap-2 shrink-0 pt-0.5 sm:pt-0">
            <span
              className="text-slate-400 cursor-grab active:cursor-grabbing p-1 rounded hover:text-slate-600"
              title="Drag to reorder"
              aria-hidden="true"
            >
              <GripVertical className="w-4 h-4" />
            </span>
            <span className="font-mono text-sm font-medium text-slate-500 tabular-nums w-6">
              {orderLabel}
            </span>
          </div>

          {/* Deck Title & Unboxed Metadata */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <h3 className="text-[15px] font-semibold text-slate-900 truncate">
                {deck.name}
              </h3>
              {deck.themeColors.length > 0 && (
                <div
                  className="hidden sm:flex items-center gap-1 shrink-0"
                  title="Extracted deck theme palette"
                  aria-hidden="true"
                >
                  {deck.themeColors.slice(0, 4).map((hex, i) => (
                    <span
                      key={`${hex}-${i}`}
                      className="w-2.5 h-2.5 rounded-[2px] border border-black/10"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-slate-500 tabular-nums">
              <span>Uploaded #{deck.uploadedIndex}</span>
              <span aria-hidden="true">·</span>
              <span>
                {selectedCount === deck.slides.length
                  ? `${deck.slides.length} ${deck.slides.length === 1 ? 'slide' : 'slides'}`
                  : `${selectedCount} of ${deck.slides.length} slides selected`}
              </span>
              {selectedCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[12px] text-slate-600">
                    {selectedCount === 1
                      ? `Output #${startSlideNumber}`
                      : `Output #${startSlideNumber}–${endSlideNumber}`}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{formatBytes(deck.size)}</span>
              <span aria-hidden="true">·</span>
              <span>{deck.dimensions.label}</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9480F]"
          >
            <span>{expanded ? 'Hide Slides' : 'Inspect Slides'}</span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <div className="flex items-center border-l border-slate-200 pl-1.5 ml-0.5 gap-0.5">
            <button
              type="button"
              onClick={onMoveUp}
              disabled={position === 0}
              aria-label={`Move ${deck.name} up`}
              title="Move up"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9480F]"
            >
              <ArrowUp className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onMoveDown}
              disabled={position === totalDecks - 1}
              aria-label={`Move ${deck.name} down`}
              title="Move down"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9480F]"
            >
              <ArrowDown className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onRemove}
              aria-label={`Remove ${deck.name}`}
              title="Remove deck"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Expandable Slide Inspector Drawer */}
      {expanded && (
        <div className="border-t border-slate-200/80 px-4 sm:px-5 py-4 bg-slate-50/60 rounded-b-xl">
          <div className="flex items-center justify-between gap-4 mb-3">
            <p className="text-xs font-medium text-slate-600">
              Select slides from this deck to include in the merged output
            </p>
            <div className="flex items-center gap-3 text-xs shrink-0">
              <button
                type="button"
                onClick={() => onToggleAllSlides(true)}
                className="font-medium text-slate-700 hover:text-slate-900 hover:underline underline-offset-2 cursor-pointer whitespace-nowrap"
              >
                Select All
              </button>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <button
                type="button"
                onClick={() => onToggleAllSlides(false)}
                className="font-medium text-slate-600 hover:text-slate-900 hover:underline underline-offset-2 cursor-pointer whitespace-nowrap"
              >
                Deselect All
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {deck.slides.map((slide) => {
              const dark = isDarkHex(slide.bgColor);
              const bgStyle = slide.bgColor ? { backgroundColor: slide.bgColor } : undefined;
              return (
                <button
                  key={slide.origPath}
                  type="button"
                  onClick={() => onToggleSlide(slide.slideIndex)}
                  aria-pressed={slide.selected}
                  className={`group text-left rounded-lg border transition-all p-3 flex flex-col justify-between min-h-[116px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9480F] ${
                    slide.selected
                      ? 'border-slate-300 bg-white hover:border-slate-400'
                      : 'border-slate-200/80 bg-slate-100/70 opacity-60 hover:opacity-90'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 w-full">
                    <div
                      className={`w-14 h-9 rounded border shrink-0 flex items-center justify-center overflow-hidden ${
                        dark ? 'border-slate-700 text-slate-200' : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                      style={bgStyle}
                    >
                      <span className="font-mono text-[11px] font-medium tabular-nums">
                        {String(slide.slideIndex).padStart(2, '0')}
                      </span>
                    </div>

                    <div
                      className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        slide.selected
                          ? 'bg-[#D9480F] border-[#D9480F] text-white'
                          : 'bg-white border-slate-300 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </div>
                  </div>

                  <div className="mt-2.5 min-w-0 w-full">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {slide.title}
                    </p>
                    {slide.snippet ? (
                      <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                        {slide.snippet}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Visual slide layout
                      </p>
                    )}

                    {(slide.imageCount > 0 || slide.chartCount > 0 || slide.notesSnippet) && (
                      <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums truncate">
                        {[
                          slide.imageCount > 0
                            ? `${slide.imageCount} ${slide.imageCount === 1 ? 'image' : 'images'}`
                            : null,
                          slide.chartCount > 0
                            ? `${slide.chartCount} ${slide.chartCount === 1 ? 'chart' : 'charts'}`
                            : null,
                          slide.notesSnippet ? 'Notes' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
