// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function SearchIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={24}
      height={24}
      fill="none"
      overflow="visible"
      preserveAspectRatio="none"
      viewBox="0 0 24 24"
      {...props}
      style={resolveIconStyle(color, style, { display: 'block' })}
    >
      <path
        fill="currentColor"
        d="m21.407 19.753-4.41-4.41a8.15 8.15 0 0 0 1.633-4.903c0-4.516-3.674-8.19-8.19-8.19s-8.19 3.674-8.19 8.19 3.674 8.19 8.19 8.19a8.15 8.15 0 0 0 4.902-1.633l4.41 4.41a1.171 1.171 0 0 0 1.655-1.654M4.59 10.44a5.85 5.85 0 1 1 5.85 5.85 5.857 5.857 0 0 1-5.85-5.85"
      />
    </svg>
  );
}
