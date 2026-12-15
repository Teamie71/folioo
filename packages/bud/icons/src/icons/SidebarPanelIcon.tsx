// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function SidebarPanelIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={22}
      height={22}
      fill="none"
      overflow="visible"
      preserveAspectRatio="none"
      viewBox="0 0 22 22"
      {...props}
      style={resolveIconStyle(color, style, { display: 'block' })}
    >
      <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}>
        <path d="M18.778 1H3.222A2.22 2.22 0 0 0 1 3.222v15.556C1 20.005 1.995 21 3.222 21h15.556A2.22 2.22 0 0 0 21 18.778V3.222A2.22 2.22 0 0 0 18.778 1M7.667 1v20" />
      </g>
    </svg>
  );
}
