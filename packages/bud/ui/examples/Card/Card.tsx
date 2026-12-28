/**
 * Card (@bud-design/ui)
 *
 * - surface는 필수다.
 *   - 'outline': 테두리 패널. 바깥 title과 size="default" | "compact"를 지원한다.
 *   - 'elevated': 외부 그림자 카드(radius-lg).
 *   - 'bubble': 말풍선 표면(테두리·그림자 없음, 모서리 8/8/4/8, 최대 폭 320). footer 슬롯으로 복사 버튼·출처 메타를 둔다.
 *   - 'inset': 내·외부 그림자 카드(radius-2xl). 경험 선택 질문 카드 등 입체 패널에 사용한다.
 * - heading을 전달하면 표면 안 제목과 설명을 표시한다.
 * - body는 기본 여백과 서체를 적용한다. 직접 구성한 children은 여백과 배치를 직접 지정한다.
 * - CardContent를 children으로 넣으면 기본 본문 스타일을 재사용할 수 있다.
 *
 * @example
 * <Card surface="outline" title="총평" body="성과를 수치로 표현해 보세요." />
 * <Card surface="outline" title="지원 기업명" size="compact" body="폴리오" />
 * <Card surface="elevated" heading="체계형(C)" body="자료를 정리하는 일을 좋아합니다." />
 * <Card surface="bubble" body="핵심 성과만 정리해줘." footer="카카오톡에서 전송" />
 * <Card surface="inset" heading="어떤 경험을 정리할까요?" body="여러 개의 경험을 선택할 수 있어요." />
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
