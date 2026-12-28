/**
 * Checkbox (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * Props:
 * - shape          : 'square' | 'circle'          (기본 'square', 약관·맵은 'circle')
 * - size           : 'default' | 'compact'        (기본 'default' body2/24px, 'compact' caption1/21px)
 * - preset         : 'agreement'                  (가입 약관의 28px 원형 표시)
 * - checked        : boolean | 'mixed'            (제어, 'mixed'는 묶음의 일부만 선택)
 * - defaultChecked : boolean                      (비제어 초기값)
 * - onCheckedChange: (checked: boolean) => void   (Mixed를 누르면 true)
 * - selectArea     : 'control' | 'label' | 'block' (기본 'label') 누를 수 있는 영역
 *     control: 체크 표시만. label(보이는 이름) 또는 aria-label 필수, description 선택
 *     label  : 체크 표시와 라벨까지. label 필수, description 선택(보조 문구는 눌리지 않음)
 *     block  : 감싼 블록 전체. children 필수, 이름은 aria-label(블록 제목)로 연결
 * - disabled       : boolean                      (기본 false)
 * - name · value · required 등 나머지는 실제 <input type="checkbox">에 전달된다.
 *
 * 표시와 라벨 사이 12, 라벨 body2/regular. 키보드 포커스는 color/border/focus 링.
 * 누르면 체크 표시만 0.95로 줄어든다. 라벨이나 블록 전체를 눌러도 줄어드는 것은 표시다.
 * 행 Hover 배경은 화면에서 필요할 때 조합한다.
 *
 * @example 조합
 * ```tsx
 * // 약관 개별 동의
 * <Checkbox preset="agreement" label="서비스 이용약관 (필수)" checked={agreed} onCheckedChange={setAgreed} />
 *
 * // 약관 전체 동의(일부만 동의하면 가로선)
 * <Checkbox preset="agreement" label="전체 동의하기" checked={allAgreed ? true : someAgreed ? 'mixed' : false} onCheckedChange={setAll} />
 *
 * // 체크 표시만 누르게 할 때(라벨 글자는 눌리지 않음)
 * <Checkbox selectArea="control" label="이 기기에 저장" checked={saved} onCheckedChange={setSaved} />
 *
 * // 맵 블록 선택(블록 전체가 선택 영역)
 * <Checkbox shape="circle" selectArea="block" aria-label={block.title} checked={selected} onCheckedChange={setSelected}>
 *   <MapBlock {...block} />
 * </Checkbox>
 * ```
 */
export { Checkbox } from '@bud-design/ui';
export type {
  CheckboxBlockProps,
  CheckboxChecked,
  CheckboxControlProps,
  CheckboxLabelProps,
  CheckboxProps,
  CheckboxSelectArea,
  CheckboxShape,
  CheckboxSize,
} from '@bud-design/ui';
