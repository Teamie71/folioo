// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function ProfileIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={20}
      height={20}
      fill="none"
      viewBox="0 0 20 20"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <path
        fill="currentColor"
        d="M13.201 10.091a7.5 7.5 0 0 1 4.29 6.428.94.94 0 0 1-.891 1 .94.94 0 0 1-.981-.913 5.625 5.625 0 0 0-11.238 0 .938.938 0 0 1-1.872-.087 7.5 7.5 0 0 1 4.289-6.428 4.999 4.999 0 1 1 6.403 0m-.076-3.841a3.125 3.125 0 1 0-6.25 0 3.125 3.125 0 0 0 6.25 0"
      />
    </svg>
  );
}
