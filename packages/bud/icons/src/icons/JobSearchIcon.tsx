// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function JobSearchIcon({ color, style, ...props }: IconProps) {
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
        d="M9.917 11.797h7.058A2.025 2.025 0 0 1 19 13.822v.815a3.38 3.38 0 0 1-1.176 2.56C16.414 18.41 14.399 19 11.798 19h-.161a1.58 1.58 0 0 0-.2-1.708l-.1-.109-2.006-2.001a4.93 4.93 0 0 0 .586-3.385m-4.869-3.15a4.05 4.05 0 0 1 3.114 6.64l2.54 2.533a.675.675 0 0 1-.877 1.02l-.076-.064-2.613-2.607a4.05 4.05 0 1 1-2.088-7.522m0 1.35a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4M11.798 1a4.5 4.5 0 0 1 1.722 8.659 4.5 4.5 0 0 1-4.904-7.34A4.5 4.5 0 0 1 11.798 1"
      />
    </svg>
  );
}
