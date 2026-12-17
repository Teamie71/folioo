export type RichTextAnnotationType = 'reduce' | 'emphasize';

export interface RichTextAnnotation {
  /** 원문 텍스트에서 강조할 구절 */
  text: string;
  /** reduce: 축소·제외(errorLight), emphasize: 구체화·강조(successLight) */
  type: RichTextAnnotationType;
}

interface HastText {
  type: 'text';
  value: string;
}

interface HastElement {
  type: 'element';
  tagName: string;
  properties?: Record<string, unknown>;
  children: HastNode[];
}

interface HastRoot {
  type: 'root';
  children: HastNode[];
}

type HastNode = HastText | HastElement | { type: string; children?: HastNode[] };

const SKIP_TAGS = new Set(['code', 'pre', 'mark', 'script', 'style']);
const BLOCK_TAGS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'dd',
  'details',
  'div',
  'dl',
  'dt',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'li',
  'main',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
  'ul',
]);

interface TextSegment {
  node: HastText;
  parent: HastElement | HastRoot;
  start: number;
  end: number;
}

interface MatchInterval {
  id: number;
  start: number;
  end: number;
  type: RichTextAnnotationType;
}

function isElement(node: HastNode): node is HastElement {
  return node.type === 'element' && typeof (node as HastElement).tagName === 'string';
}

function isText(node: HastNode): node is HastText {
  return node.type === 'text' && typeof (node as HastText).value === 'string';
}

function normalizeAnnotations(
  annotations: readonly RichTextAnnotation[] | undefined,
): RichTextAnnotation[] {
  if (!annotations || annotations.length === 0) return [];
  const seen = new Set<string>();
  const normalized: RichTextAnnotation[] = [];

  for (const item of annotations) {
    const trimmed = item.text.trim();
    if (!trimmed) continue;
    const key = `${item.type}::${trimmed}`;
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push({ text: trimmed, type: item.type });
  }

  // 긴 구절을 먼저 매칭해 짧은 부분 문자열과의 충돌·부분 치환을 방지한다.
  return normalized.sort((a, b) => b.text.length - a.text.length);
}

function findMatches(
  combined: string,
  annotations: readonly RichTextAnnotation[],
  inListItem: boolean,
): MatchInterval[] {
  const accepted: MatchInterval[] = [];
  let nextId = 1;

  for (const annotation of annotations) {
    const candidates = [annotation.text];
    if (inListItem) {
      const stripped = annotation.text.replace(/^[-*•]\s+/, '');
      if (stripped && stripped !== annotation.text) {
        candidates.push(stripped);
      }
    }

    for (const needle of candidates) {
      let matchedAny = false;
      let cursor = 0;

      while (cursor < combined.length) {
        const idx = combined.indexOf(needle, cursor);
        if (idx === -1) break;
        const end = idx + needle.length;
        const overlaps = accepted.some((r) => idx < r.end && end > r.start);

        if (!overlaps) {
          accepted.push({ id: nextId++, start: idx, end, type: annotation.type });
          matchedAny = true;
          cursor = end;
        } else {
          cursor = idx + 1;
        }
      }

      if (matchedAny) break;
    }
  }

  return accepted.sort((a, b) => a.start - b.start);
}

function applyMatchesToSegments(
  segments: readonly TextSegment[],
  matches: readonly MatchInterval[],
): void {
  if (matches.length === 0 || segments.length === 0) return;

  // 같은 parent 안에서 인덱스가 어긋나지 않도록 역순으로 교체한다.
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const seg = segments[i];
    if (!seg) continue;

    const overlapping = matches.filter((m) => m.start < seg.end && m.end > seg.start);
    if (overlapping.length === 0) continue;

    const text = seg.node.value;
    const replacement: HastNode[] = [];
    let localCursor = 0;

    for (const m of overlapping) {
      const sliceStart = Math.max(0, m.start - seg.start);
      const sliceEnd = Math.min(text.length, m.end - seg.start);

      if (sliceStart > localCursor) {
        replacement.push({ type: 'text', value: text.slice(localCursor, sliceStart) });
      }

      if (sliceEnd > sliceStart) {
        const isFirstSlice = m.start >= seg.start && m.start < seg.end;

        const markChildren: HastNode[] = [];
        if (isFirstSlice) {
          markChildren.push({
            type: 'element',
            tagName: 'span',
            properties: { dataAnnotationLabel: 'true' },
            children: [
              {
                type: 'text',
                value: m.type === 'reduce' ? '축소·제외 제안: ' : '구체화·강조 제안: ',
              },
            ],
          });
        }
        markChildren.push({ type: 'text', value: text.slice(sliceStart, sliceEnd) });

        replacement.push({
          type: 'element',
          tagName: 'mark',
          properties: { dataAnnotation: m.type },
          children: markChildren,
        });
      }

      localCursor = sliceEnd;
    }

    if (localCursor < text.length) {
      replacement.push({ type: 'text', value: text.slice(localCursor) });
    }

    const idx = seg.parent.children.indexOf(seg.node);
    if (idx !== -1) {
      seg.parent.children.splice(idx, 1, ...replacement);
    }
  }
}

interface SegmentRunBuilder {
  segments: TextSegment[];
  offset: number;
}

function collectInlineSegmentRuns(
  parent: HastElement | HastRoot,
  nodes: readonly HastNode[],
  runs: TextSegment[][],
  builder: SegmentRunBuilder,
): void {
  const splitRun = () => {
    if (builder.segments.length > 0) {
      runs.push(builder.segments);
      builder.segments = [];
      builder.offset = 0;
    }
  };

  for (const child of nodes) {
    if (isText(child)) {
      const start = builder.offset;
      const end = start + child.value.length;
      builder.offset = end;
      builder.segments.push({ node: child, parent, start, end });
    } else if (isElement(child)) {
      if (SKIP_TAGS.has(child.tagName) || BLOCK_TAGS.has(child.tagName)) {
        splitRun();
        continue;
      }
      collectInlineSegmentRuns(child, child.children, runs, builder);
    }
  }
}

function highlightInlineRun(
  container: HastElement | HastRoot,
  runNodes: HastNode[],
  annotations: readonly RichTextAnnotation[],
  inListItem: boolean,
): void {
  const runs: TextSegment[][] = [];
  const builder: SegmentRunBuilder = { segments: [], offset: 0 };

  collectInlineSegmentRuns(container, runNodes, runs, builder);
  if (builder.segments.length > 0) {
    runs.push(builder.segments);
  }

  // 같은 parent 안에서 인덱스가 어긋나지 않도록 역순으로 적용한다.
  for (let r = runs.length - 1; r >= 0; r -= 1) {
    const segments = runs[r];
    if (!segments || segments.length === 0) continue;
    const combined = segments.map((s) => s.node.value).join('');
    const matches = findMatches(combined, annotations, inListItem);
    applyMatchesToSegments(segments, matches);
  }
}

function walkContainer(
  container: HastElement | HastRoot,
  annotations: readonly RichTextAnnotation[],
  inListItem: boolean,
): void {
  const snapshot = [...container.children];
  let inlineRun: HastNode[] = [];

  const flushRun = () => {
    if (inlineRun.length === 0) return;
    highlightInlineRun(container, inlineRun, annotations, inListItem);
    inlineRun = [];
  };

  for (const child of snapshot) {
    if (isElement(child) && BLOCK_TAGS.has(child.tagName)) {
      flushRun();
      if (!SKIP_TAGS.has(child.tagName)) {
        walkContainer(child, annotations, child.tagName === 'li' || inListItem);
      }
    } else if (isElement(child) && SKIP_TAGS.has(child.tagName)) {
      flushRun();
    } else {
      inlineRun.push(child);
    }
  }

  flushRun();
}

/**
 * 임의 HTML(rehype-raw) 없이 파싱된 HAST 텍스트 노드를 순회하며
 * `<mark data-annotation="reduce|emphasize">` 노드를 안전하게 삽입하는 rehype 플러그인.
 */
export function createRehypeHighlightAnnotations(
  annotations: readonly RichTextAnnotation[] | undefined,
) {
  const normalized = normalizeAnnotations(annotations);

  return function rehypeHighlightAnnotations() {
    return (tree: HastRoot) => {
      if (normalized.length === 0) return;
      walkContainer(tree, normalized, false);
    };
  };
}
