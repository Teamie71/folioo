/**
 * InputField (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * - 한 줄 입력이다. label은 필수이며 required는 기본 true다.
 * - state="invalid"는 errorMessage를 라벨 옆에 연결한다.
 * - showValue는 입력 대신 값을 표시한다. 조회 화면은 required={false}를 사용한다.
 *
 * @example 첨삭 지원 정보
 * ```tsx
 * <InputField label="지원 기업명" name="company" placeholder="기업명을 입력해주세요." />
 * <InputField label="지원 직무명" state="invalid" errorMessage="지원 직무명을 입력해주세요." />
 * <InputField label="지원 기업명" value="삼성 SDI" showValue required={false} />
 * ```
 *
 * @example 경험 맵 확대율
 * 경험 맵 화면의 MapZoomController에서 % 입력, 적용 ActionButton, 확대·축소
 * IconButton과 세로 슬라이더를 조합한다. value와 onValueChange를 화면의 배율에 연결한다.
 * 25~200% 범위와 25·50·100·200% 단계를 사용한다. Enter나 적용 버튼으로 확정하고
 * Escape나 입력 영역을 벗어날 때 마지막으로 적용한 값으로 돌아간다.
 * 확대율 입력과 슬라이더는 Tab으로 접근할 수 있고 포커스 테두리는 확대·축소 버튼에 표시한다.
 *
 * ```tsx
 * <MapZoomController
 *   label="경험 맵 확대율"
 *   value={zoomPercent}
 *   onValueChange={setZoomPercent}
 * />
 * ```
 *
 * @see apps/web/src/app/bud/MapZoomController.tsx
 */
export { InputField } from '@bud-design/ui';
export type { InputFieldProps } from '@bud-design/ui';
