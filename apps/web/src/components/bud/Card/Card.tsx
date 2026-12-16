/**
 * Card (@bud-design/ui)
 *
 * - surface="outline"은 기본값이며 바깥 title과 size="default" | "compact"를 지원한다.
 * - surface="elevated"는 기본 크기만 지원하며 안쪽 제목은 heading으로 지정한다.
 * - body는 기본 여백과 서체를 적용한다. 직접 구성한 children은 여백과 배치를 직접 지정한다.
 * - CardContent를 children으로 넣으면 기본 본문 스타일을 재사용할 수 있다.
 *
 * @example
 * <Card title="총평" body="성과를 수치로 표현해 보세요." />
 * <Card title="지원 기업명" size="compact" body="폴리오" />
 * <Card surface="elevated" heading="체계형(C)" body="자료를 정리하는 일을 좋아합니다." />
 * <Card title="강조 포인트"><CardContent>가입 완료율을 강조해 주세요.</CardContent></Card>
 * <Card title="활동 상세"><ActivityDetail /></Card>
 */
export { Card, CardContent } from '@bud-design/ui';
export type {
  CardContentOptions,
  CardContentProps,
  CardProps,
  CardSize,
  CardSurface,
} from '@bud-design/ui';
