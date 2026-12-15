/**
 * EmptyState (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * 보여줄 데이터가 없음을 알리고 다음 행동을 보여준다.
 * 조회가 성공했는데 비어 있을 때만 쓴다. 조회 중에는 Spinner를 쓰고, 실패는 따로 안내한다.
 *
 * Props:
 * - message : string                    (필수. \n은 줄바꿈으로 보인다)
 * - type    : 'list' | 'section'        (기본 'list')
 *     list는 화면의 주 목록, section은 경험 그룹 · 활동처럼 화면 안의 한 영역에 쓴다.
 * - layout  : 'desktop' | 'mobile'      (list 전용, 기본 'desktop')
 * - action  : ReactNode                 (ActionButton 또는 ActionMenu)
 *
 * 가로 가운데 정렬과 좌우 여백(16)만 맡는다. 배경과 위아래 위치는 화면이 정한다.
 *
 * @example 첨삭 내역 없음
 * ```tsx
 * <EmptyState message={'아직 진행된 첨삭이 없어요.\n지원 상황에 딱 맞는 첨삭을 경험해보세요!'} />
 * <EmptyState layout="mobile" message={'아직 진행된 첨삭이 없어요.\n지원 상황에 딱 맞는 첨삭을 경험해보세요!'} />
 * ```
 *
 * @example 검색 결과 없음. 검색어는 유지하고, 목록을 감싼 요소가 변화를 알린다.
 * ```tsx
 * <div aria-live="polite">
 *   {items.length === 0 && <EmptyState message="앗, 일치하는 결과가 없어요." />}
 * </div>
 * ```
 *
 * @example 경험 그룹 · 활동 내용 없음
 * ```tsx
 * <EmptyState
 *   type="section"
 *   message="아직 이 그룹 안에 정리된 활동이 없어요."
 *   action={
 *     <ActionButton size="xl" variant="elevated" icon={<PlusIcon />}>새로운 활동 추가</ActionButton>
 *   }
 * />
 *
 * // 추가할 템플릿을 고르는 경우
 * <EmptyState
 *   type="section"
 *   message="아직 이 활동 안에 정리된 블록이 없어요."
 *   action={
 *     <ActionMenu
 *       title="템플릿 선택"
 *       items={items}
 *       trigger={(props) => (
 *         <ActionButton {...props} size="m" variant="neutralOutline">새로운 블록 추가</ActionButton>
 *       )}
 *     />
 *   }
 * />
 * ```
 */
export { EmptyState } from '@bud-design/ui';
export type {
  EmptyStateLayout,
  EmptyStateProps,
  EmptyStateType,
} from '@bud-design/ui';
