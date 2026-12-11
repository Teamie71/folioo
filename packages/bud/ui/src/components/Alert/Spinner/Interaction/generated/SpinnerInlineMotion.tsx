// 이 파일은 scripts/rive/gen-spinner.mjs가 SpinnerInline.riv · 아트보드 SpinnerInline에서 만든다. 직접 고치지 않는다.
// Rive에서 고친 뒤 .riv를 다시 내보내고 `pnpm --filter @bud-design/ui gen:spinner`를 실행한다.
import type { SVGProps } from 'react';
import * as styles from './SpinnerInlineMotion.css';

export type SpinnerInlineMotionProps = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  /** Rive 뷰 모델의 색 속성. CSS 색 값(토큰 변수 포함)을 넘긴다. */
  colors: { color: string };
};

export function SpinnerInlineMotion({ colors, ...rest }: SpinnerInlineMotionProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden focusable="false" {...rest}>
      {/* Icon */}
      <g transform="translate(4 4)">
        {/* Rotor */}
        <g transform="translate(28 28)">
          <g className={styles.rotorMotion}>
            {/* Arc */}
            <g>
              <path
                d="M0 -24 C13.2548 -24 24 -13.2548 24 0 C24 13.2548 13.2548 24 0 24 C-13.2548 24 -24 13.2548 -24 0 C-24 -13.2548 -13.2548 -24 0 -24 Z"
                fill="none"
                style={{ stroke: colors.color }}
                strokeWidth={8}
                strokeLinecap="round"
                strokeLinejoin="miter"
                pathLength={100}
                className={styles.arcTrim}
              />
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}
