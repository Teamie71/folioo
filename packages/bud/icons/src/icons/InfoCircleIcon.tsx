// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function InfoCircleIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={13.333}
      height={13.333}
      fill="none"
      viewBox="0 0 13.333 13.333"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <g fill="currentColor">
        <path d="M6.667 1.333a5.333 5.333 0 1 0 0 10.667 5.333 5.333 0 0 0 0-10.667M0 6.667a6.667 6.667 0 1 1 13.333 0A6.667 6.667 0 0 1 0 6.666" />
        <path d="M6.667 5.333A.667.667 0 0 1 7.333 6v4A.667.667 0 1 1 6 10V6a.667.667 0 0 1 .667-.667m1-1.666a1 1 0 1 1-2 0 1 1 0 0 1 2 0" />
      </g>
    </svg>
  );
}
