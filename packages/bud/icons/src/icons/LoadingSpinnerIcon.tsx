// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { useId } from 'react';
import { type IconProps, resolveIconStyle } from '../icon';

export function LoadingSpinnerIcon({ color, style, ...props }: IconProps) {
  const svgId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={64}
      height={64}
      fill="none"
      viewBox="0 0 64 64"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M32 12a20 20 0 1 0 0 40 20 20 0 0 0 0-40M4 32C4 16.536 16.536 4 32 4s28 12.536 28 28-12.536 28-28 28S4 47.464 4 32"
        clipRule="evenodd"
        opacity={0.1}
      />
      <path
        fill={`url(#${svgId})`}
        fillRule="evenodd"
        d="M32 12a19.9 19.9 0 0 0-13.831 5.555 4 4 0 0 1-5.534-5.776A27.9 27.9 0 0 1 32.001 4a4 4 0 0 1 0 8"
        clipRule="evenodd"
      />
      <defs>
        <linearGradient
          id={svgId}
          x1={23.727}
          x2={23.727}
          y1={4}
          y2={18.618}
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="var(--bud-color-gradient-top, #93B3F4)" />
          <stop offset={1} stopColor="var(--bud-color-gradient-bottom, #5060C5)" />
        </linearGradient>
      </defs>
    </svg>
  );
}
