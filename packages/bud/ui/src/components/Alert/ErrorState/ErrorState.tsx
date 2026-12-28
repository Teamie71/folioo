import { ErrorIcon, MainLogoSymbolIcon } from '@bud-design/icons';
import type { HTMLAttributes, ReactNode, Ref } from 'react';
import { cx } from '../../../utils/cx';
import * as styles from './ErrorState.css';

export type ErrorStateAppearance = 'section' | 'chat' | 'page';
export type ErrorStateSectionSize = 's' | 'm';
export type ErrorStateAlign = 'center' | 'start';
export type ErrorStateLayout = 'desktop' | 'mobile';

type ErrorStateOwnProps = {
  /** 무엇을 완료하지 못했는지 적는다. `\n`은 줄바꿈으로 보인다. */
  message: ReactNode;
  /** 추가 안내 문구나 문의 링크. 내부 `<a>`는 `color/text/link` 밑줄 스타일이 자동 적용된다. */
  description?: ReactNode;
  /**
   * 시각 요소.
   * - `appearance="page"`에서 생략(`undefined`)하면 `MainLogoSymbolIcon`(PC 150px · 모바일 80px, opacity 0.2)을 상단에 기본 표시한다.
   * - `appearance="chat"` + `align="center"`에서 생략(`undefined`)하면 `ErrorIcon`(24px, `color/icon/primary`)을 문구 왼쪽에 인라인 기본 표시한다.
   * 숨기려면 `visual={null}`을 넘긴다.
   */
  visual?: ReactNode;
  /** 복구 행동. 기존 `ActionButton` 조합을 넘기면 `spacing/xs` 간격으로 배치된다. */
  actions?: ReactNode;
  /** 재시도 중 상태. 컨테이너에 `aria-busy`를 반영한다. 중복 클릭 방지는 `ActionButton`의 `loading`과 함께 사용한다. @default false */
  retrying?: boolean;
  /** 재시도까지 실패했을 때 액션 아래에 `role="alert"`로 추가 안내한다. */
  retryError?: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

type ErrorStateVariantProps =
  | {
      /** 화면 안의 실패 영역(Section) · 기본값 (`color/text/secondary`, 간격 `spacing/xl`) */
      appearance?: 'section';
      /**
       * Section 글자 크기.
       * - `'s'`: 작은 실패 영역 (`caption1/regular`, PDF 추출 · 기업 분석 · 추천 조회)
       * - `'m'`: 큰 실패 영역 (`header/h5` + `body2/regular`, 첨삭 생성 실패)
       * @default 's'
       */
      size?: ErrorStateSectionSize;
      /** 가로 정렬. @default 'center' */
      align?: ErrorStateAlign;
      /**
       * 액션 영역 가로 정렬. 생략하면 `align`을 따른다.
       * PDF 추출 · 기업 분석처럼 문구는 좌측 정렬하고 `다시 시도하기`만 가운데 둘 때 `'center'`를 사용한다.
       */
      actionAlign?: ErrorStateAlign;
      layout?: never;
    }
  | {
      /**
       * 에이전트 패널 안의 실패(Chat · `color/text/default`).
       * - `align="start"`(기본): 대화 내 응답 실패 (`body2/regular`, 간격 `spacing/xs`)
       * - `align="center"`: 채팅 · 리스트 조회 실패 (인라인 `ErrorIcon` 24px + `body2/semibold`, 간격 `spacing/sm`)
       */
      appearance: 'chat';
      size?: never;
      /** 가로 정렬. `'start'`는 대화 내 응답 실패, `'center'`는 패널 중앙 조회 실패. @default 'start' */
      align?: ErrorStateAlign;
      actionAlign?: never;
      layout?: never;
    }
  | {
      /** 전체 화면 오류 · 페이지 없음(Page · `color/bg/default`, `color/text/default`) */
      appearance: 'page';
      /** Page 규격. PC는 `display` + `body1/regular`, 모바일은 `header/h4` + `caption1/regular`. @default 'desktop' */
      layout?: ErrorStateLayout;
      size?: never;
      align?: never;
      actionAlign?: never;
    };

type OwnKeys =
  | keyof ErrorStateOwnProps
  | 'appearance'
  | 'size'
  | 'align'
  | 'actionAlign'
  | 'layout'
  | 'children';

export type ErrorStateProps = ErrorStateOwnProps &
  ErrorStateVariantProps &
  Omit<HTMLAttributes<HTMLDivElement>, OwnKeys>;

const hasRenderable = (node: ReactNode) =>
  node !== undefined && node !== null && typeof node !== 'boolean';

/**
 * 콘텐츠를 불러오거나 작업을 완료하지 못했을 때, 실패한 대상과 가능한 다음 행동을 보여준다.
 * 조회가 성공했는데 비어 있는 경우는 `EmptyState`, 불러오는 중에는 `Spinner`를 사용한다.
 */
export function ErrorState(props: ErrorStateProps) {
  const {
    appearance = 'section',
    size: sizeProp,
    align: alignProp,
    actionAlign: actionAlignProp,
    layout: layoutProp,
    visual,
    message,
    description,
    actions,
    retrying = false,
    retryError,
    className,
    ref,
    ...rest
  } = props;

  const isPage = appearance === 'page';
  const isChat = appearance === 'chat';
  const layout: ErrorStateLayout = isPage ? (layoutProp ?? 'desktop') : 'desktop';
  const size: ErrorStateSectionSize = appearance === 'section' ? (sizeProp ?? 's') : 's';
  const align: ErrorStateAlign = isPage
    ? 'center'
    : isChat
      ? (alignProp ?? 'start')
      : (alignProp ?? 'center');
  const isChatCenter = isChat && align === 'center';
  const resolvedActionAlign: ErrorStateAlign = isPage
    ? 'center'
    : isChat
      ? align
      : (actionAlignProp ?? align);
  const resolvedTone = isPage || isChat ? 'default' : 'secondary';

  const rootStyle = isPage
    ? layout === 'mobile'
      ? styles.root.pageMobile
      : styles.root.pageDesktop
    : isChatCenter
      ? styles.root.chatCenter
      : isChat
        ? styles.root.chat
        : align === 'start'
          ? styles.root.sectionStart
          : styles.root.sectionCenter;

  const messageStyle = isPage
    ? layout === 'mobile'
      ? styles.message.pageMobile
      : styles.message.pageDesktop
    : isChatCenter
      ? styles.message.chatCenter
      : isChat
        ? styles.message.chat
        : size === 'm'
          ? styles.message.sectionM
          : styles.message.sectionS;

  const descriptionStyle = isPage
    ? layout === 'mobile'
      ? styles.description.pageMobile
      : styles.description.pageDesktop
    : isChat
      ? styles.description.chat
      : size === 'm'
        ? styles.description.sectionM
        : styles.description.sectionS;

  const resolvedVisual =
    visual !== undefined ? (
      visual
    ) : isPage ? (
      <span className={styles.defaultLogo[layout]} aria-hidden="true">
        <MainLogoSymbolIcon color="primary" width="100%" height="100%" focusable={false} />
      </span>
    ) : isChatCenter ? (
      <span className={styles.defaultChatIcon} aria-hidden="true">
        <ErrorIcon color="primary" width="100%" height="100%" focusable={false} />
      </span>
    ) : null;

  const showVisual = hasRenderable(resolvedVisual);
  const showDescription = hasRenderable(description);
  const showActions = hasRenderable(actions);
  const showRetryError = hasRenderable(retryError);
  const showActionArea = showActions || showRetryError;

  const messageClass = cx(messageStyle, styles.tone[resolvedTone]);
  const descriptionClass = cx(descriptionStyle, styles.tone[resolvedTone]);

  return (
    <div {...rest} ref={ref} aria-busy={retrying || undefined} className={cx(rootStyle, className)}>
      {showVisual && !isChatCenter && <div className={styles.visual}>{resolvedVisual}</div>}

      {isPage ? (
        <>
          <h1 className={messageClass}>{message}</h1>
          {showDescription && <div className={descriptionClass}>{description}</div>}
        </>
      ) : isChatCenter ? (
        <div className={styles.sectionTextGroup.center}>
          <div className={styles.inlineHeader}>
            {showVisual && <div className={styles.visual}>{resolvedVisual}</div>}
            <p className={messageClass}>{message}</p>
          </div>
          {showDescription && <div className={descriptionClass}>{description}</div>}
        </div>
      ) : (
        <div className={styles.sectionTextGroup[align]}>
          <p className={messageClass}>{message}</p>
          {showDescription && <div className={descriptionClass}>{description}</div>}
        </div>
      )}

      {showActionArea && (
        <div className={styles.actionArea[resolvedActionAlign]}>
          {showActions && <div className={styles.actions[resolvedActionAlign]}>{actions}</div>}
          {showRetryError && (
            <p role="alert" className={styles.retryError}>
              {retryError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
