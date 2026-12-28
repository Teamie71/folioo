/**
 * Accordion (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * - appearance: 'plain' | 'faq' | 'resultCard' (기본 'plain')
 * - plainLayout: 'default' | 'terms' | 'activity' | 'inline' (기본 'default'). 'plain' 외형에서만 지정한다.
 * - mode: 'single' | 'multiple' (기본 'single'). 열린 항목을 다시 누르면 닫힌다.
 * - value와 onValueChange로 펼침을 제어하거나 defaultValue로 비제어 초기값을 지정한다.
 *   Single은 항목 값 또는 null, Multiple은 항목 값의 배열을 쓴다. 초기값을 생략하면 모두 닫힌다.
 * - items: 고유한 value, title, content. 선택으로 leading, metadata, headerAction, disabled를 둔다.
 *   'terms'에서만 renderTermsLabel로 제목을 동의 컨트롤에 연결한다. disabled는 펼침 버튼에 적용한다.
 * - headingLevel: 문서 계층에 맞춘 2~6 (기본 3).
 *
 * @example 가입 약관. 동의와 펼침의 상태를 각각 관리한다.
 * ```tsx
 * import { useState } from 'react';
 * import { Accordion, Checkbox } from '@bud-design/ui';
 *
 * function AgreementExample() {
 *   const [agreed, setAgreed] = useState(false);
 *
 *   return (
 *     <Accordion
 *       mode="multiple"
 *       plainLayout="terms"
 *       items={[
 *         {
 *           value: 'service',
 *           title: '서비스 이용약관',
 *           metadata: '(필수)',
 *           content: <p>서비스 이용에 필요한 약관을 확인해 주세요.</p>,
 *           renderTermsLabel: (label) => (
 *             <Checkbox preset="agreement" label={label} checked={agreed} onCheckedChange={setAgreed} />
 *           ),
 *         },
 *       ]}
 *     />
 *   );
 * }
 * ```
 *
 * @example 다른 지원 조합
 * ```tsx
 * // FAQ. 장식 번호는 leading, 답변은 content로 전달한다.
 * <Accordion appearance="faq" items={questions} />
 *
 * // 추천. 아이콘은 leading, 적합도는 metadata, 카드 상세는 content로 전달한다.
 * <Accordion appearance="resultCard" mode="multiple" items={results} />
 *
 * // 모바일 경험. 화면에서 초기 항목을 선택하고 편집·더보기는 headerAction으로 연결한다.
 * <Accordion plainLayout="activity" mode="multiple" defaultValue={['overview']} items={sections} />
 *
 * // 인라인 토글. 배경·구분선 없이 제목 폭만큼 트리거를 배치한다 (예: 에이전트 선택된 경험).
 * <Accordion plainLayout="inline" items={[{ value: 'selected', title: '선택된 경험', content }]} />
 * ```
 */
export { Accordion } from '@bud-design/ui';
export type {
  AccordionAppearance,
  AccordionItem,
  AccordionPlainLayout,
  AccordionProps,
} from '@bud-design/ui';
