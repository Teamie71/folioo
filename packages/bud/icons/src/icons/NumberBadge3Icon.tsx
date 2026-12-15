// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function NumberBadge3Icon({ color, style, ...props }: IconProps) {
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
        d="M0 14C0 6.268 6.268 0 14 0s14 6.268 14 14-6.268 14-14 14S0 21.732 0 14m11.2-8.4a1.4 1.4 0 1 0 0 2.8h4.2l-2.52 3.36A1.4 1.4 0 0 0 14 14a2.8 2.8 0 1 1-1.866 4.887 1.4 1.4 0 1 0-1.868 2.086 5.598 5.598 0 0 0 9.262-3.297 5.6 5.6 0 0 0-3.131-5.938L19.32 7.84A1.4 1.4 0 0 0 18.2 5.6z"
        clipRule="evenodd"
      />
    </svg>
  );
}
