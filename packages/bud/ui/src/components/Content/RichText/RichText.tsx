import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  createElement,
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';

import { cx } from '../../../utils/cx';
import {
  createRehypeHighlightAnnotations,
  type RichTextAnnotation,
} from './rehypeHighlightAnnotations';
import * as styles from './RichText.css';

interface HastNodeLike {
  type: string;
  properties?: Record<string, unknown>;
  children?: HastNodeLike[];
}

function createRehypeScopeFootnotes(prefix: string) {
  const scopedLabelId = `${prefix}footnote-label`;

  const visit = (node: HastNodeLike) => {
    if (node.type === 'element' && node.properties) {
      if (node.properties.id === 'footnote-label') {
        node.properties.id = scopedLabelId;
      }
      const describedBy = node.properties.ariaDescribedBy;
      if (Array.isArray(describedBy)) {
        node.properties.ariaDescribedBy = describedBy.map((item) =>
          item === 'footnote-label' ? scopedLabelId : item,
        );
      } else if (describedBy === 'footnote-label') {
        node.properties.ariaDescribedBy = scopedLabelId;
      }
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        visit(child);
      }
    }
  };

  return function rehypeScopeFootnotes() {
    return (tree: HastNodeLike) => {
      visit(tree);
    };
  };
}

export type { RichTextAnnotation, RichTextAnnotationType } from './rehypeHighlightAnnotations';

export type RichTextHeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface RichTextProps {
  /** 렌더링할 Markdown 문자열. GFM과 단일 줄바꿈을 지원하며 임의 HTML은 허용하지 않는다. */
  markdown: string;
  /**
   * 문서 계층에 맞춘 Markdown `#` 제목의 시작 시맨틱 레벨 (기본 2 → `<h2>`~`<h6>`).
   * 시각 스타일은 `header.h1 · header.h3 · header.h4 · body2.bold` 4단계를 유지한다.
   */
  headingLevel?: RichTextHeadingLevel;
  /** 첨삭 활동 상세 등에서 파싱된 텍스트 노드에 적용할 축소·강조 범위 목록 */
  annotations?: readonly RichTextAnnotation[];
  className?: string;
  style?: CSSProperties;
}

const REMARK_PLUGINS = [remarkGfm, remarkBreaks];
const HIGHLIGHT_EXIT_DURATION_MS = 150;

type AnnotationPhase = 'entering' | 'exiting';

function serializeAnnotations(annotations: readonly RichTextAnnotation[] | undefined): string {
  if (!annotations || annotations.length === 0) return '';
  return annotations
    .map((item) => `${item.type}:${item.text.trim()}`)
    .filter((entry) => !entry.endsWith(':'))
    .join('\u0000');
}

function prefersReducedMotionNow(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function headingTag(baseLevel: RichTextHeadingLevel, markdownLevel: number) {
  const clamped = Math.min(6, baseLevel + markdownLevel - 1);
  return `h${clamped}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
}

function isExternalHref(href: string | undefined): boolean {
  return typeof href === 'string' && /^https?:\/\//i.test(href);
}

function RichTextBase({
  markdown,
  headingLevel = 2,
  annotations,
  className,
  style,
}: RichTextProps) {
  const rawInstanceId = useId();
  const clobberPrefix = useMemo(
    () => `bud-rt-${rawInstanceId.replace(/[^a-zA-Z0-9_-]/g, '')}-`,
    [rawInstanceId],
  );
  const remarkRehypeOptions = useMemo(() => ({ clobberPrefix }), [clobberPrefix]);

  const incomingKey = useMemo(() => serializeAnnotations(annotations), [annotations]);
  const [displayedAnnotations, setDisplayedAnnotations] = useState<
    readonly RichTextAnnotation[] | undefined
  >(annotations);
  const [annotationPhase, setAnnotationPhase] = useState<AnnotationPhase>('entering');
  const latestAnnotationsRef = useRef(annotations);
  const displayedKeyRef = useRef(incomingKey);
  const prevMarkdownRef = useRef(markdown);
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    latestAnnotationsRef.current = annotations;
  }, [annotations]);

  useEffect(() => {
    const clearExitTimer = () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };

    const nextAnnotations = latestAnnotationsRef.current;
    const markdownChanged = prevMarkdownRef.current !== markdown;
    prevMarkdownRef.current = markdown;

    if (markdownChanged) {
      clearExitTimer();
      displayedKeyRef.current = incomingKey;
      setDisplayedAnnotations(nextAnnotations);
      setAnnotationPhase('entering');
      return clearExitTimer;
    }

    // 동일한 강조 집합으로 되돌아왔거나 변화가 없으면 페이드아웃을 취소하고 채움 상태를 유지한다.
    if (incomingKey === displayedKeyRef.current) {
      clearExitTimer();
      setAnnotationPhase('entering');
      return clearExitTimer;
    }

    // 기존 강조가 없거나 모션 줄이기 환경에서는 지연 없이 즉시 새 강조로 전환한다.
    if (!displayedKeyRef.current || prefersReducedMotionNow()) {
      clearExitTimer();
      displayedKeyRef.current = incomingKey;
      setDisplayedAnnotations(nextAnnotations);
      setAnnotationPhase('entering');
      return clearExitTimer;
    }

    // 기존 강조를 한 번에 150ms 페이드아웃한 뒤 새 강조를 왼쪽→오른쪽으로 채운다.
    clearExitTimer();
    setAnnotationPhase('exiting');
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      displayedKeyRef.current = incomingKey;
      setDisplayedAnnotations(latestAnnotationsRef.current);
      setAnnotationPhase('entering');
    }, HIGHLIGHT_EXIT_DURATION_MS);

    return clearExitTimer;
  }, [incomingKey, markdown]);

  const rehypePlugins = useMemo(
    () =>
      displayedAnnotations && displayedAnnotations.length > 0
        ? [
            createRehypeScopeFootnotes(clobberPrefix),
            createRehypeHighlightAnnotations(displayedAnnotations),
          ]
        : [createRehypeScopeFootnotes(clobberPrefix)],
    [displayedAnnotations, clobberPrefix],
  );

  const components = useMemo<Components>(() => {
    const makeHeading = (markdownLevel: number, headingClassName: string) => {
      const Tag = headingTag(headingLevel, markdownLevel);
      return function RichTextHeading({
        children,
        className: elementClassName,
        node: _node,
        ...rest
      }: ComponentPropsWithoutRef<'h1'> & { node?: unknown }) {
        void _node;
        return createElement(
          Tag,
          { ...rest, className: cx(headingClassName, elementClassName) },
          children,
        );
      };
    };

    return {
      h1: makeHeading(1, styles.heading1),
      h2: makeHeading(2, styles.heading2),
      h3: makeHeading(3, styles.heading3),
      h4: makeHeading(4, styles.headingSub),
      h5: makeHeading(5, styles.headingSub),
      h6: makeHeading(6, styles.headingSub),
      a: ({ href, children, node: _node, ...rest }) => {
        void _node;
        const external = isExternalHref(href);
        return (
          <a
            {...rest}
            href={href}
            target={external ? '_blank' : undefined}
            rel={external ? 'noopener noreferrer' : undefined}
          >
            {children}
          </a>
        );
      },
      table: ({ children, node: _node, ...rest }) => {
        void _node;
        return (
          <div className={styles.tableWrapper} role="region" aria-label="표" tabIndex={0}>
            <table {...rest}>{children}</table>
          </div>
        );
      },
      th: ({ className: cellClassName, node: _node, ...rest }) => {
        void _node;
        return <th {...rest} className={cx(styles.tableHeaderCell, cellClassName)} />;
      },
      td: ({ className: cellClassName, node: _node, ...rest }) => {
        void _node;
        return <td {...rest} className={cx(styles.tableCell, cellClassName)} />;
      },
      pre: ({ children, node: _node, ...rest }) => {
        void _node;
        return (
          <pre {...rest} tabIndex={0}>
            {children}
          </pre>
        );
      },
      input: ({ type, checked, node: _node, ...rest }) => {
        void _node;
        if (type === 'checkbox') {
          return (
            <input
              {...rest}
              type="checkbox"
              checked={Boolean(checked)}
              disabled
              readOnly
              aria-label={checked ? '완료된 항목' : '미완료 항목'}
            />
          );
        }
        return <input {...rest} type={type} />;
      },
    };
  }, [headingLevel]);

  const hasDisplayedAnnotations = Boolean(displayedAnnotations && displayedAnnotations.length > 0);

  return (
    <div
      className={cx(styles.root, className)}
      style={style}
      data-annotation-phase={hasDisplayedAnnotations ? annotationPhase : undefined}
    >
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        remarkRehypeOptions={remarkRehypeOptions}
        rehypePlugins={rehypePlugins}
        components={components}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}

export const RichText = memo(RichTextBase);
RichText.displayName = 'RichText';
