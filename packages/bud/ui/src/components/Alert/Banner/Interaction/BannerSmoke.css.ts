import { keyframes, style } from '@vanilla-extract/css';
import { componentLayer } from '../../../../layers.css';

/**
 * 배경 위에 얹는 안개 같은 연기. 배경 그라데이션은 그대로 두고, 거의 보이지 않을 만큼 은은하게 떠다닌다.
 * 이동 두 가지와 진하기가 서로 다른 주기로 느려졌다 빨라졌다 하며 겹쳐서, 같은 모양이 반복되어 보이지 않는다.
 * 모션 줄이기 설정을 켠 사용자에게는 연기가 멈춘 채로 보인다.
 * - `--bud-banner-smoke-duration` 연기가 한 번 떠가는 시간 (기본 18s, 길수록 느리다)
 * - `--bud-banner-smoke-opacity` 연기의 진하기 (기본 0.1)
 */
const smokeDuration = 'var(--bud-banner-smoke-duration, 18s)';
const smokeOpacity = 'var(--bud-banner-smoke-opacity, 0.1)';

/** 무늬 한 장의 크기. 상하좌우로 이어진다. */
const tileWidth = 1200;
const tileHeight = 160;
/** 결을 휘고 흐리게 할 때 무늬 바깥의 점까지 가져오므로, 그만큼 넓게 그린 뒤 잘라낸다. */
const bleed = { x: 200, y: 160 };
/** 연기가 떠다녀도 배너 가장자리가 비지 않도록 바깥까지 넓게 깐다. */
const overscan = { x: 480, y: 60 };

type Rgb = [number, number, number];
type Mist = {
  seed: number;
  /** 안개의 크기. 가로 값이 작을수록 옆으로 길게 퍼진다. */
  frequency: string;
  /** 떠다니는 시간의 배수 [이동, 크기가 변하는 이동, 진하기]. 서로 나누어떨어지지 않아야 겹침이 반복되지 않는다. */
  tempo: [number, number, number];
};

const mists: [Mist, Mist] = [
  { seed: 11, frequency: '.007 .022', tempo: [1, 1.63, 0.71] },
  { seed: 31, frequency: '.009 .026', tempo: [1.37, 0.89, 1.13] },
];

/** 연기 무늬. 그림은 한 번만 그려지고 위치·크기·진하기만 바뀐다. */
const mistTile = (rgb: Rgb, { seed, frequency }: Mist) => {
  const [r, g, b] = rgb.map((value) => (value / 255).toFixed(3));
  const area =
    `x='${-bleed.x}' y='${-bleed.y}' ` +
    `width='${tileWidth + bleed.x * 2}' height='${tileHeight + bleed.y * 2}'`;
  const noise = (baseFrequency: string, octaves: number, noiseSeed: number, result: string) =>
    `<feTurbulence type='fractalNoise' baseFrequency='${baseFrequency}' numOctaves='${octaves}' seed='${noiseSeed}' stitchTiles='stitch' x='0' y='0' width='${tileWidth}' height='${tileHeight}'/>` +
    `<feTile result='${result}'/>`;
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${tileWidth}' height='${tileHeight}'>` +
    `<filter id='s' filterUnits='userSpaceOnUse' ${area} color-interpolation-filters='sRGB'>` +
    noise(frequency, 3, seed, 'n') +
    noise('.006 .013', 2, seed + 5, 'w') +
    `<feColorMatrix in='n' values='0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 1 0 0 0 0'/>` +
    // 선이 생기지 않도록 좁은 구간을 뽑지 않고, 빈 곳에서 짙은 곳까지 완만하게 잇는다.
    `<feComponentTransfer><feFuncA type='table' tableValues='0 0 0 0 0 .05 .5 1 1 1 1'/></feComponentTransfer>` +
    `<feDisplacementMap in2='w' scale='120' xChannelSelector='R' yChannelSelector='G'/>` +
    `<feGaussianBlur stdDeviation='5'/>` +
    `</filter><rect ${area} filter='url(#s)'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};

// translate와 transform은 따로 움직일 수 있어서, 두 이동이 더해지며 방향과 속도가 계속 달라진다.
const wander = keyframes({
  from: { translate: '-210px -14px' },
  to: { translate: '230px 12px' },
});
const swirl = keyframes({
  from: { transform: 'translate(150px, 16px) scale(1.3) rotate(0.6deg)' },
  to: { transform: 'translate(-170px, -12px) scale(1) rotate(-0.6deg)' },
});
const breathe = keyframes({
  from: { opacity: 0.25 },
  to: { opacity: 1 },
});

/** 연기를 글자 뒤, 배경 위에 둔다. */
export const surface = style({
  '@layer': {
    [componentLayer]: { position: 'relative', isolation: 'isolate', overflow: 'hidden' },
  },
});

const smoke = (rgb: Rgb, fade: string, phase: number) => {
  const layer = (mist: Mist, offset: number) =>
    ({
      content: '',
      position: 'absolute',
      inset: `-${overscan.y}px -${overscan.x}px`,
      background: `${mistTile(rgb, mist)} center`,
      '@media': {
        '(prefers-reduced-motion: no-preference)': {
          animation: [wander, swirl, breathe]
            .map((name, index) => {
              const duration = `calc(${smokeDuration} * ${mist.tempo[index]})`;
              // 첫 화면부터 겹마다 다른 지점에 있도록 이미 진행된 상태에서 시작한다.
              const delay = `calc(${smokeDuration} * -${(offset + index * 0.37).toFixed(2)})`;
              return `${name} ${duration} ease-in-out ${delay} infinite alternate`;
            })
            .join(', '),
        },
      },
    }) as const;
  return style({
    '@layer': {
      [componentLayer]: {
        position: 'absolute',
        inset: 0,
        zIndex: -1,
        overflow: 'hidden',
        pointerEvents: 'none',
        opacity: smokeOpacity,
        WebkitMaskImage: fade,
        maskImage: fade,
        selectors: {
          '&::before': layer(mists[0], phase),
          '&::after': layer(mists[1], phase + 0.58),
        },
      },
    },
  });
};

// 배경 그라데이션을 따라 왼쪽은 노란빛, 오른쪽은 분홍빛 연기가 된다.
export const yellowSmoke = smoke(
  [240, 200, 90],
  'linear-gradient(90deg, #000 20%, transparent 75%)',
  0.2,
);
export const pinkSmoke = smoke(
  [222, 140, 222],
  'linear-gradient(270deg, #000 20%, transparent 75%)',
  1.45,
);
