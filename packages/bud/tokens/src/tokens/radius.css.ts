// 이 파일은 scripts/generate-tokens.mjs가 figma/variables.json에서 생성했어요. 직접 수정하지 마세요.
import { style } from '@vanilla-extract/css';
import { semantic } from './semantic.css';

export const radius = {
  none: style({ borderRadius: semantic.radius.none }),
  "2xs": style({ borderRadius: semantic.radius["2xs"] }),
  xs: style({ borderRadius: semantic.radius.xs }),
  sm: style({ borderRadius: semantic.radius.sm }),
  md: style({ borderRadius: semantic.radius.md }),
  lg: style({ borderRadius: semantic.radius.lg }),
  xl: style({ borderRadius: semantic.radius.xl }),
  "2xl": style({ borderRadius: semantic.radius["2xl"] }),
  "3xl": style({ borderRadius: semantic.radius["3xl"] }),
  full: style({ borderRadius: semantic.radius.full }),
};
