/**
 * InputField (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * - 기본 외형('text')은 한 줄 입력을 제공한다. label은 필수이며 required는 기본 true다.
 * - state="invalid"는 errorMessage를 라벨 옆에 연결한다.
 * - showValue는 입력 대신 값을 표시한다. 조회 화면은 required={false}를 사용한다.
 * - appearance="zoom"은 25~200% 확대율을 조절한다. value와 onValueChange로
 *   제어하거나 defaultValue로 비제어 초기값을 지정한다. 기본값은 100이다.
 * - 확대율은 Enter 또는 적용 버튼으로 확정한다. Escape를 누르거나 입력 영역을 벗어나면
 *   마지막으로 적용한 값을 표시한다.
 * - 확대율 입력과 슬라이더는 Tab으로 접근할 수 있다. 포커스 테두리는 확대·축소
 *   버튼에 표시한다.
 *
 * @example 첨삭 지원 정보와 경험 맵 확대율
 * ```tsx
 * <InputField label="지원 기업명" name="company" placeholder="기업명을 입력해주세요." />
 * <InputField label="지원 직무명" state="invalid" errorMessage="지원 직무명을 입력해주세요." />
 * <InputField label="지원 기업명" value="삼성 SDI" showValue required={false} />
 * <InputField appearance="zoom" label="경험 맵 확대율" defaultValue={100} />
 * ```
 */
export { InputField } from '@bud-design/ui';
export type { InputFieldProps } from '@bud-design/ui';
