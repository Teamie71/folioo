// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function RemoveCircleIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={14}
      height={14}
      fill="none"
      viewBox="0 0 14 14"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <rect width={14} height={14} fill="currentColor" rx={7} />
      <path
        stroke="var(--bud-color-icon-inverse, #FFFFFF)"
        strokeLinecap="round"
        strokeWidth={1.5}
        d="M3.75 7.25h6.5"
      />
    </svg>
  );
}
