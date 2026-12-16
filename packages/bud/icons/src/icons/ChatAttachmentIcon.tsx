// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function ChatAttachmentIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={28}
      height={28}
      fill="none"
      overflow="visible"
      preserveAspectRatio="none"
      viewBox="0 0 28 28"
      {...props}
      style={resolveIconStyle(color, style, { display: 'block' })}
    >
      <path
        fill="currentColor"
        d="m21.316 14.756-7.21 7.221a4.959 4.959 0 0 1-7-7l9.334-9.333a3 3 0 0 1 4.13 0 2.94 2.94 0 0 1 0 4.13l-8.05 8.038a.893.893 0 0 1-1.307-1.213l5.985-5.973a1.171 1.171 0 1 0-1.657-1.657l-5.985 5.997a3.2 3.2 0 0 0 0 4.538 3.29 3.29 0 0 0 4.539 0l8.038-8.05a5.25 5.25 0 0 0-7.42-7.42L5.38 13.367A7.292 7.292 0 0 0 15.75 23.6l7.222-7.21a1.171 1.171 0 1 0-1.657-1.657z"
      />
    </svg>
  );
}
