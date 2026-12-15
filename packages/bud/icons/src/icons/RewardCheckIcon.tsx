// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { useId } from 'react';
import { type IconProps, resolveIconStyle } from '../icon';

export function RewardCheckIcon({ color, style, ...props }: IconProps) {
  const svgId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={40}
      height={40}
      fill="none"
      overflow="visible"
      preserveAspectRatio="none"
      viewBox="0 0 40 40"
      {...props}
      style={resolveIconStyle(color, style, { display: 'block' })}
    >
      <path
        fill={`url(#${svgId})`}
        d="m17.2 23.6-4.3-4.3q-.55-.55-1.4-.55t-1.4.55-.55 1.4.55 1.4l5.7 5.7q.6.6 1.4.6t1.4-.6l11.3-11.3q.55-.55.55-1.4t-.55-1.4-1.4-.55-1.4.55zM20 40q-4.15 0-7.8-1.576-3.65-1.575-6.35-4.274T1.576 27.8Q.001 24.148 0 20t1.576-7.8Q3.154 8.548 5.85 5.85t6.35-4.274T20 0t7.8 1.576q3.654 1.575 6.35 4.274t4.276 6.35Q40.006 15.853 40 20t-1.576 7.8q-1.57 3.652-4.274 6.35-2.705 2.698-6.35 4.276T20 40"
      />
      <defs>
        <linearGradient id={svgId} x1={20} x2={20} y1={0} y2={40} gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--bud-color-gradient-top, #93B3F4)" />
          <stop offset={1} stopColor="var(--bud-color-gradient-bottom, #5060C5)" />
        </linearGradient>
      </defs>
    </svg>
  );
}
