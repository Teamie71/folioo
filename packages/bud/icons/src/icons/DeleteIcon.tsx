// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function DeleteIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={24}
      height={24}
      fill="none"
      overflow="visible"
      preserveAspectRatio="none"
      viewBox="0 0 24 24"
      {...props}
      style={resolveIconStyle(color, style, { display: 'block' })}
    >
      <path
        fill="currentColor"
        d="M6.375 22a2.18 2.18 0 0 1-1.588-.652 2.13 2.13 0 0 1-.662-1.57V5.896a.563.563 0 0 0-.562-.563A.563.563 0 0 1 3 4.771v-.66a1 1 0 0 1 1-1h4.07a.556.556 0 0 0 .555-.555c0-.307.249-.556.556-.556h5.638c.307 0 .556.249.556.556 0 .306.249.555.556.555H20a1 1 0 0 1 1 1v.66c0 .31-.252.562-.562.562a.56.56 0 0 0-.563.563v13.882a2.13 2.13 0 0 1-.66 1.57q-.66.653-1.59.652zm11.25-15.667a1 1 0 0 0-1-1h-9.25a1 1 0 0 0-1 1v12.445a1 1 0 0 0 1 1h9.25a1 1 0 0 0 1-1zm-9 10.223a1 1 0 0 0 1 1h.25a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-.25a1 1 0 0 0-1 1zm4.5 0a1 1 0 0 0 1 1h.25a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-.25a1 1 0 0 0-1 1z"
      />
    </svg>
  );
}
