import { PauseIcon, PlayIcon } from '@bud-design/icons';
import {
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';

import { cx } from '../../../utils/cx';
import * as motionStyles from './Interaction/VideoPlaybackMotion.css';
import * as styles from './Video.css';

export type VideoFrame = 'plain' | 'rounded' | 'outlined';
export type VideoFit = 'cover' | 'contain';
export type VideoState = 'playing' | 'paused' | 'no-source' | 'fallback';

export interface VideoFallbackImage {
  src: string;
  alt?: string;
}

export interface VideoProps {
  /** 영상 소스 URL. 비어 있으면 No source 상태로 표시한다. */
  src?: string;
  /** 영상 영역 외형. 상위 FeatureMedia가 모서리를 담당하면 plain을 사용한다. */
  frame?: VideoFrame;
  /** 영상·포스터·정지 이미지·대체 이미지의 잘림 규칙 */
  fit?: VideoFit;
  /** 첫 영상 프레임이 표시되기 전에 보여줄 포스터 이미지 URL */
  poster?: string;
  /** 모션 줄이기(prefers-reduced-motion) 환경에서 표시할 정지 이미지 URL (미지정 시 poster 재사용) */
  staticImage?: string;
  /** 정지 이미지 대체 텍스트 */
  staticImageAlt?: string;
  /** 소스 없음·로드 실패·자동 재생 거부 시 표시할 대체 이미지 */
  fallbackImage?: VideoFallbackImage;
  /** 대체 이미지가 없을 때 표시할 대체 문구/콘텐츠 */
  fallback?: ReactNode;
  /** 중앙 재생·일시정지 조작 제공 여부 (기본 false) */
  showPlaybackControl?: boolean;
  /** 시안·스토리 검증용 상태 지정. 미지정 시 실제 재생 상태를 추적한다. */
  state?: VideoState;
  autoPlay?: boolean;
  muted?: boolean;
  loop?: boolean;
  playsInline?: boolean;
  preload?: 'none' | 'metadata' | 'auto';
  /** 장식용 영상 여부. true이면 접근성 트리에서 숨긴다. */
  decorative?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  /** 영상 표시 비율 (예: '16 / 9') */
  aspectRatio?: CSSProperties['aspectRatio'];
  /** 영상 로드 실패 콜백 */
  onError?: () => void;
  /** 자동 재생 거부 콜백 */
  onAutoPlayBlocked?: () => void;
  /** 자동 재생 거부 시 컴포넌트 내부를 fallback 상태로 전환할지 여부 */
  fallbackOnAutoPlayBlocked?: boolean;
  /** 재생 상태 변경 콜백 */
  onPlayingChange?: (playing: boolean) => void;
  className?: string;
  style?: CSSProperties;
}

const DEFAULT_FALLBACK_TEXT = '영상을 불러오지 못했어요.';
const PRESS_RELEASE_DELAY_MS = 70;
const RIPPLE_TOGGLE_DELAY_MS = 260;

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

function usePrefersReducedMotion(): boolean | undefined {
  const [reduced, setReduced] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      setReduced(false);
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mediaQuery.matches);
    update();
    mediaQuery.addEventListener('change', update);
    return () => mediaQuery.removeEventListener('change', update);
  }, []);

  return reduced;
}

export function Video({
  src,
  frame = 'plain',
  fit = 'cover',
  poster,
  staticImage,
  staticImageAlt = '',
  fallbackImage,
  fallback = DEFAULT_FALLBACK_TEXT,
  showPlaybackControl = false,
  state,
  autoPlay = false,
  muted = true,
  loop = false,
  playsInline = true,
  preload = 'metadata',
  decorative = false,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  aspectRatio,
  onError,
  onAutoPlayBlocked,
  fallbackOnAutoPlayBlocked = false,
  onPlayingChange,
  className,
  style,
}: VideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const pressTimerRef = useRef<number | null>(null);
  const toggleTimerRef = useRef<number | null>(null);
  const onAutoPlayBlockedRef = useRef(onAutoPlayBlocked);
  const onPlayingChangeRef = useRef(onPlayingChange);

  useEffect(() => {
    onAutoPlayBlockedRef.current = onAutoPlayBlocked;
    onPlayingChangeRef.current = onPlayingChange;
  }, [onAutoPlayBlocked, onPlayingChange]);

  const prefersReducedMotion = usePrefersReducedMotion();
  const trimmedSrc = src?.trim() || undefined;

  const [loadFailed, setLoadFailed] = useState(false);
  const [autoPlayBlocked, setAutoPlayBlocked] = useState(false);
  const [isPlaying, setIsPlaying] = useState(() => state === 'playing');
  const [hasStartedOnce, setHasStartedOnce] = useState(false);
  const [isAreaHovered, setIsAreaHovered] = useState(false);
  const [suppressPauseOverlay, setSuppressPauseOverlay] = useState(false);
  const [isPressing, setIsPressing] = useState(false);
  const [transitioningIcon, setTransitioningIcon] = useState<'play' | 'pause' | null>(null);
  const [rippleKey, setRippleKey] = useState(0);

  const clearMotionTimers = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    if (toggleTimerRef.current !== null) {
      window.clearTimeout(toggleTimerRef.current);
      toggleTimerRef.current = null;
    }
  };

  useEffect(() => clearMotionTimers, []);

  // src가 바뀌면 실패·재생 상태를 초기화한다.
  useEffect(() => {
    clearMotionTimers();
    setLoadFailed(false);
    setAutoPlayBlocked(false);
    setHasStartedOnce(false);
    setSuppressPauseOverlay(false);
    setIsPressing(false);
    setTransitioningIcon(null);
    setRippleKey(0);
  }, [trimmedSrc]);

  const resolvedState: VideoState = (() => {
    if (state === 'no-source' || state === 'fallback') return state;
    if (!trimmedSrc) return 'no-source';
    if (loadFailed) return 'fallback';
    if (autoPlayBlocked && fallbackOnAutoPlayBlocked) return 'fallback';
    if (state === 'playing' || state === 'paused') return state;
    return isPlaying ? 'playing' : 'paused';
  })();

  const isPlayable = resolvedState === 'playing' || resolvedState === 'paused';
  const resolvedStaticImage = staticImage ?? poster;
  const showStaticOverlay =
    isPlayable &&
    prefersReducedMotion === true &&
    !hasStartedOnce &&
    resolvedState !== 'playing' &&
    Boolean(resolvedStaticImage);

  // 자동 재생·외부 state 동기화
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !trimmedSrc || !isPlayable) return;

    // 모션 설정이 확정되기 전에는 자동 재생을 시작하지 않는다.
    if (state === undefined && autoPlay && prefersReducedMotion === undefined) {
      return;
    }

    const shouldPlay =
      state === 'playing' || (state === undefined && autoPlay && prefersReducedMotion === false);

    if (shouldPlay) {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise
          .then(() => {
            setHasStartedOnce(true);
            setIsPlaying(true);
            onPlayingChangeRef.current?.(true);
          })
          .catch((error: unknown) => {
            if (isAbortError(error)) return;
            setIsPlaying(false);
            setAutoPlayBlocked(true);
            onPlayingChangeRef.current?.(false);
            onAutoPlayBlockedRef.current?.();
          });
      }
      return;
    }

    video.pause();
    setIsPlaying(false);
  }, [trimmedSrc, isPlayable, state, autoPlay, prefersReducedMotion]);

  const executeToggle = (nextPlay: boolean) => {
    const video = videoRef.current;
    if (nextPlay) {
      // 재생 직후에는 커서가 영상 영역 안에 있어도 일시정지 표시를 숨기고, 바깥으로 나갔다 재진입 시 표시한다.
      setSuppressPauseOverlay(true);
      setHasStartedOnce(true);
      if (video) {
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise
            .then(() => {
              setIsPlaying(true);
              onPlayingChangeRef.current?.(true);
            })
            .catch((error: unknown) => {
              if (isAbortError(error)) return;
              setIsPlaying(false);
              setSuppressPauseOverlay(false);
              setAutoPlayBlocked(true);
              onPlayingChangeRef.current?.(false);
              onAutoPlayBlockedRef.current?.();
            });
        } else {
          setIsPlaying(true);
          onPlayingChangeRef.current?.(true);
        }
      } else {
        setIsPlaying(true);
        onPlayingChangeRef.current?.(true);
      }
    } else {
      setSuppressPauseOverlay(false);
      video?.pause();
      setIsPlaying(false);
      onPlayingChangeRef.current?.(false);
    }
  };

  const handleControlClick = () => {
    if (!showPlaybackControl || !isPlayable || transitioningIcon !== null) return;

    const currentlyPlaying = resolvedState === 'playing';
    const nextPlay = !currentlyPlaying;

    if (prefersReducedMotion) {
      setIsPressing(false);
      executeToggle(nextPlay);
      return;
    }

    clearMotionTimers();
    const currentIcon = currentlyPlaying ? 'pause' : 'play';
    setIsPressing(true);
    setTransitioningIcon(currentIcon);

    pressTimerRef.current = window.setTimeout(() => {
      setIsPressing(false);
      setRippleKey((prev) => prev + 1);
    }, PRESS_RELEASE_DELAY_MS);

    toggleTimerRef.current = window.setTimeout(() => {
      setTransitioningIcon(null);
      executeToggle(nextPlay);
    }, PRESS_RELEASE_DELAY_MS + RIPPLE_TOGGLE_DELAY_MS);
  };

  const handlePointerEnter = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    setIsAreaHovered(true);
  };

  const handlePointerLeave = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    setIsAreaHovered(false);
    setSuppressPauseOverlay(false);
    setIsPressing(false);
  };

  const handleControlPointerDown = () => {
    if (transitioningIcon !== null) return;
    setIsPressing(true);
  };

  const handleControlPointerUp = () => {
    if (transitioningIcon !== null) return;
    setIsPressing(false);
  };

  const activeIcon: 'play' | 'pause' =
    transitioningIcon ?? (resolvedState === 'playing' ? 'pause' : 'play');

  const isControlVisible =
    transitioningIcon !== null ||
    resolvedState === 'paused' ||
    (resolvedState === 'playing' && isAreaHovered && !suppressPauseOverlay);

  const containerStyle: CSSProperties = aspectRatio ? { aspectRatio, ...style } : { ...style };

  const a11yProps = decorative
    ? ({ 'aria-hidden': true } as const)
    : {
        'aria-label': ariaLabel,
        'aria-labelledby': ariaLabelledBy,
        'aria-describedby': ariaDescribedBy,
      };

  const renderFallback = () => {
    if (fallbackImage) {
      return (
        <img
          src={fallbackImage.src}
          alt={decorative ? '' : (fallbackImage.alt ?? ariaLabel ?? '')}
          className={cx(styles.media, styles.fit[fit])}
          decoding="async"
          aria-hidden={decorative || undefined}
        />
      );
    }

    return (
      <div
        className={styles.fallbackBox}
        role={decorative ? undefined : 'img'}
        aria-hidden={decorative || undefined}
        aria-label={
          decorative
            ? undefined
            : (ariaLabel ?? (typeof fallback === 'string' ? fallback : DEFAULT_FALLBACK_TEXT))
        }
      >
        {fallback}
      </div>
    );
  };

  return (
    <div
      className={cx(styles.root, styles.frame[frame], className)}
      style={containerStyle}
      data-frame={frame}
      data-fit={fit}
      data-state={resolvedState}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
    >
      {isPlayable ? (
        <>
          <video
            ref={videoRef}
            src={trimmedSrc}
            poster={poster}
            muted={muted}
            loop={loop}
            playsInline={playsInline}
            preload={preload}
            controls={false}
            disablePictureInPicture
            disableRemotePlayback
            tabIndex={-1}
            controlsList="nodownload nofullscreen noremoteplayback noplaybackrate"
            className={cx(styles.media, styles.fit[fit])}
            onPlay={() => {
              setHasStartedOnce(true);
              setIsPlaying(true);
              onPlayingChangeRef.current?.(true);
            }}
            onPause={() => {
              setIsPlaying(false);
              onPlayingChangeRef.current?.(false);
            }}
            onError={() => {
              setLoadFailed(true);
              setIsPlaying(false);
              onPlayingChangeRef.current?.(false);
              onError?.();
            }}
            {...a11yProps}
          />
          {showStaticOverlay && resolvedStaticImage && (
            <img
              src={resolvedStaticImage}
              alt={decorative ? '' : staticImageAlt}
              className={cx(styles.staticOverlay, styles.fit[fit])}
              decoding="async"
              aria-hidden={decorative || undefined}
            />
          )}
          {showPlaybackControl && (
            <button
              type="button"
              className={styles.controlSurface}
              aria-label={resolvedState === 'playing' ? '영상 일시정지' : '영상 재생'}
              aria-pressed={resolvedState === 'playing'}
              onPointerDown={handleControlPointerDown}
              onPointerUp={handleControlPointerUp}
              onPointerCancel={handleControlPointerUp}
              onClick={handleControlClick}
            >
              <span className={styles.controlAnchor} aria-hidden="true">
                {rippleKey > 0 && <span key={rippleKey} className={motionStyles.controlRipple} />}
                <span
                  className={styles.controlBadge}
                  data-visible={isControlVisible ? 'true' : 'false'}
                  data-pressed={isPressing ? 'true' : 'false'}
                  data-transitioning={transitioningIcon !== null ? 'true' : 'false'}
                >
                  <span className={styles.controlIcon}>
                    {activeIcon === 'pause' ? (
                      <PauseIcon aria-hidden="true" focusable={false} />
                    ) : (
                      <PlayIcon aria-hidden="true" focusable={false} />
                    )}
                  </span>
                </span>
              </span>
            </button>
          )}
        </>
      ) : (
        renderFallback()
      )}
    </div>
  );
}
