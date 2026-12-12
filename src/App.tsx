import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  FileUp,
  Plus,
  Presentation,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { Header } from './components/Header';
import { DeckQueueRow } from './components/DeckQueueRow';
import { MergeInspector } from './components/MergeInspector';
import { EditorialSections } from './components/EditorialSections';
import {
  MergeProgress,
  MergeResult,
  ParsedDeck,
  mergeDecksInOrder,
  parsePptxFile,
} from './lib/pptxMerger';
import { generateSamplePptxDecks } from './lib/sampleDecks';

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadCounterRef = useRef(0);
  const objectUrlRef = useRef<string | null>(null);

  const [decks, setDecks] = useState<ParsedDeck[]>([]);
  const [outputFilename, setOutputFilename] = useState('merged-presentation');
  const [dimensionSourceDeckId, setDimensionSourceDeckId] = useState<string>('');
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isLoadingSamples, setIsLoadingSamples] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const [draggedDeckId, setDraggedDeckId] = useState<string | null>(null);
  const [dragOverDeckId, setDragOverDeckId] = useState<string | null>(null);

  const [isMerging, setIsMerging] = useState(false);
  const [progress, setProgress] = useState<MergeProgress | null>(null);
  const [mergeResult, setMergeResult] = useState<MergeResult | null>(null);

  // Clean up object URL on unmount
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  // Keep dimensionSourceDeckId synced when decks change
  useEffect(() => {
    if (decks.length === 0) {
      setDimensionSourceDeckId('');
    } else if (!decks.some((d) => d.id === dimensionSourceDeckId)) {
      setDimensionSourceDeckId(decks[0].id);
    }
  }, [decks, dimensionSourceDeckId]);

  const invalidateResult = useCallback(() => {
    setMergeResult(null);
    setProgress(null);
  }, []);

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      setIsParsing(true);
      setErrors([]);
      invalidateResult();

      const parsed: ParsedDeck[] = [];
      const parseErrors: string[] = [];

      for (const file of files) {
        const nextIndex = ++uploadCounterRef.current;
        try {
          const deck = await parsePptxFile(file, nextIndex);
          parsed.push(deck);
        } catch (err) {
          uploadCounterRef.current--;
          parseErrors.push(
            err instanceof Error ? err.message : `Failed to read "${file.name}".`
          );
        }
      }

      if (parsed.length > 0) {
        setDecks((prev) => [...prev, ...parsed]);
      }
      if (parseErrors.length > 0) {
        setErrors(parseErrors);
      }

      setIsParsing(false);
    },
    [invalidateResult]
  );

  const handleTriggerUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files);
      e.target.value = '';
      void handleFiles(files);
    }
  };

  const handleDropZoneDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    // Ignore internal deck row drag events
    if (draggedDeckId) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFiles(true);
  };

  const handleDropZoneDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (draggedDeckId) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFiles(false);
  };

  const handleDropZoneDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (draggedDeckId) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFiles(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFiles(e.dataTransfer.files);
    }
  };

  const handleLoadSamples = async () => {
    setIsLoadingSamples(true);
    setErrors([]);
    try {
      const sampleFiles = await generateSamplePptxDecks();
      await handleFiles(sampleFiles);
    } catch (err) {
      setErrors([
        err instanceof Error ? err.message : 'Could not generate sample decks.',
      ]);
    } finally {
      setIsLoadingSamples(false);
    }
  };

  const handleMoveDeck = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= decks.length) return;
    invalidateResult();
    setDecks((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleRemoveDeck = (deckId: string) => {
    invalidateResult();
    setDecks((prev) => prev.filter((d) => d.id !== deckId));
  };

  const handleClearAll = () => {
    invalidateResult();
    setDecks([]);
    setErrors([]);
    uploadCounterRef.current = 0;
  };

  const handleResetToUploadedOrder = () => {
    invalidateResult();
    setDecks((prev) =>
      [...prev].sort((a, b) => a.uploadedIndex - b.uploadedIndex)
    );
  };

  const isCustomReordered = decks.some(
    (d, i) => i > 0 && d.uploadedIndex < decks[i - 1].uploadedIndex
  );

  const handleToggleSlide = (deckId: string, slideIndex: number) => {
    invalidateResult();
    setDecks((prev) =>
      prev.map((deck) =>
        deck.id === deckId
          ? {
              ...deck,
              slides: deck.slides.map((s) =>
                s.slideIndex === slideIndex ? { ...s, selected: !s.selected } : s
              ),
            }
          : deck
      )
    );
  };

  const handleToggleAllSlides = (deckId: string, selected: boolean) => {
    invalidateResult();
    setDecks((prev) =>
      prev.map((deck) =>
        deck.id === deckId
          ? {
              ...deck,
              slides: deck.slides.map((s) => ({ ...s, selected })),
            }
          : deck
      )
    );
  };

  // Row Drag & Drop reordering
  const handleRowDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    deckId: string
  ) => {
    setDraggedDeckId(deckId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', deckId);
  };

  const handleRowDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    targetId: string
  ) => {
    if (!draggedDeckId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverDeckId !== targetId) {
      setDragOverDeckId(targetId);
    }
  };

  const handleRowDrop = (
    e: React.DragEvent<HTMLDivElement>,
    targetId: string
  ) => {
    if (!draggedDeckId) return;
    e.preventDefault();
    if (draggedDeckId !== targetId) {
      invalidateResult();
      setDecks((prev) => {
        const fromIdx = prev.findIndex((d) => d.id === draggedDeckId);
        const toIdx = prev.findIndex((d) => d.id === targetId);
        if (fromIdx === -1 || toIdx === -1) return prev;
        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        return next;
      });
    }
    setDraggedDeckId(null);
    setDragOverDeckId(null);
  };

  const handleRowDragEnd = () => {
    setDraggedDeckId(null);
    setDragOverDeckId(null);
  };

  const triggerDownload = useCallback((result: MergeResult) => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const url = URL.createObjectURL(result.blob);
    objectUrlRef.current = url;
    const link = document.createElement('a');
    link.href = url;
    link.download = result.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  const handleMerge = async () => {
    if (decks.length === 0 || isMerging) return;
    setIsMerging(true);
    setErrors([]);
    setMergeResult(null);

    try {
      const result = await mergeDecksInOrder(decks, {
        outputFilename,
        dimensionSourceDeckId,
        onProgress: setProgress,
      });
      setMergeResult(result);
      triggerDownload(result);
    } catch (err) {
      setErrors([
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred while merging presentations.',
      ]);
    } finally {
      setIsMerging(false);
    }
  };

  // Compute starting slide number for each deck in queue
  let runningSlideNum = 1;
  const deckStartNumbers = decks.map((deck) => {
    const start = runningSlideNum;
    runningSlideNum += deck.slides.filter((s) => s.selected).length;
    return start;
  });

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] text-slate-900">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pptx,.ppsx,.potx"
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="Upload PowerPoint files"
      />

      <Header onTriggerUpload={handleTriggerUpload} hasDecks={decks.length > 0} />

      <main className="flex-1">
        <section
          id="workspace"
          className="max-w-[1280px] mx-auto px-4 sm:px-8 pt-8 sm:pt-12 pb-16 sm:pb-20"
        >
          {/* Focused Hero Header */}
          <div className="max-w-3xl mb-8 sm:mb-10">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance]">
              Merge PowerPoint decks in exact uploaded order
            </h1>
            <p className="mt-3 text-base sm:text-[17px] text-slate-600 leading-relaxed max-w-[65ch]">
              Upload multiple .pptx presentations and combine them sequentially in one clean deck. Masters, themes, images, charts, and speaker notes stay intact—processed privately in your browser.
            </p>
          </div>

          {/* Error Banner */}
          {errors.length > 0 && (
            <div
              role="alert"
              className="mb-6 bg-red-50 border border-red-200 rounded-xl p-4 flex items-start justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <AlertCircle
                  className="w-5 h-5 text-red-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="text-sm text-red-900 space-y-1">
                  <p className="font-semibold">Some files could not be added</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-red-800">
                    {errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setErrors([])}
                aria-label="Dismiss error message"
                className="p-1.5 rounded-lg text-red-700 hover:bg-red-100 transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* 2-Column Studio Workspace */}
          <div className="flex flex-col lg:flex-row items-start gap-8">
            {/* Left Column: Upload Dropzone & Ordered Queue */}
            <div className="flex-1 min-w-0 w-full space-y-5">
              {/* Drop Zone */}
              <div
                onDragOver={handleDropZoneDragOver}
                onDragLeave={handleDropZoneDragLeave}
                onDrop={handleDropZoneDrop}
                className={`border-2 border-dashed rounded-xl transition-colors ${
                  isDraggingFiles
                    ? 'border-[#D9480F] bg-[#D9480F]/[0.04]'
                    : 'border-slate-300 bg-white hover:border-slate-400'
                } ${decks.length === 0 ? 'p-8 sm:p-12' : 'p-5 sm:p-6'}`}
              >
                {decks.length === 0 ? (
                  <div className="text-center max-w-md mx-auto">
                    <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto text-slate-700">
                      <FileUp className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
                      Drop your .pptx files here
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">
                      Files are queued in the exact order you upload them. Select multiple files at once or add them sequentially.
                    </p>

                    <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={handleTriggerUpload}
                        className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-[#D9480F] hover:bg-[#B83B0B] rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#D9480F]"
                      >
                        <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Select PPTX Files</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleLoadSamples}
                        disabled={isLoadingSamples}
                        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9480F]"
                      >
                        <Presentation className="w-4 h-4 shrink-0 text-slate-600" aria-hidden="true" />
                        <span>
                          {isLoadingSamples ? 'Creating Samples…' : 'Try with Sample Decks'}
                        </span>
                      </button>
                    </div>

                    <p className="mt-4 text-xs text-slate-400">
                      Supports .pptx, .ppsx, and .potx · 100% private client-side processing
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
                        <FileUp className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          Drop more presentations to append to the end of the queue
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Supports .pptx, .ppsx, and .potx files
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleTriggerUpload}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] text-sm font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9480F]"
                    >
                      <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Add More</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Parsing Skeleton Placeholder */}
              {isParsing && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 flex-1">
                      <div className="w-6 h-4 bg-slate-200 rounded" />
                      <div className="space-y-2 flex-1 max-w-sm">
                        <div className="h-4 bg-slate-200 rounded w-3/4" />
                        <div className="h-3 bg-slate-100 rounded w-1/2" />
                      </div>
                    </div>
                    <div className="w-24 h-8 bg-slate-100 rounded-lg" />
                  </div>
                </div>
              )}

              {/* Queue Header & Ordered Deck List */}
              {decks.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-2 text-sm">
                      <h2 className="font-display font-semibold text-slate-900">
                        Upload Queue
                      </h2>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {decks.length} {decks.length === 1 ? 'deck' : 'decks'}
                        {isCustomReordered ? ' (custom order)' : ' in uploaded order'}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      {isCustomReordered && (
                        <button
                          type="button"
                          onClick={handleResetToUploadedOrder}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reset to Uploaded Order</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleClearAll}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Clear All</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {decks.map((deck, idx) => (
                      <DeckQueueRow
                        key={deck.id}
                        deck={deck}
                        position={idx}
                        totalDecks={decks.length}
                        startSlideNumber={deckStartNumbers[idx]}
                        isDragging={draggedDeckId === deck.id}
                        isDragOver={dragOverDeckId === deck.id && draggedDeckId !== deck.id}
                        onMoveUp={() => handleMoveDeck(idx, -1)}
                        onMoveDown={() => handleMoveDeck(idx, 1)}
                        onRemove={() => handleRemoveDeck(deck.id)}
                        onToggleSlide={(slideIndex) =>
                          handleToggleSlide(deck.id, slideIndex)
                        }
                        onToggleAllSlides={(selected) =>
                          handleToggleAllSlides(deck.id, selected)
                        }
                        onDragStart={(e) => handleRowDragStart(e, deck.id)}
                        onDragOver={(e) => handleRowDragOver(e, deck.id)}
                        onDrop={(e) => handleRowDrop(e, deck.id)}
                        onDragEnd={handleRowDragEnd}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Docked Merge Configuration & Output */}
            <MergeInspector
              decks={decks}
              outputFilename={outputFilename}
              onOutputFilenameChange={(val) => {
                setOutputFilename(val);
                invalidateResult();
              }}
              dimensionSourceDeckId={dimensionSourceDeckId}
              onDimensionSourceChange={(id) => {
                setDimensionSourceDeckId(id);
                invalidateResult();
              }}
              isMerging={isMerging}
              progress={progress}
              mergeResult={mergeResult}
              onMerge={handleMerge}
              onDownloadResult={() => {
                if (mergeResult) triggerDownload(mergeResult);
              }}
            />
          </div>
        </section>

        <EditorialSections />
      </main>
    </div>
  );
}
