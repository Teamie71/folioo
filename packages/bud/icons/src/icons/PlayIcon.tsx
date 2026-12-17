// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function PlayIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={24}
      height={24}
      fill="none"
      viewBox="0 0 24 24"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <path
        fill="currentColor"
        d="M7.52 18.87c.15.09.32.13.49.13s.36-.05.51-.14l10-6c.3-.18.49-.51.49-.86a.99.99 0 0 0-.49-.86l-10-6a.99.99 0 0 0-1.01-.01C7.2 5.31 7 5.64 7 6v12c0 .36.19.69.51.87z"
      />
    </svg>
  );
}
