// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function CheckCircleIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={28}
      height={28}
      fill="none"
      viewBox="0 0 28 28"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <path
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M14 25.667a11.63 11.63 0 0 0 8.25-3.418A11.63 11.63 0 0 0 25.665 14a11.63 11.63 0 0 0-3.417-8.25A11.63 11.63 0 0 0 14 2.334 11.63 11.63 0 0 0 5.75 5.751 11.63 11.63 0 0 0 2.333 14a11.63 11.63 0 0 0 3.417 8.25A11.63 11.63 0 0 0 14 25.667Z"
      />
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="m9.333 14 3.5 3.5 7-7"
      />
    </svg>
  );
}
