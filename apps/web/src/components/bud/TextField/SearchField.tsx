/**
 * SearchField (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * - aria-label 또는 aria-labelledby로 검색 대상을 명시한다.
 * - placeholder의 기본값은 '검색어를 입력하세요.'다.
 * - value와 onChange로 검색어를 제어하거나 defaultValue로 비제어 초기값을 지정한다.
 * - 돋보기는 submit 버튼이다. 폼 안에서 클릭하거나 입력 중 Enter를 누르면 폼의
 *   onSubmit이 실행된다. 폼 밖에서는 돋보기를 누르면 입력창에 포커스를 둔다.
 * - 입력에 포커스하면 1px 테두리 색이 color.border.primary로 바뀐다.
 * - 조회와 로딩·빈 상태는 사용하는 화면에서 관리한다.
 * - PC·모바일 자동 검색은 입력이 멈춘 뒤 300ms에 앞뒤 공백을 제거한 검색어로 조회한다.
 *   한 화면에서 자동 검색과 즉시 제출을 함께 쓸 때는 제출 시 예약된 자동 조회를 취소한다.
 *
 * @example 돋보기 또는 Enter로 제출하는 첨삭 검색
 * ```tsx
 * import { SearchField } from '@/components/bud/TextField/SearchField';
 *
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
 *       <SearchField name="query" aria-label="첨삭 제목 검색" />
 *     </form>
 *   );
 * }
 * ```
 *
 * @example PC·모바일 300ms 자동 검색과 즉시 제출
 * ```tsx
 * import { useEffect, useRef } from 'react';
 * import { SearchField } from '@/components/bud/TextField/SearchField';
 *
 * function CorrectionSearch({ onSearch }: { onSearch: (query: string) => void }) {
 *   const searchTimer = useRef<number | undefined>(undefined);
 *
 *   useEffect(() => () => window.clearTimeout(searchTimer.current), []);
 *
 *   return (
 *     <form
 *       role="search"
 *       aria-label="첨삭 검색"
 *       onSubmit={(event) => {
 *         event.preventDefault();
 *         window.clearTimeout(searchTimer.current);
 *         const data = new FormData(event.currentTarget);
 *         onSearch(String(data.get('query') ?? '').trim());
 *       }}
 *     >
 *       <SearchField
 *         name="query"
 *         aria-label="첨삭 제목 검색"
 *         onChange={(event) => {
 *           const query = event.currentTarget.value.trim();
 *           window.clearTimeout(searchTimer.current);
 *           searchTimer.current = window.setTimeout(() => onSearch(query), 300);
 *         }}
 *       />
 *     </form>
 *   );
 * }
 * ```
 */
export { SearchField } from '@bud-design/ui';
export type { SearchFieldProps } from '@bud-design/ui';
