import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const PRESERVED_ITEMS = [
  {
    title: 'Slide Masters & Themes',
    detail:
      'Each uploaded deck retains its own slide master, color palette, and theme XML so mixed corporate templates never overwrite one another.',
  },
  {
    title: 'Layouts & Typography',
    detail:
      'Custom slide layouts, font schemes, placeholder geometry, and background fills stay intact across every merged slide.',
  },
  {
    title: 'Media & Vector Graphics',
    detail:
      'Embedded PNG, JPEG, SVG, audio, and video assets are copied and relinked cleanly without filename collisions.',
  },
  {
    title: 'Charts & SmartArt',
    detail:
      'Data-driven charts, embedded Excel workbooks, and SmartArt diagram parts are recursively cloned with valid relationship IDs.',
  },
  {
    title: 'Speaker Notes',
    detail:
      'Presenter notes attached to individual slides remain paired with their slide and notes master in the final deck.',
  },
  {
    title: 'Exact Uploaded Order',
    detail:
      'Presentations are indexed sequentially as uploaded (#1, #2, #3...) with optional drag-and-drop or slide-level filtering.',
  },
];

const FAQS = [
  {
    q: 'Are presentations merged in the exact order I upload them?',
    a: 'Yes. Files are queued in the exact sequence you select or drop them (#01, #02, #03...). If you add files across multiple batches, each new batch appends to the end of the queue. You can also drag rows, use the arrow buttons, or click "Reset to Uploaded Order" anytime.',
  },
  {
    q: 'Are my files uploaded to a remote server?',
    a: 'No. SlideBind parses and merges the OpenXML (.pptx) archives entirely in your browser memory. Your presentations never leave your device, and there are no server file-size timeouts.',
  },
  {
    q: 'What happens if two decks use different PowerPoint themes or templates?',
    a: 'Each source deck’s slide masters, layouts, and themes are isolated and registered independently inside the merged presentation. Deck 1 keeps its visual theme and Deck 2 keeps its own theme—neither overwrites the other.',
  },
  {
    q: 'Why are .pptx files supported instead of older binary .ppt files?',
    a: 'Modern .pptx, .ppsx, and .potx files use the standard OpenXML format, which can be inspected and merged losslessly in the browser. Legacy binary .ppt (PowerPoint 97–2003) files must first be saved as .pptx in PowerPoint, Keynote, or Google Slides.',
  },
  {
    q: 'What if my uploaded decks have different slide dimensions (e.g., 16:9 and 4:3)?',
    a: 'SlideBind detects each presentation’s canvas dimensions automatically. When mixed dimensions are present, you can choose which deck’s aspect ratio the combined presentation should adopt in the Output Configuration panel.',
  },
];

export const EditorialSections: React.FC = () => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="border-t border-slate-200 bg-white">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-16 sm:py-20 space-y-20">
        {/* How It Works */}
        <section id="how-it-works" className="scroll-mt-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                Three steps from scattered decks to one clean file
              </h2>
              <p className="mt-3 text-base text-slate-600 leading-relaxed max-w-[60ch]">
                Stop manually copying slides and fixing broken templates. SlideBind stitches the underlying OpenXML package structure so every slide lands in order.
              </p>

              <ol className="mt-8 space-y-6">
                <li className="flex gap-4">
                  <span className="font-mono text-sm font-semibold text-[#D9480F] tabular-nums pt-0.5 shrink-0">
                    01.
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Upload presentations in sequence
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                      Drop multiple .pptx files at once or add them one by one. Every deck receives a sequential index matching your upload order.
                    </p>
                  </div>
                </li>
                <li className="flex gap-4">
                  <span className="font-mono text-sm font-semibold text-[#D9480F] tabular-nums pt-0.5 shrink-0">
                    02.
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Inspect slides or fine-tune order
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                      Expand any deck to preview slide titles and speaker notes, exclude specific slides if needed, or drag rows to adjust order.
                    </p>
                  </div>
                </li>
                <li className="flex gap-4">
                  <span className="font-mono text-sm font-semibold text-[#D9480F] tabular-nums pt-0.5 shrink-0">
                    03.
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Merge and download .pptx
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                      Click Merge Presentations to package all selected slides, masters, media, and notes into a single standard .pptx file.
                    </p>
                  </div>
                </li>
              </ol>
            </div>

            {/* Crisp inline SVG Architectural Diagram */}
            <div className="lg:col-span-6">
              <div className="border border-slate-200 rounded-xl bg-[#F8F9FA] p-6 sm:p-8">
                <svg
                  viewBox="0 0 520 300"
                  className="w-full h-auto"
                  role="img"
                  aria-label="Diagram showing Deck 01, Deck 02, and Deck 03 merging sequentially into a single merged presentation"
                >
                  {/* Left stack: 3 uploaded decks */}
                  <g>
                    <rect x="20" y="24" width="168" height="64" rx="8" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                    <text x="36" y="49" fill="#D9480F" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="600">01</text>
                    <text x="58" y="49" fill="#0F172A" fontSize="12" fontFamily="Public Sans, sans-serif" fontWeight="600">Overview.pptx</text>
                    <text x="36" y="70" fill="#64748B" fontSize="11" fontFamily="Public Sans, sans-serif">Slides 1–2 · Master A</text>

                    <rect x="20" y="118" width="168" height="64" rx="8" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                    <text x="36" y="143" fill="#D9480F" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="600">02</text>
                    <text x="58" y="143" fill="#0F172A" fontSize="12" fontFamily="Public Sans, sans-serif" fontWeight="600">Insights.pptx</text>
                    <text x="36" y="164" fill="#64748B" fontSize="11" fontFamily="Public Sans, sans-serif">Slides 3–4 · Master B</text>

                    <rect x="20" y="212" width="168" height="64" rx="8" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                    <text x="36" y="237" fill="#D9480F" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="600">03</text>
                    <text x="58" y="237" fill="#0F172A" fontSize="12" fontFamily="Public Sans, sans-serif" fontWeight="600">Appendix.pptx</text>
                    <text x="36" y="258" fill="#64748B" fontSize="11" fontFamily="Public Sans, sans-serif">Slide 5 · Master C</text>
                  </g>

                  {/* Connector paths */}
                  <path d="M 188 56 C 242 56, 242 150, 294 150" fill="none" stroke="#94A3B8" strokeWidth="1.5" />
                  <path d="M 188 150 L 294 150" fill="none" stroke="#D9480F" strokeWidth="2" />
                  <path d="M 188 244 C 242 244, 242 150, 294 150" fill="none" stroke="#94A3B8" strokeWidth="1.5" />
                  <polygon points="292,145 302,150 292,155" fill="#D9480F" />

                  {/* Right output package */}
                  <g>
                    <rect x="308" y="42" width="192" height="216" rx="10" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                    <rect x="308" y="42" width="192" height="40" rx="10" fill="#0F172A" />
                    <rect x="308" y="72" width="192" height="10" fill="#0F172A" />
                    <text x="324" y="67" fill="#FFFFFF" fontSize="12" fontFamily="Public Sans, sans-serif" fontWeight="600">merged-deck.pptx</text>

                    <rect x="324" y="98" width="160" height="26" rx="4" fill="#F8FAFC" stroke="#E2E8F0" />
                    <text x="334" y="115" fill="#334155" fontSize="11" fontFamily="JetBrains Mono, monospace">01–02 · Overview</text>

                    <rect x="324" y="132" width="160" height="26" rx="4" fill="#F8FAFC" stroke="#E2E8F0" />
                    <text x="334" y="149" fill="#334155" fontSize="11" fontFamily="JetBrains Mono, monospace">03–04 · Insights</text>

                    <rect x="324" y="166" width="160" height="26" rx="4" fill="#F8FAFC" stroke="#E2E8F0" />
                    <text x="334" y="183" fill="#334155" fontSize="11" fontFamily="JetBrains Mono, monospace">05 · Appendix</text>

                    <line x1="324" y1="208" x2="484" y2="208" stroke="#E2E8F0" />
                    <text x="324" y="232" fill="#64748B" fontSize="11" fontFamily="Public Sans, sans-serif">3 Masters · 5 Slides · Notes</text>
                  </g>
                </svg>
              </div>
            </div>
          </div>
        </section>

        {/* Preserved Elements */}
        <section id="preserved-elements" className="scroll-mt-24 pt-12 border-t border-slate-200">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Built for real multi-template presentations
            </h2>
            <p className="mt-3 text-base text-slate-600 leading-relaxed">
              SlideBind resolves relationship IDs, masters, media, and content types across every source archive so the combined presentation opens cleanly in PowerPoint, Keynote, and Google Slides.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8">
            {PRESERVED_ITEMS.map((item, idx) => (
              <div key={item.title} className="pt-5 border-t border-slate-200">
                <div className="font-mono text-xs text-slate-400 tabular-nums mb-2">
                  {String(idx + 1).padStart(2, '0')}
                </div>
                <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-24 pt-12 border-t border-slate-200">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-4">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                Frequently asked questions
              </h2>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                Details on slide ordering, browser privacy, and supported PowerPoint file formats.
              </p>
            </div>

            <div className="lg:col-span-8 divide-y divide-slate-200 border-t border-b border-slate-200">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9480F]"
                    >
                      <span className="text-base font-semibold text-slate-900">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-5 text-sm text-slate-600 leading-relaxed max-w-[70ch]">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Clean Footer */}
      <footer className="border-t border-slate-200 bg-[#F8F9FA]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span className="font-display font-semibold text-slate-800 text-sm">
              SlideBind
            </span>
            <span aria-hidden="true">·</span>
            <span>Client-side PowerPoint merger — files never leave your browser</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#workspace" className="hover:text-slate-800 whitespace-nowrap">
              Workspace
            </a>
            <a href="#how-it-works" className="hover:text-slate-800 whitespace-nowrap">
              How It Works
            </a>
            <a href="#faq" className="hover:text-slate-800 whitespace-nowrap">
              FAQ
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
