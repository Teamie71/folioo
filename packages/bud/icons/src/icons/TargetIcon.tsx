// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { useId } from 'react';
import { type IconProps, resolveIconStyle } from '../icon';

export function TargetIcon({ color, style, ...props }: IconProps) {
  const svgId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={95}
      height={95}
      fill="none"
      viewBox="0 0 95 95"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <path
        fill={`url(#${svgId})`}
        d="M47.5 12a3.55 3.55 0 1 1 0 7.1 28.4 28.4 0 1 0 28.4 28.4 3.55 3.55 0 1 1 7.1 0C83 67.107 67.107 83 47.5 83S12 67.107 12 47.5 27.893 12 47.5 12m0 14.2a3.55 3.55 0 1 1 0 7.1 14.2 14.2 0 1 0 14.2 14.2 3.55 3.55 0 1 1 7.1 0 21.3 21.3 0 1 1-21.3-21.3m23.327-13.845a1.775 1.775 0 0 1 1.775 1.775v6.496a1.775 1.775 0 0 0 1.775 1.772h6.493a1.775 1.775 0 0 1 1.775 1.775v3.248l-6.702 6.703a7.1 7.1 0 0 1-5.02 2.08h-7.1L50.013 50.01a3.55 3.55 0 0 1-5.02-5.02l13.81-13.806v-7.1a7.1 7.1 0 0 1 2.077-5.02l6.71-6.709z"
        opacity={0.75}
      />
      <defs>
        <linearGradient
          id={svgId}
          x1={47.5}
          x2={47.5}
          y1={12}
          y2={83}
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#2959BA" />
          <stop offset={1} stopColor="#BDC5F7" />
        </linearGradient>
      </defs>
    </svg>
  );
}
