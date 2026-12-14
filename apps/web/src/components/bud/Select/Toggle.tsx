/**
 * Toggle (@bud-design/ui)
 *
 * - Switch의 선택은 `checked` / `onCheckedChange` 또는 `defaultChecked`로 제어한다.
 * - Segmented · Pill은 두 `options`와 그룹 이름을 받는다. `value` / `onValueChange` 또는 `defaultValue`를 사용한다.
 * - 탭 패널을 연결할 때는 `semantics="tabs"`와 각 옵션의 `id` · `panelId`를 지정한다.
 * - 첨삭 화면에서는 `defaultValue="reduce"`로 시작한다.
 *
 * @example
 * <Toggle label="마케팅 정보 수신 동의" checked={agreed} onCheckedChange={setAgreed} />
 * <Toggle appearance="segmented" aria-label="경험 보기 방식" options={viewOptions} value={view} onValueChange={setView} />
 * <Toggle appearance="pill" aria-label="첨삭 유형" options={correctionOptions} defaultValue="reduce" />
 */
export { Toggle } from '@bud-design/ui';
export type {
  ToggleOption,
  ToggleOptionsProps,
  ToggleProps,
  ToggleSwitchProps,
} from '@bud-design/ui';
