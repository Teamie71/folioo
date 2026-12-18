/**
 * SearchField (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * - aria-label 또는 aria-labelledby로 검색 필드의 이름을 지정한다.
 * - placeholder의 기본값은 '검색어를 입력하세요.'다.
 * - value와 onChange로 검색어를 제어하거나 defaultValue로 비제어 초기값을 지정한다.
 * - 검색 버튼은 연결된 폼을 제출한다. 폼 없이 사용하면 검색 입력에 포커스를 이동한다.
 * - 입력값에 따른 결과 조회와 빈 상태 표시는 호출 화면에서 연결한다.
 *   첨삭 목록에서 자동 검색을 사용하면 입력이 멈춘 뒤 300ms에 공백을 제거한 검색어로 조회한다.
 *
 * @example 첨삭 목록 검색어 입력
 * ```tsx
 * <SearchField
 *   aria-label="첨삭 목록 검색"
 *   value={query}
 *   onChange={(event) => setQuery(event.currentTarget.value)}
 * />
 * ```
 *
 * @example 돋보기 버튼 또는 Enter로 검색 제출
 * ```tsx
 * function CorrectionSearchForm({ onSearch }: { onSearch: (query: string) => void }) {
 *   return (
 *     <form
 *       role="search"
 *       aria-label="첨삭 검색"
 *       onSubmit={(event) => {
 *         event.preventDefault();
 *         const data = new FormData(event.currentTarget);
 *         onSearch(String(data.get('query') ?? '').trim());
 *       }}
 *     >
 *       <SearchField name="query" aria-label="첨삭 목록 검색어" />
 *     </form>
 *   );
 * }
 * ```
 */
export { SearchField } from '@bud-design/ui';
export type { SearchFieldProps } from '@bud-design/ui';
