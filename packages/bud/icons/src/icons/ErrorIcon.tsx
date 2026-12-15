// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function ErrorIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={50}
      height={50}
      fill="none"
      viewBox="0 0 50 50"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <circle cx={25} cy={25} r={25} fill="currentColor" />
      <path
        fill="var(--bud-color-icon-inverse, #FFFFFF)"
        d="M27.5 37.5h-5v-5h5zm0-10h-5l-1.25-15h7.5z"
      />
    </svg>
  );
}
