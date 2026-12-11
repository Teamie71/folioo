// 이 파일은 scripts/rive/gen-spinner.mjs가 Spinner.riv · 아트보드 Spinner에서 만든다. 직접 고치지 않는다.
// Rive에서 고친 뒤 .riv를 다시 내보내고 `pnpm --filter @bud-design/ui gen:spinner`를 실행한다.
import { useId } from 'react';
import type { SVGProps } from 'react';
import * as styles from './SpinnerMotion.css';

export type SpinnerMotionProps = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  /** Rive 뷰 모델의 색 속성. CSS 색 값(토큰 변수 포함)을 넘긴다. */
  colors: { trackColor: string; arcStartColor: string; arcEndColor: string };
};

export function SpinnerMotion({ colors, ...rest }: SpinnerMotionProps) {
  // 마스크·그라데이션 id가 화면의 다른 스피너와 겹치지 않게 한다.
  const uid = useId().replace(/[^\w-]/g, '');
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden focusable="false" {...rest}>
      {/* Icon */}
      <g transform="translate(4 4)">
        {/* Track */}
        <g transform="translate(28 28)">
          <path
            d="M0 -24 C13.2548 -24 24 -13.2548 24 0 C24 13.2548 13.2548 24 0 24 C-13.2548 24 -24 13.2548 -24 0 C-24 -13.2548 -13.2548 -24 0 -24 Z"
            fill="none"
            style={{ stroke: colors.trackColor }}
            strokeWidth={8}
            strokeLinecap="butt"
            strokeLinejoin="miter"
          />
        </g>
        {/* Rotor */}
        <g transform="translate(28 28)">
          <g className={styles.rotorMotion}>
            {/* Arc */}
            <g>
              <mask
                id={`${uid}-arc-mask`}
                maskUnits="userSpaceOnUse"
                x={-29}
                y={-29}
                width={58}
                height={58}
                style={{ maskType: 'alpha' }}
              >
                <path
                  d="M0 -24 C13.2548 -24 24 -13.2548 24 0 C24 13.2548 13.2548 24 0 24 C-13.2548 24 -24 13.2548 -24 0 C-24 -13.2548 -13.2548 -24 0 -24 Z"
                  fill="none"
                  style={{ stroke: '#fff' }}
                  strokeWidth={8}
                  strokeLinecap="round"
                  strokeLinejoin="miter"
                  pathLength={100}
                  className={styles.arcTrim}
                />
              </mask>
              <linearGradient
                id={`${uid}-arc-paint`}
                gradientUnits="userSpaceOnUse"
                x1={0}
                y1={0}
                x2={1}
                y2={0}
              >
                <stop offset={0} style={{ stopColor: colors.arcStartColor }} />
                <stop offset={1} style={{ stopColor: colors.arcEndColor }} />
              </linearGradient>
              <g mask={`url(#${uid}-arc-mask)`}>
                <rect
                  x={-7}
                  y={-7}
                  width={14}
                  height={14}
                  fill={`url(#${uid}-arc-paint)`}
                  className={styles.arcGradientFrame}
                />
              </g>
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}
