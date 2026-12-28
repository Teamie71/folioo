// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { useId } from 'react';
import { type IconProps, resolveIconStyle } from '../icon';

export function AgentSymbolIcon({ color, style, ...props }: IconProps) {
  const svgId1 = useId();
  const svgId2 = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={48}
      height={48}
      fill="none"
      viewBox="0 0 48 48"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <rect width={48} height={48} fill={`url(#${svgId1})`} fillOpacity={0.75} rx={24} />
      <g clipPath={`url(#${svgId2})`}>
        <path
          fill="var(--bud-color-icon-inverse, #FFFFFF)"
          fillRule="evenodd"
          d="M27.228 13.5a3.494 3.494 0 0 0 1.473 5.645l.441.151a1.17 1.17 0 0 1 .728.728l.152.441a3.493 3.493 0 0 0 5.644 1.474v6.728a5.833 5.833 0 0 1-5.834 5.833H13.5a1.167 1.167 0 0 1-1.167-1.167v-14a5.833 5.833 0 0 1 5.833-5.833zM20.5 21.667a1.167 1.167 0 0 0-1.167 1.166v2.334a1.166 1.166 0 1 0 2.333 0v-2.334a1.167 1.167 0 0 0-1.166-1.166m7 0a1.167 1.167 0 0 0-1.167 1.166v2.334a1.166 1.166 0 1 0 2.333 0v-2.334a1.167 1.167 0 0 0-1.166-1.166m5.833-10.5a1.17 1.17 0 0 1 1.104.79l.151.44a3.5 3.5 0 0 0 2.182 2.182l.44.15a1.166 1.166 0 0 1 0 2.208l-.441.152a3.5 3.5 0 0 0-2.182 2.181l-.15.44a1.167 1.167 0 0 1-2.208 0l-.151-.44a3.5 3.5 0 0 0-2.182-2.183l-.44-.15a1.166 1.166 0 0 1 0-2.207l.441-.152a3.5 3.5 0 0 0 2.182-2.182l.15-.44a1.17 1.17 0 0 1 1.104-.79"
          clipRule="evenodd"
        />
      </g>
      <defs>
        <linearGradient id={svgId1} x1={24} x2={24} y1={0} y2={48} gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--bud-color-gradient-top, #93B3F4)" />
          <stop offset={1} stopColor="var(--bud-color-gradient-bottom, #5060C5)" />
        </linearGradient>
        <clipPath id={svgId2}>
          <path fill="var(--bud-color-icon-inverse, #FFFFFF)" d="M10 10h28v28H10z" />
        </clipPath>
      </defs>
    </svg>
  );
}
