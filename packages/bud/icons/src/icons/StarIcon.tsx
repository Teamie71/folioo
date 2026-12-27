// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { useId } from 'react';
import { type IconProps, resolveIconStyle } from '../icon';

export function StarIcon({ color, style, ...props }: IconProps) {
  const svgId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={26.069}
      height={24.989}
      fill="none"
      overflow="visible"
      preserveAspectRatio="none"
      viewBox="0 0 26.069 24.989"
      {...props}
      style={resolveIconStyle(color, style, { display: 'block' })}
    >
      <path
        fill={`url(#${svgId})`}
        d="M11.253 1.09c.742-1.454 2.82-1.454 3.563 0l2.552 5.002a2 2 0 0 0 1.468 1.066l5.545.882c1.613.257 2.255 2.233 1.101 3.389l-3.968 3.973a2 2 0 0 0-.56 1.725l.874 5.546c.255 1.613-1.427 2.835-2.882 2.095l-5.005-2.547a2 2 0 0 0-1.813 0l-5.005 2.546c-1.456.74-3.137-.48-2.883-2.094l.875-5.546a2 2 0 0 0-.56-1.725L.587 11.429c-1.154-1.156-.512-3.132 1.1-3.389l5.546-.882a2 2 0 0 0 1.468-1.066z"
        opacity={0.5}
      />
      <defs>
        <linearGradient
          id={svgId}
          x1={13.034}
          x2={13.034}
          y1={-2.4}
          y2={29.6}
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="var(--bud-color-gradient-top, #93B3F4)" />
          <stop offset={1} stopColor="var(--bud-color-gradient-bottom, #5060C5)" />
        </linearGradient>
      </defs>
    </svg>
  );
}
