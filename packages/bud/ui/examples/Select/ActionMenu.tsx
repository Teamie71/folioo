/**
 * ActionMenu (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * 버튼을 열어 실행할 명령을 고른다. 값 하나를 고르는 필드는 SelectDropdown을 쓴다.
 *
 * Props:
 * - items         : { value, label, onSelect?, submenu?, submenuTitle? }[]
 *     submenu가 있으면 오른쪽에 꺾쇠가 붙고 하위 목록을 연다. submenuTitle은 하위 메뉴 제목
 * - trigger       : (props) => 버튼. 받은 props(ref · id · aria-* · onClick · onKeyDown)를 버튼에 모두 넘긴다
 * - title         : 메뉴 제목(caption1 · color/text/secondary, 패널과 spacing-2xs)
 * - density       : 'compact'(경험 메뉴, 기본) | 'regular'(상단 프로필 메뉴)
 * - submenuMode   : 'cascade'(PC, 옆 패널, 기본) | 'inline'(모바일, 같은 패널에서 다음 목록)
 * - side · align  : 트리거 기준으로 여는 쪽 bottom · top · left · right(기본 bottom), 정렬 start · center · end(기본 start)
 *     공간이 모자라면 반대쪽으로 열고, 화면 가장자리와 spacing-xs를 남긴다
 * - open · defaultOpen · onOpenChange : 열림 제어(문서 · 예시용. 처음부터 열어 둔 메뉴는 포커스를 가져가지 않는다)
 * - aria-label · aria-labelledby : 메뉴 이름. 둘 다 없으면 트리거 이름을 쓴다
 *
 * Compact: 행 32(좌우 spacing-xs · 상하 spacing-2xs) · 최소 너비 120 · 행 구분선 color/border/divider · shadow/chatCard.
 * Regular: 행 48(좌우 spacing-lg · 상하 spacing-sm) · 최소 너비 180 · 테두리 1px color/border/divider · shadow/dropdown.
 * Hover · 키보드 포커스 · 하위 메뉴 열림은 color/bg/hover로 200ms ease-out 동안 바뀐다(--bud-action-menu-hover-duration).
 * 행을 누르면 공통 눌림 모션(0.95)이 붙는다. 긴 라벨은 패널을 넓힌다.
 * 모션: 트리거 쪽에서 쏘듯 나오며 커진다(아래로 열면 위에서 아래로). 하위 메뉴는 부모 행 쪽에서 옆으로 나온다.
 *   inline 목록 전환은 모션이 없다. --bud-action-menu-enter-duration 등 CSS 변수로 조정한다.
 *
 * 키보드(WAI-ARIA 메뉴 버튼): 트리거에서 Enter · Space · ↓는 첫 행, ↑는 마지막 행으로 연다.
 * ↑ ↓ Home End 이동, → 하위 메뉴 열기, ← 하위 메뉴 닫기. Escape는 상위 행 또는 트리거에 포커스를 되돌린다.
 * Tab · Shift+Tab은 메뉴를 닫고 트리거를 기준으로 다음 · 이전 요소로 이동한다.
 * inline 하위 목록의 돌아가기 버튼으로 터치에서도 상위 목록에 복귀한다.
 * 고르면 실행 뒤 닫히고 포커스는 트리거로 돌아간다.
 *
 * 메뉴는 화면 기준(position: fixed)으로 뜬다. transform이 걸린 부모 안에서는 위치가 어긋날 수 있다.
 *
 * @example 경험 그룹 케밥 메뉴
 * ```tsx
 * <ActionMenu
 *   side="left"
 *   align="center"
 *   items={[
 *     { value: 'move', label: '그룹 이동', submenu: groups.map((g) => ({ value: g.id, label: g.name, onSelect: () => move(g.id) })) },
 *     { value: 'delete', label: '삭제', onSelect: remove },
 *   ]}
 *   trigger={(props) => (
 *     <IconButton {...props} size="s" aria-label="활동 더보기" icon={<KebabMenuIcon />} />
 *   )}
 * />
 * ```
 */
export { ActionMenu } from '@bud-design/ui';
export type {
  ActionMenuAlign,
  ActionMenuDensity,
  ActionMenuItem,
  ActionMenuProps,
  ActionMenuSide,
  ActionMenuSubmenuMode,
  ActionMenuTriggerProps,
} from '@bud-design/ui';
