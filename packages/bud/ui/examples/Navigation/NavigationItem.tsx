/**
 * NavigationItem (BUD: @bud-design/ui)
 *
 * 상위 메뉴에서 href와 활성 기준 경로를 별도로 관리하고 판정된 값을 current로 전달한다.
 * Row는 기본 레이아웃이다. Icon은 목적지 이름과 서비스 아이콘, 아이콘 크기(px)를 전달한다.
 * 누르는 동안 Horizontal은 라벨이, Row는 배경색이 바뀌며 라벨·아이콘이 각각 줄어든다. Icon은 안쪽 아이콘이 줄어든다.
 * 준비중인 Row는 availability="unavailable"을 사용한다. 문구를 표시할 때만 statusLabel을 전달한다.
 * 새로고침 없이 이동하려면 `linkComponent`에 `next/link` 같은 라우터 링크를 전달한다.
 *
 * @example PC 상단바
 * <NavigationItem layout="horizontal" label="직무 찾기" href="/recommendation" current />
 *
 * @example 펼친 사이드바와 모바일 메뉴
 * <NavigationItem label="직무 찾기" href="/recommendation" leadingIcon={JobSearchIcon} />
 *
 * @example 접힌 사이드바
 * <NavigationItem
 *   layout="icon"
 *   label="직무 찾기"
 *   href="/recommendation"
 *   leadingIcon={JobSearchIcon}
 *   iconSize={28}
 * />
 *
 * @example 준비중 라벨 표시
 * <NavigationItem availability="unavailable" label="직무 찾기" leadingIcon={JobSearchIcon} statusLabel="준비중" />
 */
export { NavigationItem } from '@bud-design/ui';
export type { NavigationItemLayout, NavigationItemProps } from '@bud-design/ui';
