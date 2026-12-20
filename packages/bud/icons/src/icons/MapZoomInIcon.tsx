// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function MapZoomInIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={22}
      height={22}
      fill="none"
      viewBox="0 0 22 22"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <circle cx={9} cy={9} r={7} fill="var(--bud-color-icon-inverse, #FFFFFF)" />
      <path
        fill="currentColor"
        d="M8.938 5.5a.687.687 0 0 1 .687.688V8.25h2.063a.687.687 0 0 1 0 1.375H9.625v2.063a.687.687 0 0 1-1.375 0V9.625H6.188a.688.688 0 1 1 0-1.375H8.25V6.188a.69.69 0 0 1 .688-.688m0-4.125a7.562 7.562 0 0 1 5.812 12.403l4.3 4.3a.688.688 0 1 1-.973.971l-4.3-4.3a7.562 7.562 0 1 1-4.84-13.374m0 1.375a6.187 6.187 0 1 0 0 12.375 6.187 6.187 0 0 0 0-12.375"
      />
    </svg>
  );
}
