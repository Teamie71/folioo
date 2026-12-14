/**
 * Tabs (@bud-design/ui)
 *
 * - 각 item에 고유한 value, label, 대응하는 panel을 전달한다.
 * - appearance는 activity(기본), category, underline을 지원한다. Category는 세로다.
 * - value / onValueChange로 화면의 선택을 연결하거나 defaultValue로 초기 탭을 지정한다.
 * - Activity의 item.action과 listAction에 이름·아이콘·클릭을 넘긴다. 상태 점에는 status 문구를 지정한다.
 * - Underline은 title을 제공하면 너비가 충분할 때 라벨 아래 제목을 표시한다.
 *
 * @example
 * <Tabs aria-label="첨삭 결과" items={resultTabs} defaultValue="summary" />
 * <Tabs appearance="category" aria-label="PDF 카테고리" items={categories} />
 * <Tabs appearance="underline" aria-label="첨삭 단계" items={steps} value={step} onValueChange={setStep} />
 */
export { Tabs } from '@bud-design/ui';
export type {
  TabsAction,
  TabsAppearance,
  TabsItem,
  TabsOrientation,
  TabsProps,
} from '@bud-design/ui';
