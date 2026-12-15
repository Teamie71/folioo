// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function NumberBadge4Icon({ color, style, ...props }: IconProps) {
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
        fillRule="evenodd"
        d="M0 14C0 6.268 6.268 0 14 0s14 6.268 14 14-6.268 14-14 14S0 21.732 0 14m13.247-6.615a1.401 1.401 0 0 0-2.694-.77l-1.78 6.23a4.2 4.2 0 0 0 4.04 5.355H16.1V21a1.4 1.4 0 0 0 2.8 0v-9.8a1.4 1.4 0 1 0-2.8 0v4.2h-3.287a1.4 1.4 0 0 1-1.347-1.785z"
        clipRule="evenodd"
      />
    </svg>
  );
}
