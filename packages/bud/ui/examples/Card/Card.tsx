/**
 * Card (@bud-design/ui)
 *
 * - surface는 필수다. surface="outline"은 바깥 title과 size="default" | "compact"를 지원한다.
 * - surface="elevated"는 기본 크기만 지원한다.
 * - heading을 전달하면 표면 안 제목과 설명을 표시한다.
 * - body는 기본 여백과 서체를 적용한다. 직접 구성한 children은 여백과 배치를 직접 지정한다.
 * - CardContent를 children으로 넣으면 기본 본문 스타일을 재사용할 수 있다.
 *
 * @example
 * <Card surface="outline" title="총평" body="성과를 수치로 표현해 보세요." />
 * <Card surface="outline" title="지원 기업명" size="compact" body="폴리오" />
 * <Card surface="elevated" heading="체계형(C)" body="자료를 정리하는 일을 좋아합니다." />
 * <Card surface="outline" title="강조 포인트"><CardContent>가입 완료율을 강조해 주세요.</CardContent></Card>
 * <Card surface="outline" title="활동 상세"><ActivityDetail /></Card>
 */
export { Card, CardContent } from '@bud-design/ui';
export type {
  CardContentOptions,
  CardContentProps,
  CardProps,
  CardSize,
  CardSurface,
} from '@bud-design/ui';
