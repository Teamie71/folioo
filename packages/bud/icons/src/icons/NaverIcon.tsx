// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function NaverIcon({ color, style, ...props }: IconProps) {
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
        d="M12.205 9.635 5.53 0H0v18h5.796V8.368L12.469 18H18V0h-5.796z"
        clipRule="evenodd"
      />
    </svg>
  );
}
