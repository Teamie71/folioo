// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function ActivityPreviewArrowIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={11}
      height={25}
      fill="none"
      viewBox="0 0 11 25"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={3}
        d="m1.5 1.5 8 11-8 11"
      />
    </svg>
  );
}
