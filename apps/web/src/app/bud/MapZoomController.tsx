'use client';

import { MapZoomInIcon, MapZoomOutIcon } from '@bud-design/icons';
import { IconButton } from '@bud-design/ui';
import { animate, useReducedMotion } from 'framer-motion';
import {
  type ComponentProps,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';

import { InputField } from '@/components/bud/TextField/InputField';

import * as styles from './MapZoomController.css';
import { easeMapZoom, interpolateZoomPercent } from './ExperienceViewMapLayout';

const zoomStops = [25, 50, 100, 200] as const;
const descendingStops = [...zoomStops].reverse();
const minZoom = zoomStops[0];
const maxZoom = zoomStops[zoomStops.length - 1];
const stepDurationMs = 250;
const inputDurationMs = 300;
// 중간 눈금의 위치를 유지하고 양 끝에서 전체 트랙을 사용한다.
const thumbStops = [0, 50, 101, styles.trackLength];
const fillStops = [0, 50, 104, styles.trackLength];

type MapZoomControllerProps = Pick<
  ComponentProps<'input'>,
  'id' | 'ref' | 'aria-describedby'
> & {
  label: string;
  className?: string;
  /** 표시 배율. 경험 맵의 실제 캔버스 배율로 변환하는 일은 호출 화면이 맡는다. */
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number, durationMs: number) => void;
  disabled?: boolean;
};

function clampZoom(value: number) {
  return Math.min(maxZoom, Math.max(minZoom, value));
}

function positionForZoom(value: number, stops: readonly number[]) {
  const upperIndex = zoomStops.findIndex((stop) => value <= stop);
  if (upperIndex <= 0) return `${(stops[0] / styles.trackLength) * 100}%`;

  const start = zoomStops[upperIndex - 1];
  const end = zoomStops[upperIndex];
  const fraction = (value - start) / (end - start);
  const startPosition = stops[upperIndex - 1];
  const position =
    startPosition + (stops[upperIndex] - startPosition) * fraction;

  return `${(position / styles.trackLength) * 100}%`;
}

function zoomForPosition(position: number) {
  const distance = position * styles.trackLength;
  const upperIndex = thumbStops.findIndex((stop) => distance <= stop);
  if (upperIndex === -1) return maxZoom;
  if (upperIndex === 0) return minZoom;

  const start = thumbStops[upperIndex - 1];
  const end = thumbStops[upperIndex];
  const fraction = (distance - start) / (end - start);
  const startZoom = zoomStops[upperIndex - 1];

  return Math.round(startZoom + (zoomStops[upperIndex] - startZoom) * fraction);
}

export function MapZoomController({
  id,
  ref,
  'aria-describedby': describedBy,
  label,
  className,
  value,
  defaultValue = 100,
  onValueChange,
  disabled = false,
}: MapZoomControllerProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const sliderRef = useRef<HTMLDivElement>(null);
  const animation = useRef<ReturnType<typeof animate> | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [draft, setDraft] = useState<string | null>(null);
  const currentValue = value ?? uncontrolledValue;
  const zoom = Number.isFinite(currentValue) ? clampZoom(currentValue) : 100;
  const shownZoom = Math.floor(zoom + 1e-9);
  const parsedDraft = draft?.trim() ? Number(draft) : NaN;

  useEffect(() => () => animation.current?.stop(), []);

  function applyDraft() {
    if (Number.isFinite(parsedDraft))
      updateZoom(Math.round(parsedDraft), inputDurationMs);
    setDraft(null);
  }

  function updateZoom(next: number, durationMs = 0) {
    const clamped = clampZoom(next);
    animation.current?.stop();
    animation.current = null;
    if (clamped === zoom) return;

    const duration = prefersReducedMotion ? 0 : durationMs;
    if (value === undefined) {
      if (duration === 0) setUncontrolledValue(clamped);
      else {
        animation.current = animate(0, 1, {
          duration: duration / 1000,
          ease: easeMapZoom,
          onUpdate: (progress) =>
            setUncontrolledValue(
              interpolateZoomPercent(zoom, clamped, progress),
            ),
          onComplete: () => {
            setUncontrolledValue(clamped);
            animation.current = null;
          },
        });
      }
    }
    onValueChange?.(clamped, duration);
  }

  function step(direction: -1 | 1) {
    const next =
      direction === 1
        ? (zoomStops.find((stop) => stop > zoom + 1e-9) ?? maxZoom)
        : (descendingStops.find((stop) => stop < zoom - 1e-9) ?? minZoom);

    updateZoom(next, stepDurationMs);
  }

  function updateFromPointer(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.height > 0)
      updateZoom(zoomForPosition((rect.bottom - event.clientY) / rect.height));
  }

  function handleSliderKey(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;

    switch (event.key) {
      case 'ArrowUp':
      case 'ArrowRight':
      case 'PageUp':
        step(1);
        break;
      case 'ArrowDown':
      case 'ArrowLeft':
      case 'PageDown':
        step(-1);
        break;
      case 'Home':
        updateZoom(minZoom, stepDurationMs);
        break;
      case 'End':
        updateZoom(maxZoom, stepDurationMs);
        break;
      default:
        return;
    }

    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div className={[styles.root, className].filter(Boolean).join(' ')}>
      <div
        className={styles.editor}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setDraft(null);
        }}
        onKeyDown={(event) => {
          if (
            event.key !== 'Escape' ||
            event.nativeEvent.isComposing ||
            draft === null
          )
            return;

          event.preventDefault();
          event.stopPropagation();
          if (event.target instanceof HTMLInputElement) {
            event.target.blur();
          } else {
            sliderRef.current?.focus({ preventScroll: true });
          }
          setDraft(null);
        }}
      >
        <InputField
          id={id}
          ref={ref}
          className={`${styles.percentField} [&_label]:sr-only [&>div]:contents`}
          label={label}
          required={false}
          aria-describedby={describedBy}
          disabled={disabled}
          inputMode='numeric'
          enterKeyHint='done'
          value={`${draft ?? shownZoom}%`}
          onFocus={(event) => {
            if (draft !== null) return;

            const digits = String(shownZoom);
            setDraft(digits);
            event.currentTarget.setSelectionRange(0, digits.length);
          }}
          onChange={(event) =>
            setDraft(event.currentTarget.value.replace(/%/g, ''))
          }
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;

            event.preventDefault();
            event.stopPropagation();
            applyDraft();
            event.currentTarget.blur();
          }}
        />
      </div>
      <div className={styles.controls}>
        <IconButton
          className={styles.zoomButton}
          size='hug'
          aria-label={`${label} 늘리기`}
          icon={<MapZoomInIcon />}
          disabled={disabled}
          onClick={() => step(1)}
        />
        <div
          ref={sliderRef}
          role='slider'
          className={styles.slider}
          tabIndex={disabled ? -1 : 0}
          aria-disabled={disabled || undefined}
          aria-label={`${label} 조절`}
          aria-orientation='vertical'
          aria-valuemin={minZoom}
          aria-valuemax={maxZoom}
          aria-valuenow={shownZoom}
          aria-valuetext={`${shownZoom}%`}
          onKeyDown={handleSliderKey}
          onPointerDown={(event) => {
            if (disabled || !event.isPrimary || event.button !== 0) return;

            event.stopPropagation();
            event.currentTarget.focus({ preventScroll: true });
            event.currentTarget.setPointerCapture(event.pointerId);
            updateFromPointer(event);
          }}
          onPointerMove={(event) => {
            if (
              !disabled &&
              event.currentTarget.hasPointerCapture(event.pointerId)
            ) {
              event.stopPropagation();
              updateFromPointer(event);
            }
          }}
        >
          <div className={styles.rail} aria-hidden='true'>
            <div
              className={styles.fill}
              style={{ blockSize: positionForZoom(zoom, fillStops) }}
            />
            {zoomStops.slice(1, -1).map((stop) => (
              <span
                key={stop}
                className={styles.marker}
                data-filled={zoom >= stop || undefined}
                style={{ insetBlockEnd: positionForZoom(stop, thumbStops) }}
              />
            ))}
            <span
              className={styles.thumb}
              style={{ insetBlockEnd: positionForZoom(zoom, thumbStops) }}
            />
          </div>
        </div>
        <IconButton
          className={styles.zoomButton}
          size='hug'
          aria-label={`${label} 줄이기`}
          icon={<MapZoomOutIcon />}
          disabled={disabled}
          onClick={() => step(-1)}
        />
      </div>
    </div>
  );
}
