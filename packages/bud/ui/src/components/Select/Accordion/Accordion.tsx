import {
  ChevronDownIcon,
  ChevronDownSmallIcon,
  ChevronRightIcon,
} from '@bud-design/icons';
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from '../../../utils/cx';
import * as styles from './Accordion.css';

export type AccordionAppearance = 'plain' | 'faq' | 'resultCard';
export type AccordionPlainLayout = 'default' | 'terms' | 'activity' | 'inline';

export type AccordionItem<Value extends string = string> = {
  /** 항목을 구분하는 고유 값이다. 순서가 바뀌어도 같은 값을 유지한다. */
  value: Value;
  /** 버튼이나 링크가 없는 텍스트 또는 인라인 콘텐츠를 넣는다. */
  title: ReactNode;
  content: ReactNode;
  /** 제목 앞의 장식 요소다. 조작은 headerAction에 둔다. */
  leading?: ReactNode;
  metadata?: ReactNode;
  /** 펼침과 독립적인 체크박스, 편집, 더보기 등을 넣는다. */
  headerAction?: ReactNode;
  /** 약관에서 제목을 동의 컨트롤과 연결한다. 이때 본문은 화살표로만 펼친다. */
  renderTermsLabel?: (label: ReactNode) => ReactNode;
  /** 이 항목의 펼침 버튼을 비활성화한다. */
  disabled?: boolean;
};

type AccordionMode<Value extends string> =
  | {
      mode?: 'single';
      value?: NoInfer<Value> | null;
      defaultValue?: NoInfer<Value> | null;
      onValueChange?: (value: NoInfer<Value> | null) => void;
    }
  | {
      mode: 'multiple';
      value?: readonly NoInfer<Value>[];
      defaultValue?: readonly NoInfer<Value>[];
      onValueChange?: (value: NoInfer<Value>[]) => void;
    };

type AccordionLayout =
  | { appearance?: 'plain'; plainLayout?: AccordionPlainLayout }
  | { appearance: 'faq' | 'resultCard'; plainLayout?: never };

export type AccordionProps<Value extends string = string> = AccordionMode<Value> &
  AccordionLayout & {
    items: readonly AccordionItem<Value>[];
    /** 문서의 제목 계층에 맞춘다. */
    headingLevel?: 2 | 3 | 4 | 5 | 6;
    className?: string;
  };

function AccordionRow<Value extends string>({
  item,
  plainLayout,
  headingLevel,
  expanded,
  onToggle,
}: {
  item: AccordionItem<Value>;
  plainLayout: AccordionPlainLayout;
  headingLevel: NonNullable<AccordionProps['headingLevel']>;
  expanded: boolean;
  onToggle: () => void;
}) {
  const panelId = useId();
  const labelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const Heading = `h${headingLevel}` as const;
  const renderTermsLabel = plainLayout === 'terms' ? item.renderTermsLabel : undefined;
  const label = (
    <span className={styles.label}>
      <span>{item.title}</span>
      {item.metadata != null && <span className={styles.metadata}>{item.metadata}</span>}
    </span>
  );
  const leading = item.leading != null && (
    <span className={styles.leading} aria-hidden="true">
      {item.leading}
    </span>
  );
  const headerAction = item.headerAction != null && (
    <div className={styles.headerAction}>{item.headerAction}</div>
  );

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!expanded && panel?.contains(panel.ownerDocument.activeElement)) {
      triggerRef.current?.focus();
    }
  }, [expanded]);

  return (
    <div className={styles.item} data-open={expanded ? '' : undefined}>
      <div className={styles.header}>
        {plainLayout === 'terms' && headerAction}
        {renderTermsLabel?.(label)}
        <Heading className={cx(styles.heading, renderTermsLabel && styles.termsHeading)}>
          <button
            ref={triggerRef}
            type="button"
            className={cx(styles.trigger, renderTermsLabel && styles.termsTrigger)}
            aria-labelledby={renderTermsLabel ? labelId : undefined}
            aria-expanded={expanded}
            aria-controls={panelId}
            disabled={item.disabled}
            onClick={onToggle}
          >
            {plainLayout === 'activity' && (
              <ChevronDownSmallIcon className={styles.chevron} aria-hidden="true" />
            )}
            {renderTermsLabel ? (
              <span id={labelId} hidden>
                {item.title}
                {item.metadata != null && <> {item.metadata}</>}
              </span>
            ) : (
              <>
                {leading}
                {label}
              </>
            )}
            {plainLayout === 'inline' && (
              <ChevronRightIcon className={styles.chevron} aria-hidden="true" />
            )}
            {plainLayout !== 'activity' && plainLayout !== 'inline' && (
              <ChevronDownIcon className={styles.chevron} aria-hidden="true" />
            )}
          </button>
        </Heading>
        {plainLayout !== 'terms' && headerAction}
      </div>
      <div ref={panelRef} id={panelId} className={styles.panel} inert={!expanded}>
        <div className={styles.clip}>
          <div className={styles.content}>{item.content}</div>
        </div>
      </div>
    </div>
  );
}

function initialValues<Value extends string>(props: AccordionProps<Value>): readonly Value[] {
  if (props.mode === 'multiple') return props.defaultValue ?? [];
  return props.defaultValue == null ? [] : [props.defaultValue];
}

export function Accordion<Value extends string>(props: AccordionProps<Value>) {
  const {
    items,
    appearance = 'plain',
    plainLayout = 'default',
    headingLevel = 3,
    className,
  } = props;
  const [internalValues, setInternalValues] = useState(() => initialValues(props));
  const requestedValues =
    props.value === undefined
      ? internalValues
      : props.mode === 'multiple'
        ? props.value
        : props.value === null
          ? []
          : [props.value];
  const availableValues = new Set(items.map(({ value }) => value));
  const openValues = requestedValues.filter((value) => availableValues.has(value));

  // 비제어 상태에서 삭제한 항목은 같은 값으로 다시 추가해도 이전 펼침 상태를 복원하지 않는다.
  if (props.value === undefined && openValues.length !== internalValues.length) {
    setInternalValues(openValues);
  }

  function toggle(value: Value) {
    const wasOpen = openValues.includes(value);

    if (props.mode === 'multiple') {
      const next = wasOpen ? openValues.filter((key) => key !== value) : [...openValues, value];
      if (props.value === undefined) setInternalValues(next);
      props.onValueChange?.(next);
      return;
    }

    const next = wasOpen ? null : value;
    if (props.value === undefined) setInternalValues(next === null ? [] : [next]);
    props.onValueChange?.(next);
  }

  return (
    <div
      className={cx(
        styles.root,
        styles.appearance[appearance],
        styles.plainLayout[plainLayout],
        className,
      )}
    >
      {items.map((item) => (
        <AccordionRow
          key={item.value}
          item={item}
          expanded={openValues.includes(item.value)}
          plainLayout={plainLayout}
          headingLevel={headingLevel}
          onToggle={() => toggle(item.value)}
        />
      ))}
    </div>
  );
}
