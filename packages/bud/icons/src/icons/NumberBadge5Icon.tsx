// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function NumberBadge5Icon({ color, style, ...props }: IconProps) {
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
        d="M14 0a14 14 0 1 0 14 14A14.015 14.015 0 0 0 14 0m-.539 11.846a4.846 4.846 0 1 1 0 9.692 4.79 4.79 0 0 1-3.46-1.4 1.077 1.077 0 1 1 1.537-1.507 2.66 2.66 0 0 0 1.923.754 2.692 2.692 0 1 0 0-5.385 2.66 2.66 0 0 0-1.923.754 1.076 1.076 0 0 1-1.83-.932l1.076-6.461a1.08 1.08 0 0 1 1.062-.9h5.385a1.077 1.077 0 0 1 0 2.154h-4.472L12.195 12a5.2 5.2 0 0 1 1.266-.154"
      />
    </svg>
  );
}
