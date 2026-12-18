/**
 * SearchField (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * - aria-label 또는 aria-labelledby로 검색 필드의 이름을 지정한다.
 * - placeholder의 기본값은 '검색어를 입력하세요.'다.
 * - value와 onChange로 검색어를 제어하거나 defaultValue로 비제어 초기값을 지정한다.
 * - 검색 버튼은 연결된 폼을 제출한다. 폼 없이 사용하면 검색 입력에 포커스를 이동한다.
 * - 입력값에 따른 결과 조회와 빈 상태 표시는 호출 화면에서 연결한다.
 *
 * @example 첨삭 목록 검색
 * ```tsx
 * <SearchField
 *   aria-label="첨삭 목록 검색"
 *   value={query}
 *   onChange={(event) => setQuery(event.currentTarget.value)}
 * />
 * ```
 */
export { SearchField } from '@bud-design/ui';
export type { SearchFieldProps } from '@bud-design/ui';
