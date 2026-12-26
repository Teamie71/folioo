/**
 * LinkCard (@bud-design/ui)
 *
 * - href, size, title, tag, date를 모두 지정한다. 카드 전체가 하나의 링크이며 제목이 링크 이름이다.
 * - size="default"는 PC 목록에서 사용하며 마우스를 올리면 그림자가 커진다.
 * - size="compact"는 모바일 목록에서 사용한다. 두 크기 모두 키보드 포커스를 표시한다.
 *
 * @example
 * <LinkCard size="default" href="/corrections/1" title="삼성SDI 포트폴리오" tag="영업 마케팅" date="2026-12-16" />
 * <LinkCard size="compact" href="/experiences/2" title="대중문화와 미디어 팀플" tag="기획" date="2026-12-08" />
 */
export { LinkCard } from '@bud-design/ui';
export type { LinkCardProps, LinkCardSize } from '@bud-design/ui';
