// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function NumberBadge2Icon({ color, style, ...props }: IconProps) {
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
        d="M0 14C0 6.268 6.268 0 14 0s14 6.268 14 14-6.268 14-14 14S0 21.732 0 14m11.9-3.5a2.1 2.1 0 1 1 3.584 1.484l-5.36 5.362A3.5 3.5 0 0 0 9.1 19.82V21a1.4 1.4 0 0 0 1.4 1.4h7a1.4 1.4 0 1 0 0-2.8h-5.565a.7.7 0 0 1 .17-.276l5.36-5.359A4.9 4.9 0 1 0 9.1 10.5a1.4 1.4 0 1 0 2.8 0"
        clipRule="evenodd"
      />
    </svg>
  );
}
