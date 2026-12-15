import { vars } from '@bud-design/tokens';
import { createVar, keyframes, style } from '@vanilla-extract/css';
import { componentLayer } from '../../../../layers.css';

const startFrom = createVar();
const overshoot = createVar();
const reminderAnimation = createVar();
const liftEase = 'cubic-bezier(0.3, 0, 0.2, 1)';
const settleEase = 'cubic-bezier(0.28, 0, 0.32, 1)';

const riseAndSettle = keyframes({
  from: {
    translate: startFrom,
    animationTimingFunction: liftEase,
  },
  '53%': {
    translate: overshoot,
    animationTimingFunction: settleEase,
  },
  to: { translate: 'none' },
});

const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });

const attentionBounce = keyframes({
  from: {
    translate: 'none',
    animationTimingFunction: liftEase,
  },
  '8.5%': {
    translate: `0 calc(${vars.spacing.none} - ${vars.spacing['2xs']})`,
    animationTimingFunction: settleEase,
  },
  '16%': {
    translate: 'none',
    animationTimingFunction: liftEase,
  },
  '21%': {
    translate: `0 calc(${vars.spacing.none} - ${vars.spacing['3xs']})`,
    animationTimingFunction: settleEase,
  },
  '26.5%': { translate: 'none' },
  to: { translate: 'none' },
});

const entranceNames = `${riseAndSettle}, ${fadeIn}`;
const entranceDurations = '320ms, 100ms';

export const snackbarEntrance = style({
  '@layer': {
    [componentLayer]: {
      animationName: entranceNames,
      animationDuration: entranceDurations,
      animationIterationCount: 1,
      animationTimingFunction: 'ease-out',
      // 모션 감소 설정에서는 이동 키프레임을 제자리에 두고 페이드만 적용한다.
      // 애니메이션 이름을 유지해 설정 변경이나 레이아웃 전환으로 다시 재생되지 않게 한다.
      vars: { [startFrom]: 'none', [overshoot]: 'none' },
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          vars: {
            [startFrom]: `0 ${vars.spacing.sm}`,
            [overshoot]: `0 calc(${vars.spacing.none} - ${vars.spacing['3xs']})`,
          },
        },
      },
    },
  },
});

export const snackbarAttention = style({
  '@layer': {
    [componentLayer]: {
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          // 진입 후 2초마다 첫 번째보다 낮게 한 번 더 뛰고 쉰다.
          animationName: `${entranceNames}, ${reminderAnimation}`,
          animationDuration: `${entranceDurations}, 2s`,
          animationDelay: '0s, 0s, 2s',
          animationIterationCount: '1, 1, infinite',
          vars: { [reminderAnimation]: attentionBounce },
          selectors: {
            // 읽거나 조작할 때 제자리로 돌아오고, 포커스를 벗어나면 다시 2초를 센다.
            '&:focus-within': { vars: { [reminderAnimation]: 'none' } },
          },
        },
        '(prefers-reduced-motion: no-preference) and (hover: hover)': {
          selectors: {
            '&:hover': { vars: { [reminderAnimation]: 'none' } },
          },
        },
      },
    },
  },
});
