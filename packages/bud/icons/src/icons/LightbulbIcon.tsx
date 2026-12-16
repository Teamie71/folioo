// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function LightbulbIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={16}
      height={16}
      fill="none"
      viewBox="0 0 16 16"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <path
        fill="currentColor"
        d="m10.359 12.666-.194.84a1.5 1.5 0 0 1-1.346 1.156l-.116.005H7.296a1.5 1.5 0 0 1-1.432-1.052l-.03-.111-.193-.838zM7.999 1.334a4.833 4.833 0 0 1 4.834 4.833c0 1.425-.624 2.729-1.843 3.894a.17.17 0 0 0-.047.083l-.352 1.522H5.409l-.35-1.522a.17.17 0 0 0-.048-.083c-1.22-1.165-1.844-2.47-1.844-3.894A4.833 4.833 0 0 1 8 1.334"
      />
    </svg>
  );
}
