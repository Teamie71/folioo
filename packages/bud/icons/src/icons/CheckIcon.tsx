// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function CheckIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={18}
      height={18}
      fill="none"
      viewBox="0 0 18 18"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M15.174 3.859a.844.844 0 0 1 .091 1.19l-6.75 7.875a.844.844 0 0 1-1.237.047L3.34 9.034A.844.844 0 0 1 4.534 7.84l3.294 3.293 6.157-7.183a.844.844 0 0 1 1.189-.092"
        clipRule="evenodd"
      />
    </svg>
  );
}
