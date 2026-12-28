// 이 파일은 scripts/generate-tokens.mjs가 figma/variables.json에서 생성했어요. 직접 수정하지 마세요.
import { style } from '@vanilla-extract/css';
import { semantic } from './semantic.css';

export const color = {
  bg: {
    default: style({ backgroundColor: semantic.color.bg.default }),
    hover: style({ backgroundColor: semantic.color.bg.hover }),
    pressed: style({ backgroundColor: semantic.color.bg.pressed }),
    inverse: style({ backgroundColor: semantic.color.bg.inverse }),
    primary: style({ backgroundColor: semantic.color.bg.primary }),
    primaryHover: style({ backgroundColor: semantic.color.bg.primaryHover }),
    primaryPressed: style({ backgroundColor: semantic.color.bg.primaryPressed }),
    secondary: style({ backgroundColor: semantic.color.bg.secondary }),
    secondaryHover: style({ backgroundColor: semantic.color.bg.secondaryHover }),
    secondaryPressed: style({ backgroundColor: semantic.color.bg.secondaryPressed }),
    subtle: style({ backgroundColor: semantic.color.bg.subtle }),
    unactive: style({ backgroundColor: semantic.color.bg.unactive }),
    unselected: style({ backgroundColor: semantic.color.bg.unselected }),
    skeleton: style({ backgroundColor: semantic.color.bg.skeleton }),
    success: style({ backgroundColor: semantic.color.bg.success }),
    successLight: style({ backgroundColor: semantic.color.bg.successLight }),
    error: style({ backgroundColor: semantic.color.bg.error }),
    errorLight: style({ backgroundColor: semantic.color.bg.errorLight }),
  },
  text: {
    default: style({ color: semantic.color.text.default }),
    secondary: style({ color: semantic.color.text.secondary }),
    inverse: style({ color: semantic.color.text.inverse }),
    unactive: style({ color: semantic.color.text.unactive }),
    placeholder: style({ color: semantic.color.text.placeholder }),
    link: style({ color: semantic.color.text.link }),
    selected: style({ color: semantic.color.text.selected }),
    primary: style({ color: semantic.color.text.primary }),
    error: style({ color: semantic.color.text.error }),
  },
  border: {
    primary: style({ borderColor: semantic.color.border.primary }),
    placeholder: style({ borderColor: semantic.color.border.placeholder }),
    button: style({ borderColor: semantic.color.border.button }),
    divider: style({ borderColor: semantic.color.border.divider }),
    mapline: style({ borderColor: semantic.color.border.mapline }),
    focus: style({ borderColor: semantic.color.border.focus }),
    error: style({ borderColor: semantic.color.border.error }),
  },
  social: {
    kakao: style({ backgroundColor: semantic.color.social.kakao }),
    naver: style({ backgroundColor: semantic.color.social.naver }),
  },
};
