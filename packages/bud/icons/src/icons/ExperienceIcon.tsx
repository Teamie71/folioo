// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function ExperienceIcon({ color, style, ...props }: IconProps) {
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
        d="M14 2.667H3.333C2.597 2.667 2 3.264 2 4v1.333c0 .737.597 1.334 1.333 1.334H14c.736 0 1.333-.597 1.333-1.334V4c0-.736-.597-1.333-1.333-1.333M16.667 8H6c-.736 0-1.333.597-1.333 1.333v1.334C4.667 11.403 5.264 12 6 12h10.667c.736 0 1.333-.597 1.333-1.333V9.333C18 8.597 17.403 8 16.667 8M14 13.333H3.333c-.736 0-1.333.597-1.333 1.334V16c0 .736.597 1.333 1.333 1.333H14c.736 0 1.333-.597 1.333-1.333v-1.333c0-.737-.597-1.334-1.333-1.334"
      />
    </svg>
  );
}
