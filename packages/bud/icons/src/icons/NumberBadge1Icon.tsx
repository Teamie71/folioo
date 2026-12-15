// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function NumberBadge1Icon({ color, style, ...props }: IconProps) {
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
        d="M0 14C0 6.268 6.268 0 14 0s14 6.268 14 14-6.268 14-14 14S0 21.732 0 14m16.1-7a1.4 1.4 0 0 0-2.39-.99l-2.8 2.8a1.4 1.4 0 0 0 1.98 1.98l.41-.41V21a1.4 1.4 0 0 0 2.8 0z"
        clipRule="evenodd"
      />
    </svg>
  );
}
