// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function TrashIcon({ color, style, ...props }: IconProps) {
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
        d="M5.313 18.438q-.774 0-1.324-.55a1.8 1.8 0 0 1-.551-1.326V4.845a.47.47 0 0 0-.47-.469.47.47 0 0 1-.468-.469v-.469c0-.517.42-.937.938-.937h3.28c.26 0 .47-.21.47-.469s.21-.469.468-.469h4.688c.259 0 .469.21.469.47 0 .258.21.468.468.468h3.281c.518 0 .938.42.938.938v.468c0 .26-.21.469-.469.469a.47.47 0 0 0-.468.469v11.718q0 .774-.55 1.325-.552.552-1.326.55zm9.375-13.063a1 1 0 0 0-1-1H6.312a1 1 0 0 0-1 1v10.188a1 1 0 0 0 1 1h7.376a1 1 0 0 0 1-1zm-7.5 8.375a.937.937 0 1 0 1.875 0V7.188a.937.937 0 1 0-1.876 0zm3.75 0a.937.937 0 1 0 1.874 0V7.188a.937.937 0 1 0-1.874 0z"
      />
    </svg>
  );
}
