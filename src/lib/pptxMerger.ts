import JSZip from 'jszip';

const NS = {
  P: 'http://schemas.openxmlformats.org/presentationml/2006/main',
  A: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  R: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PKG_REL: 'http://schemas.openxmlformats.org/package/2006/relationships',
  CT: 'http://schemas.openxmlformats.org/package/2006/content-types',
  P14: 'http://schemas.microsoft.com/office/powerpoint/2010/main',
} as const;

const REL_TYPES = {
  SLIDE: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide',
  SLIDE_MASTER: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster',
  NOTES_MASTER: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster',
  NOTES_SLIDE: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide',
  THEME: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme',
  IMAGE: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image',
  CHART: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart',
  OFFICE_DOC: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument',
} as const;

export interface ParsedSlide {
  origPath: string;
  slideIndex: number;
  title: string;
  snippet: string;
  notesSnippet: string;
  bgColor: string | null;
  imageCount: number;
  chartCount: number;
  selected: boolean;
}

export interface SlideDimensions {
  cx: number;
  cy: number;
  type?: string;
  label: string;
}

export interface ParsedDeck {
  id: string;
  file: File;
  name: string;
  size: number;
  uploadedIndex: number;
  dimensions: SlideDimensions;
  slides: ParsedSlide[];
  themeColors: string[];
}

export interface MergeProgress {
  stage: 'reading' | 'merging' | 'packaging' | 'complete';
  currentDeck: number;
  totalDecks: number;
  currentSlide: number;
  totalSlides: number;
  message: string;
}

export interface MergeResult {
  blob: Blob;
  filename: string;
  totalSlides: number;
  totalDecks: number;
  size: number;
  deckRanges: Array<{
    deckName: string;
    startSlide: number;
    endSlide: number;
    slideCount: number;
  }>;
}

function normalizePath(path: string): string {
  const parts = path.replace(/^\/+/, '').split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return resolved.join('/');
}

function getDir(path: string): string {
  const clean = normalizePath(path);
  const idx = clean.lastIndexOf('/');
  return idx === -1 ? '' : clean.slice(0, idx);
}

function getBaseName(path: string): string {
  const clean = normalizePath(path);
  const idx = clean.lastIndexOf('/');
  return idx === -1 ? clean : clean.slice(idx + 1);
}

function getRelsPath(partPath: string): string {
  const clean = normalizePath(partPath);
  if (!clean) return '_rels/.rels';
  const dir = getDir(clean);
  const base = getBaseName(clean);
  return dir ? `${dir}/_rels/${base}.rels` : `_rels/${base}.rels`;
}

function resolveTarget(sourceDir: string, target: string): string {
  if (target.startsWith('/')) {
    return normalizePath(target);
  }
  return normalizePath(sourceDir ? `${sourceDir}/${target}` : target);
}

function relativePath(fromDir: string, toPath: string): string {
  const fromParts = fromDir ? normalizePath(fromDir).split('/') : [];
  const toParts = normalizePath(toPath).split('/');

  let common = 0;
  while (
    common < fromParts.length &&
    common < toParts.length &&
    fromParts[common] === toParts[common]
  ) {
    common++;
  }

  const ups = Array(fromParts.length - common).fill('..');
  const rest = toParts.slice(common);
  return [...ups, ...rest].join('/');
}

function parseXml(xmlText: string): Document {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const err = doc.querySelector('parsererror');
  if (err) {
    throw new Error('Invalid XML structure inside presentation file.');
  }
  return doc;
}

function serializeXml(doc: Document): string {
  const serializer = new XMLSerializer();
  let xml = serializer.serializeToString(doc);
  if (!xml.startsWith('<?xml')) {
    xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + xml;
  }
  return xml;
}

function formatDimensions(cx: number, cy: number): string {
  if (!cx || !cy) return 'Standard';
  const ratio = cx / cy;
  const wIn = (cx / 914400).toFixed(1);
  const hIn = (cy / 914400).toFixed(1);
  if (Math.abs(ratio - 16 / 9) < 0.05) return `16:9 (${wIn}×${hIn} in)`;
  if (Math.abs(ratio - 4 / 3) < 0.05) return `4:3 (${wIn}×${hIn} in)`;
  if (Math.abs(ratio - 16 / 10) < 0.05) return `16:10 (${wIn}×${hIn} in)`;
  return `${wIn}×${hIn} in`;
}

function extractTextFromElement(el: Element): string {
  const paragraphs = Array.from(el.getElementsByTagNameNS(NS.A, 'p'));
  const lines: string[] = [];
  for (const p of paragraphs) {
    const runs = Array.from(p.getElementsByTagNameNS(NS.A, 't'));
    const line = runs.map((t) => t.textContent ?? '').join('').trim();
    if (line) lines.push(line);
  }
  return lines.join(' ').replace(/\s+/g, ' ').trim();
}

function extractSlideBgColor(slideDoc: Document): string | null {
  const bg = slideDoc.getElementsByTagNameNS(NS.P, 'bg')[0];
  if (!bg) return null;
  const srgb = bg.getElementsByTagNameNS(NS.A, 'srgbClr')[0];
  if (srgb) {
    const val = srgb.getAttribute('val');
    if (val && /^[0-9A-Fa-f]{6}$/.test(val)) {
      return `#${val}`;
    }
  }
  return null;
}

function extractThemeColors(themeDoc: Document): string[] {
  const clrScheme = themeDoc.getElementsByTagNameNS(NS.A, 'clrScheme')[0];
  if (!clrScheme) return [];
  const names = ['dk1', 'lt1', 'accent1', 'accent2', 'accent3'];
  const colors: string[] = [];
  for (const name of names) {
    const node = clrScheme.getElementsByTagNameNS(NS.A, name)[0];
    if (!node) continue;
    const srgb = node.getElementsByTagNameNS(NS.A, 'srgbClr')[0];
    const sys = node.getElementsByTagNameNS(NS.A, 'sysClr')[0];
    const val = srgb?.getAttribute('val') || sys?.getAttribute('lastClr');
    if (val && /^[0-9A-Fa-f]{6}$/.test(val)) {
      colors.push(`#${val}`);
    }
  }
  return colors;
}

interface RelEntry {
  id: string;
  type: string;
  target: string;
  targetMode?: string;
}

async function readRels(zip: JSZip, relsPath: string): Promise<RelEntry[]> {
  const file = zip.file(relsPath);
  if (!file) return [];
  const xmlText = await file.async('string');
  const doc = parseXml(xmlText);
  const relNodes = Array.from(doc.getElementsByTagName('Relationship'));
  return relNodes.map((node) => ({
    id: node.getAttribute('Id') ?? '',
    type: node.getAttribute('Type') ?? '',
    target: node.getAttribute('Target') ?? '',
    targetMode: node.getAttribute('TargetMode') ?? undefined,
  }));
}

export async function parsePptxFile(file: File, uploadedIndex: number): Promise<ParsedDeck> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.ppt')) {
    throw new Error(
      `"${file.name}" uses the legacy binary .ppt format. Save it as .pptx in PowerPoint, Keynote, or Google Slides first.`
    );
  }
  if (!lower.endsWith('.pptx') && !lower.endsWith('.ppsx') && !lower.endsWith('.potx')) {
    throw new Error(`"${file.name}" is not a supported PowerPoint (.pptx) presentation.`);
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new Error(`Could not open "${file.name}". Ensure it is a valid, unencrypted .pptx file.`);
  }

  const presFile = zip.file('ppt/presentation.xml');
  if (!presFile) {
    throw new Error(`"${file.name}" is missing ppt/presentation.xml and cannot be read.`);
  }

  const presDoc = parseXml(await presFile.async('string'));
  const presRels = await readRels(zip, 'ppt/_rels/presentation.xml.rels');
  const relById = new Map(presRels.map((r) => [r.id, r]));

  const sldSz = presDoc.getElementsByTagNameNS(NS.P, 'sldSz')[0];
  const cx = Number(sldSz?.getAttribute('cx') || 12192000);
  const cy = Number(sldSz?.getAttribute('cy') || 6858000);
  const type = sldSz?.getAttribute('type') || undefined;

  // Theme colors
  let themeColors: string[] = [];
  const themeRel = presRels.find((r) => r.type === REL_TYPES.THEME);
  if (themeRel) {
    const themePath = resolveTarget('ppt', themeRel.target);
    const themeFile = zip.file(themePath);
    if (themeFile) {
      try {
        themeColors = extractThemeColors(parseXml(await themeFile.async('string')));
      } catch {
        themeColors = [];
      }
    }
  }

  const sldIdLst = presDoc.getElementsByTagNameNS(NS.P, 'sldIdLst')[0];
  const sldIdNodes = sldIdLst
    ? Array.from(sldIdLst.getElementsByTagNameNS(NS.P, 'sldId'))
    : [];

  if (sldIdNodes.length === 0) {
    throw new Error(`"${file.name}" contains no slides.`);
  }

  const slides: ParsedSlide[] = [];

  for (let i = 0; i < sldIdNodes.length; i++) {
    const rId =
      sldIdNodes[i].getAttributeNS(NS.R, 'id') || sldIdNodes[i].getAttribute('r:id') || '';
    const rel = relById.get(rId);
    if (!rel) continue;

    const slidePath = resolveTarget('ppt', rel.target);
    const slideFile = zip.file(slidePath);
    if (!slideFile) continue;

    const slideDoc = parseXml(await slideFile.async('string'));
    const slideRels = await readRels(zip, getRelsPath(slidePath));

    let title = '';
    const bodyTexts: string[] = [];

    const shapes = Array.from(slideDoc.getElementsByTagNameNS(NS.P, 'sp'));
    for (const sp of shapes) {
      const ph = sp.getElementsByTagNameNS(NS.P, 'ph')[0];
      const phType = ph?.getAttribute('type') ?? '';
      const txt = extractTextFromElement(sp);
      if (!txt) continue;

      if (!title && (phType === 'title' || phType === 'ctrTitle')) {
        title = txt;
      } else {
        bodyTexts.push(txt);
      }
    }

    if (!title && bodyTexts.length > 0) {
      title = bodyTexts.shift() ?? '';
    }

    const snippet = bodyTexts.join(' · ').slice(0, 140);
    const bgColor = extractSlideBgColor(slideDoc);

    const imageCount = slideRels.filter((r) => r.type === REL_TYPES.IMAGE).length;
    const chartCount = slideRels.filter((r) => r.type === REL_TYPES.CHART).length;

    let notesSnippet = '';
    const notesRel = slideRels.find((r) => r.type === REL_TYPES.NOTES_SLIDE);
    if (notesRel) {
      const notesPath = resolveTarget(getDir(slidePath), notesRel.target);
      const notesFile = zip.file(notesPath);
      if (notesFile) {
        try {
          const notesDoc = parseXml(await notesFile.async('string'));
          const notesShapes = Array.from(notesDoc.getElementsByTagNameNS(NS.P, 'sp'));
          for (const nsp of notesShapes) {
            const ph = nsp.getElementsByTagNameNS(NS.P, 'ph')[0];
            if (ph?.getAttribute('type') === 'body') {
              const t = extractTextFromElement(nsp);
              if (t) {
                notesSnippet = t.slice(0, 120);
                break;
              }
            }
          }
        } catch {
          notesSnippet = '';
        }
      }
    }

    slides.push({
      origPath: slidePath,
      slideIndex: i + 1,
      title: title || `Slide ${i + 1}`,
      snippet,
      notesSnippet,
      bgColor,
      imageCount,
      chartCount,
      selected: true,
    });
  }

  return {
    id: `${file.name}-${file.size}-${uploadedIndex}-${Math.random().toString(36).slice(2, 8)}`,
    file,
    name: file.name,
    size: file.size,
    uploadedIndex,
    dimensions: {
      cx,
      cy,
      type,
      label: formatDimensions(cx, cy),
    },
    slides,
    themeColors,
  };
}

interface ContentTypesInfo {
  defaults: Map<string, string>;
  overrides: Map<string, string>;
}

async function readContentTypes(zip: JSZip): Promise<ContentTypesInfo> {
  const defaults = new Map<string, string>();
  const overrides = new Map<string, string>();
  const ctFile = zip.file('[Content_Types].xml');
  if (!ctFile) return { defaults, overrides };

  const doc = parseXml(await ctFile.async('string'));
  for (const el of Array.from(doc.getElementsByTagName('Default'))) {
    const ext = (el.getAttribute('Extension') ?? '').toLowerCase();
    const ct = el.getAttribute('ContentType') ?? '';
    if (ext && ct) defaults.set(ext, ct);
  }
  for (const el of Array.from(doc.getElementsByTagName('Override'))) {
    const partName = el.getAttribute('PartName') ?? '';
    const ct = el.getAttribute('ContentType') ?? '';
    if (partName && ct) overrides.set(partName, ct);
  }
  return { defaults, overrides };
}

function buildContentTypesXml(defaults: Map<string, string>, overrides: Map<string, string>): string {
  const doc = document.implementation.createDocument(NS.CT, 'Types', null);
  const root = doc.documentElement;

  for (const [ext, ct] of defaults.entries()) {
    const el = doc.createElementNS(NS.CT, 'Default');
    el.setAttribute('Extension', ext);
    el.setAttribute('ContentType', ct);
    root.appendChild(el);
  }

  for (const [partName, ct] of overrides.entries()) {
    const el = doc.createElementNS(NS.CT, 'Override');
    el.setAttribute('PartName', partName);
    el.setAttribute('ContentType', ct);
    root.appendChild(el);
  }

  return serializeXml(doc);
}

const FALLBACK_DEFAULT_CT: Record<string, string> = {
  rels: 'application/vnd.openxmlformats-package.relationships+xml',
  xml: 'application/xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  emf: 'image/x-emf',
  wmf: 'image/x-wmf',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  webp: 'image/webp',
  mp4: 'video/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  bin: 'application/vnd.openxmlformats-officedocument.oleObject',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export async function mergeDecksInOrder(
  decks: ParsedDeck[],
  options: {
    outputFilename: string;
    dimensionSourceDeckId?: string;
    onProgress?: (progress: MergeProgress) => void;
  }
): Promise<MergeResult> {
  if (decks.length === 0) {
    throw new Error('Add at least one .pptx presentation to merge.');
  }

  const totalSelectedSlides = decks.reduce(
    (sum, d) => sum + d.slides.filter((s) => s.selected).length,
    0
  );
  if (totalSelectedSlides === 0) {
    throw new Error('Select at least one slide to include in the merged presentation.');
  }

  const mergedZip = new JSZip();
  const mergedDefaults = new Map<string, string>([
    ['rels', FALLBACK_DEFAULT_CT.rels],
    ['xml', FALLBACK_DEFAULT_CT.xml],
  ]);
  const mergedOverrides = new Map<string, string>();

  // Load all source zips
  const loadedDecks: Array<{
    deck: ParsedDeck;
    zip: JSZip;
    ct: ContentTypesInfo;
  }> = [];

  for (let i = 0; i < decks.length; i++) {
    options.onProgress?.({
      stage: 'reading',
      currentDeck: i + 1,
      totalDecks: decks.length,
      currentSlide: 0,
      totalSlides: totalSelectedSlides,
      message: `Reading ${decks[i].name}…`,
    });

    const zip = await JSZip.loadAsync(await decks[i].file.arrayBuffer());
    const ct = await readContentTypes(zip);
    for (const [ext, val] of ct.defaults.entries()) {
      if (!mergedDefaults.has(ext)) {
        mergedDefaults.set(ext, val);
      }
    }
    loadedDecks.push({ deck: decks[i], zip, ct });
  }

  // Global part counters to guarantee zero path collisions
  const counters: Record<string, number> = {
    slide: 0,
    slideLayout: 0,
    slideMaster: 0,
    theme: 0,
    notesSlide: 0,
    notesMaster: 0,
    handoutMaster: 0,
    chart: 0,
    chartStyle: 0,
    chartColor: 0,
    diagramData: 0,
    diagramLayout: 0,
    diagramStyle: 0,
    diagramColors: 0,
    diagramDrawing: 0,
    tag: 0,
    comment: 0,
    media: 0,
    embedding: 0,
    other: 0,
  };

  let nextMasterOrLayoutId = 2147483648; // 0x80000000 per OOXML spec

  function allocatePath(origPath: string, deckIdx: number): string {
    const clean = normalizePath(origPath);
    const base = getBaseName(clean);
    const extIdx = base.lastIndexOf('.');
    const ext = extIdx !== -1 ? base.slice(extIdx).toLowerCase() : '';

    if (clean.startsWith('ppt/slides/slide') && ext === '.xml') {
      return `ppt/slides/slide${++counters.slide}.xml`;
    }
    if (clean.startsWith('ppt/slideLayouts/slideLayout') && ext === '.xml') {
      return `ppt/slideLayouts/slideLayout${++counters.slideLayout}.xml`;
    }
    if (clean.startsWith('ppt/slideMasters/slideMaster') && ext === '.xml') {
      return `ppt/slideMasters/slideMaster${++counters.slideMaster}.xml`;
    }
    if (clean.startsWith('ppt/theme/theme') && ext === '.xml') {
      return `ppt/theme/theme${++counters.theme}.xml`;
    }
    if (clean.startsWith('ppt/notesSlides/notesSlide') && ext === '.xml') {
      return `ppt/notesSlides/notesSlide${++counters.notesSlide}.xml`;
    }
    if (clean.startsWith('ppt/notesMasters/notesMaster') && ext === '.xml') {
      return `ppt/notesMasters/notesMaster${++counters.notesMaster}.xml`;
    }
    if (clean.startsWith('ppt/handoutMasters/handoutMaster') && ext === '.xml') {
      return `ppt/handoutMasters/handoutMaster${++counters.handoutMaster}.xml`;
    }
    if (clean.startsWith('ppt/charts/')) {
      if (base.startsWith('style')) return `ppt/charts/style${++counters.chartStyle}${ext}`;
      if (base.startsWith('colors')) return `ppt/charts/colors${++counters.chartColor}${ext}`;
      return `ppt/charts/chart${++counters.chart}${ext}`;
    }
    if (clean.startsWith('ppt/diagrams/')) {
      if (base.startsWith('data')) return `ppt/diagrams/data${++counters.diagramData}${ext}`;
      if (base.startsWith('layout')) return `ppt/diagrams/layout${++counters.diagramLayout}${ext}`;
      if (base.startsWith('quickStyle')) return `ppt/diagrams/quickStyle${++counters.diagramStyle}${ext}`;
      if (base.startsWith('colors')) return `ppt/diagrams/colors${++counters.diagramColors}${ext}`;
      if (base.startsWith('drawing')) return `ppt/diagrams/drawing${++counters.diagramDrawing}${ext}`;
      return `ppt/diagrams/diag_${deckIdx}_${++counters.other}${ext}`;
    }
    if (clean.startsWith('ppt/tags/')) {
      return `ppt/tags/tag${++counters.tag}${ext}`;
    }
    if (clean.startsWith('ppt/comments/')) {
      return `ppt/comments/comment${++counters.comment}${ext}`;
    }
    if (clean.startsWith('ppt/media/')) {
      return `ppt/media/media_${++counters.media}${ext}`;
    }
    if (clean.startsWith('ppt/embeddings/')) {
      return `ppt/embeddings/emb_${++counters.embedding}_${base}`;
    }
    const dir = getDir(clean);
    return dir ? `${dir}/d${deckIdx + 1}_${base}` : `d${deckIdx + 1}_${base}`;
  }

  const copiedSlidePaths: string[] = [];
  const copiedSlideMasterPaths: string[] = [];
  const copiedNotesMasterPaths: string[] = [];
  let firstThemePath: string | null = null;
  const deckRanges: MergeResult['deckRanges'] = [];
  let processedSlides = 0;

  for (let deckIdx = 0; deckIdx < loadedDecks.length; deckIdx++) {
    const { deck, zip, ct } = loadedDecks[deckIdx];
    const deckPartMap = new Map<string, string>();
    const selectedSlides = deck.slides.filter((s) => s.selected);
    if (selectedSlides.length === 0) continue;

    const startSlide = copiedSlidePaths.length + 1;

    const copyPartRecursive = async (origPath: string): Promise<string | null> => {
      const cleanOrig = normalizePath(origPath);
      if (deckPartMap.has(cleanOrig)) {
        return deckPartMap.get(cleanOrig)!;
      }

      const sourceFile = zip.file(cleanOrig);
      if (!sourceFile) return null;

      const destPath = allocatePath(cleanOrig, deckIdx);
      deckPartMap.set(cleanOrig, destPath);

      // Track structural parts
      if (destPath.startsWith('ppt/slideMasters/slideMaster') && destPath.endsWith('.xml')) {
        copiedSlideMasterPaths.push(destPath);
      } else if (destPath.startsWith('ppt/notesMasters/notesMaster') && destPath.endsWith('.xml')) {
        copiedNotesMasterPaths.push(destPath);
      } else if (!firstThemePath && destPath.startsWith('ppt/theme/theme') && destPath.endsWith('.xml')) {
        firstThemePath = destPath;
      }

      // Ensure extension has a Default content-type if not overridden
      const extMatch = destPath.match(/\.([^.]+)$/);
      if (extMatch) {
        const ext = extMatch[1].toLowerCase();
        if (!mergedDefaults.has(ext) && FALLBACK_DEFAULT_CT[ext]) {
          mergedDefaults.set(ext, FALLBACK_DEFAULT_CT[ext]);
        }
      }

      const origOverride = ct.overrides.get(`/${cleanOrig}`);
      if (origOverride) {
        mergedOverrides.set(`/${destPath}`, origOverride);
      }

      // If this is a slideMaster XML, rewrite its sldLayoutId ids globally so there are no collisions
      if (cleanOrig.startsWith('ppt/slideMasters/slideMaster') && cleanOrig.endsWith('.xml')) {
        const xmlText = await sourceFile.async('string');
        const doc = parseXml(xmlText);
        const layoutIdNodes = Array.from(doc.getElementsByTagNameNS(NS.P, 'sldLayoutId'));
        for (const node of layoutIdNodes) {
          node.setAttribute('id', String(nextMasterOrLayoutId++));
        }
        mergedZip.file(destPath, serializeXml(doc));
      } else {
        const bytes = await sourceFile.async('uint8array');
        mergedZip.file(destPath, bytes);
      }

      // Process .rels for this part
      const origRelsPath = getRelsPath(cleanOrig);
      const relsFile = zip.file(origRelsPath);
      if (relsFile) {
        const relsDoc = parseXml(await relsFile.async('string'));
        const relElements = Array.from(relsDoc.getElementsByTagName('Relationship'));
        const origDir = getDir(cleanOrig);
        const destDir = getDir(destPath);

        for (const relEl of relElements) {
          const targetMode = relEl.getAttribute('TargetMode');
          if (targetMode === 'External') continue;

          const rawTarget = relEl.getAttribute('Target') ?? '';
          if (!rawTarget || rawTarget === 'NULL') {
            relEl.parentNode?.removeChild(relEl);
            continue;
          }

          const resolvedOrigTarget = resolveTarget(origDir, rawTarget);
          const mappedDestTarget = await copyPartRecursive(resolvedOrigTarget);
          if (mappedDestTarget) {
            relEl.setAttribute('Target', relativePath(destDir, mappedDestTarget));
          } else {
            relEl.parentNode?.removeChild(relEl);
          }
        }

        mergedZip.file(getRelsPath(destPath), serializeXml(relsDoc));
      }

      return destPath;
    };

    for (const slide of selectedSlides) {
      processedSlides++;
      options.onProgress?.({
        stage: 'merging',
        currentDeck: deckIdx + 1,
        totalDecks: decks.length,
        currentSlide: processedSlides,
        totalSlides: totalSelectedSlides,
        message: `Merging ${deck.name} (slide ${slide.slideIndex})…`,
      });

      const newSlidePath = await copyPartRecursive(slide.origPath);
      if (newSlidePath) {
        copiedSlidePaths.push(newSlidePath);
      }
    }

    const endSlide = copiedSlidePaths.length;
    if (endSlide >= startSlide) {
      deckRanges.push({
        deckName: deck.name,
        startSlide,
        endSlide,
        slideCount: endSlide - startSlide + 1,
      });
    }
  }

  options.onProgress?.({
    stage: 'packaging',
    currentDeck: decks.length,
    totalDecks: decks.length,
    currentSlide: totalSelectedSlides,
    totalSlides: totalSelectedSlides,
    message: 'Assembling presentation index & packaging .pptx…',
  });

  // Base presentation skeleton from Deck 0
  const baseLoaded = loadedDecks[0];
  const baseZip = baseLoaded.zip;
  const baseCt = baseLoaded.ct;

  // Copy presentation-level auxiliary parts from Deck 0 (presProps, viewProps, tableStyles)
  const basePresRels = await readRels(baseZip, 'ppt/_rels/presentation.xml.rels');
  const preservedBaseRels: RelEntry[] = [];
  let nextPresRIdNum = 1;

  for (const rel of basePresRels) {
    if (
      rel.type === REL_TYPES.SLIDE ||
      rel.type === REL_TYPES.SLIDE_MASTER ||
      rel.type === REL_TYPES.NOTES_MASTER ||
      rel.type === REL_TYPES.THEME
    ) {
      continue;
    }

    if (rel.targetMode === 'External') {
      preservedBaseRels.push({ ...rel, id: `rId${nextPresRIdNum++}` });
      continue;
    }

    const origPart = resolveTarget('ppt', rel.target);
    const f = baseZip.file(origPart);
    if (!f) continue;

    const bytes = await f.async('uint8array');
    mergedZip.file(origPart, bytes);

    const ctOverride = baseCt.overrides.get(`/${origPart}`);
    if (ctOverride) {
      mergedOverrides.set(`/${origPart}`, ctOverride);
    }

    // Also copy its .rels if any (usually none for viewProps/presProps/tableStyles)
    const auxRelsPath = getRelsPath(origPart);
    const auxRels = baseZip.file(auxRelsPath);
    if (auxRels) {
      mergedZip.file(auxRelsPath, await auxRels.async('uint8array'));
    }

    preservedBaseRels.push({
      id: `rId${nextPresRIdNum++}`,
      type: rel.type,
      target: relativePath('ppt', origPart),
    });
  }

  // Build ppt/presentation.xml & ppt/_rels/presentation.xml.rels
  const basePresDoc = parseXml(await baseZip.file('ppt/presentation.xml')!.async('string'));
  const presRoot = basePresDoc.documentElement;

  // Update slide size if user selected a specific deck's dimensions
  const dimDeck =
    decks.find((d) => d.id === options.dimensionSourceDeckId) ?? decks[0];
  const sldSzEl = basePresDoc.getElementsByTagNameNS(NS.P, 'sldSz')[0];
  if (sldSzEl && dimDeck) {
    sldSzEl.setAttribute('cx', String(dimDeck.dimensions.cx));
    sldSzEl.setAttribute('cy', String(dimDeck.dimensions.cy));
    if (dimDeck.dimensions.type) {
      sldSzEl.setAttribute('type', dimDeck.dimensions.type);
    } else {
      sldSzEl.removeAttribute('type');
    }
  }

  // Remove custom shows & stale section lists referencing old slide IDs
  for (const cust of Array.from(basePresDoc.getElementsByTagNameNS(NS.P, 'custShowLst'))) {
    cust.parentNode?.removeChild(cust);
  }
  for (const secLst of Array.from(basePresDoc.getElementsByTagNameNS(NS.P14, 'sectionLst'))) {
    const extParent = secLst.parentNode;
    if (extParent && extParent.parentNode) {
      extParent.parentNode.removeChild(extParent);
    }
  }

  // Rebuild sldMasterIdLst
  let sldMasterIdLst = basePresDoc.getElementsByTagNameNS(NS.P, 'sldMasterIdLst')[0];
  if (!sldMasterIdLst) {
    sldMasterIdLst = basePresDoc.createElementNS(NS.P, 'p:sldMasterIdLst');
    presRoot.insertBefore(sldMasterIdLst, presRoot.firstChild);
  }
  while (sldMasterIdLst.firstChild) {
    sldMasterIdLst.removeChild(sldMasterIdLst.firstChild);
  }

  for (const masterPath of copiedSlideMasterPaths) {
    const rId = `rId${nextPresRIdNum++}`;
    preservedBaseRels.push({
      id: rId,
      type: REL_TYPES.SLIDE_MASTER,
      target: relativePath('ppt', masterPath),
    });

    const el = basePresDoc.createElementNS(NS.P, 'p:sldMasterId');
    el.setAttribute('id', String(nextMasterOrLayoutId++));
    el.setAttributeNS(NS.R, 'r:id', rId);
    sldMasterIdLst.appendChild(el);
  }

  // Rebuild notesMasterIdLst if any notesMasters exist
  let notesMasterIdLst = basePresDoc.getElementsByTagNameNS(NS.P, 'notesMasterIdLst')[0];
  if (copiedNotesMasterPaths.length > 0) {
    if (!notesMasterIdLst) {
      notesMasterIdLst = basePresDoc.createElementNS(NS.P, 'p:notesMasterIdLst');
      const insertAfter = sldMasterIdLst.nextSibling;
      presRoot.insertBefore(notesMasterIdLst, insertAfter);
    }
    while (notesMasterIdLst.firstChild) {
      notesMasterIdLst.removeChild(notesMasterIdLst.firstChild);
    }
    for (const nmPath of copiedNotesMasterPaths) {
      const rId = `rId${nextPresRIdNum++}`;
      preservedBaseRels.push({
        id: rId,
        type: REL_TYPES.NOTES_MASTER,
        target: relativePath('ppt', nmPath),
      });
      const el = basePresDoc.createElementNS(NS.P, 'p:notesMasterId');
      el.setAttributeNS(NS.R, 'r:id', rId);
      notesMasterIdLst.appendChild(el);
    }
  } else if (notesMasterIdLst) {
    notesMasterIdLst.parentNode?.removeChild(notesMasterIdLst);
  }

  // Rebuild sldIdLst in exact merged order
  let sldIdLst = basePresDoc.getElementsByTagNameNS(NS.P, 'sldIdLst')[0];
  if (!sldIdLst) {
    sldIdLst = basePresDoc.createElementNS(NS.P, 'p:sldIdLst');
    presRoot.appendChild(sldIdLst);
  }
  while (sldIdLst.firstChild) {
    sldIdLst.removeChild(sldIdLst.firstChild);
  }

  let nextSlideId = 256;
  for (const slidePath of copiedSlidePaths) {
    const rId = `rId${nextPresRIdNum++}`;
    preservedBaseRels.push({
      id: rId,
      type: REL_TYPES.SLIDE,
      target: relativePath('ppt', slidePath),
    });

    const el = basePresDoc.createElementNS(NS.P, 'p:sldId');
    el.setAttribute('id', String(nextSlideId++));
    el.setAttributeNS(NS.R, 'r:id', rId);
    sldIdLst.appendChild(el);
  }

  // Link primary theme from presentation.xml.rels
  if (firstThemePath) {
    preservedBaseRels.push({
      id: `rId${nextPresRIdNum++}`,
      type: REL_TYPES.THEME,
      target: relativePath('ppt', firstThemePath),
    });
  }

  // Write ppt/presentation.xml
  mergedZip.file('ppt/presentation.xml', serializeXml(basePresDoc));
  mergedOverrides.set(
    '/ppt/presentation.xml',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml'
  );

  // Write ppt/_rels/presentation.xml.rels
  const presRelsDoc = document.implementation.createDocument(NS.PKG_REL, 'Relationships', null);
  for (const rel of preservedBaseRels) {
    const relEl = presRelsDoc.createElementNS(NS.PKG_REL, 'Relationship');
    relEl.setAttribute('Id', rel.id);
    relEl.setAttribute('Type', rel.type);
    relEl.setAttribute('Target', rel.target);
    if (rel.targetMode) {
      relEl.setAttribute('TargetMode', rel.targetMode);
    }
    presRelsDoc.documentElement.appendChild(relEl);
  }
  mergedZip.file('ppt/_rels/presentation.xml.rels', serializeXml(presRelsDoc));

  // Build root _rels/.rels and docProps
  const rootRelsDoc = document.implementation.createDocument(NS.PKG_REL, 'Relationships', null);
  const presRootRel = rootRelsDoc.createElementNS(NS.PKG_REL, 'Relationship');
  presRootRel.setAttribute('Id', 'rId1');
  presRootRel.setAttribute('Type', REL_TYPES.OFFICE_DOC);
  presRootRel.setAttribute('Target', 'ppt/presentation.xml');
  rootRelsDoc.documentElement.appendChild(presRootRel);

  // Copy/create clean docProps/core.xml & docProps/app.xml
  const baseCore = baseZip.file('docProps/core.xml');
  if (baseCore) {
    mergedZip.file('docProps/core.xml', await baseCore.async('uint8array'));
    const coreCt = baseCt.overrides.get('/docProps/core.xml');
    if (coreCt) mergedOverrides.set('/docProps/core.xml', coreCt);

    const coreRel = rootRelsDoc.createElementNS(NS.PKG_REL, 'Relationship');
    coreRel.setAttribute('Id', 'rId2');
    coreRel.setAttribute(
      'Type',
      'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties'
    );
    coreRel.setAttribute('Target', 'docProps/core.xml');
    rootRelsDoc.documentElement.appendChild(coreRel);
  }

  const baseApp = baseZip.file('docProps/app.xml');
  if (baseApp) {
    try {
      const appDoc = parseXml(await baseApp.async('string'));
      const slidesEl = appDoc.getElementsByTagName('Slides')[0];
      if (slidesEl) slidesEl.textContent = String(copiedSlidePaths.length);
      // Remove stale TitlesOfParts / HeadingPairs so PowerPoint doesn't show mismatched slide titles
      for (const tag of ['TitlesOfParts', 'HeadingPairs']) {
        const el = appDoc.getElementsByTagName(tag)[0];
        if (el) el.parentNode?.removeChild(el);
      }
      mergedZip.file('docProps/app.xml', serializeXml(appDoc));
      const appCt = baseCt.overrides.get('/docProps/app.xml');
      if (appCt) mergedOverrides.set('/docProps/app.xml', appCt);

      const appRel = rootRelsDoc.createElementNS(NS.PKG_REL, 'Relationship');
      appRel.setAttribute('Id', 'rId3');
      appRel.setAttribute(
        'Type',
        'http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties'
      );
      appRel.setAttribute('Target', 'docProps/app.xml');
      rootRelsDoc.documentElement.appendChild(appRel);
    } catch {
      // Ignore optional app.xml
    }
  }

  mergedZip.file('_rels/.rels', serializeXml(rootRelsDoc));
  mergedZip.file('[Content_Types].xml', buildContentTypesXml(mergedDefaults, mergedOverrides));

  const blob = await mergedZip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const cleanName = options.outputFilename.trim() || 'merged-presentation';
  const filename = cleanName.toLowerCase().endsWith('.pptx') ? cleanName : `${cleanName}.pptx`;

  options.onProgress?.({
    stage: 'complete',
    currentDeck: loadedDecks.length,
    totalDecks: decks.length,
    currentSlide: totalSelectedSlides,
    totalSlides: totalSelectedSlides,
    message: `Merged ${copiedSlidePaths.length} slides across ${deckRanges.length} decks.`,
  });

  return {
    blob,
    filename,
    totalSlides: copiedSlidePaths.length,
    totalDecks: deckRanges.length,
    size: blob.size,
    deckRanges,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
