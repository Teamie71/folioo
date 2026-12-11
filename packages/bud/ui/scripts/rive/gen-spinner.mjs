#!/usr/bin/env node
// Rive 원본(.riv)에서 스피너 SVG 컴포넌트와 CSS 애니메이션을 만든다.
//
//   pnpm --filter @bud-design/ui gen:spinner          # 생성
//   pnpm --filter @bud-design/ui gen:spinner --check  # 생성 결과가 커밋된 파일과 같은지만 확인
//
// .riv의 도형·키프레임·easing 값을 그대로 옮긴다. 생성기가 모르는 Rive 기능이 나오면
// 비슷하게 흉내 내지 않고 에러로 멈춘다. 그때는 이 생성기를 늘려야 한다.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';
import { readRiv } from './read-riv.mjs';

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');
const interactionDir = join(pkgRoot, 'src/components/Alert/Spinner/Interaction');
const rivDir = join(interactionDir, 'riv');
const generatedDir = join(interactionDir, 'generated');

/** 생성할 아트보드. 상태 머신의 reducedMotion이 켜지면 Reduced, 아니면 Spin을 재생하는 구조를 전제로 한다. */
const targets = [
  { riv: 'Spinner.riv', artboard: 'Spinner', component: 'SpinnerMotion' },
  { riv: 'SpinnerInline.riv', artboard: 'SpinnerInline', component: 'SpinnerInlineMotion' },
  { riv: 'SpinnerButton.riv', artboard: 'SpinnerButton', component: 'SpinnerButtonMotion' },
];

/** 원 근사에 쓰는 Rive 상수 (rive-runtime include/rive/math/circle_constant.hpp) */
const CIRCLE_CONSTANT = 0.552284749831;
const STROKE_CAP = ['butt', 'round', 'square'];
const STROKE_JOIN = ['miter', 'round', 'bevel'];
const INTERPOLATION = { hold: 0, linear: 1, cubic: 2 };
/** 트림 비율을 다룰 SVG pathLength. 0~1 비율에 곱해 대시 길이로 쓴다. */
const PATH_LENGTH = 100;
/** 속성 키 (rive-core-defs.json) */
const ROTATION_KEY = 15;
const OPACITY_KEY = 18;
const TRIM_START_KEY = 114;
const TRIM_END_KEY = 115;
const COLOR_VALUE_KEY = 37;
const STOP_COLOR_KEY = 38;
const BOOLEAN_PROPERTY_VALUE_KEY = 634;
/** 그라데이션 양 끝점. CSS @property 숫자 변수로 옮겨 Rive처럼 좌표를 직접 보간한다. */
const GRADIENT_KEYS = { startX: 42, startY: 33, endX: 34, endY: 35 };

/** 아트보드 안에서 무시해도 그림에 영향이 없는 객체 */
const ignoredTypes = new Set(['LayoutComponentStyle']);
const supportedTypes = new Set([
  'Node',
  'Shape',
  'Ellipse',
  'Stroke',
  'SolidColor',
  'LinearGradient',
  'GradientStop',
  'TrimPath',
  'CubicEaseInterpolator',
  ...ignoredTypes,
]);

const fail = (message) => {
  throw new Error(`[gen-spinner] ${message}`);
};

/** 기본값을 채운 속성. 클래스 상속 사슬을 따라 기본값을 모은다. */
function withDefaults(defs, object) {
  const chain = [];
  for (let cls = object.type; cls && defs.classes[cls]; cls = defs.classes[cls].parent)
    chain.unshift(cls);
  const props = {};
  for (const cls of chain) Object.assign(props, defs.classes[cls].defaults);
  return { ...props, ...object.props };
}

/** 파일 전체 객체 목록을 아트보드 단위로 나누고, 아트보드 안 객체 번호(parentId·objectId가 가리키는 값)를 매긴다. */
function sliceArtboard(file, defs, name) {
  const start = file.objects.findIndex((o) => o.type === 'Artboard' && o.props.name === name);
  if (start < 0) fail(`아트보드 ${name}이(가) 없다`);
  let end = file.objects.findIndex((o, i) => i > start && o.type === 'Artboard');
  if (end < 0) end = file.objects.length;
  const raw = file.objects.slice(start, end);

  const components = [];
  const animations = [];
  const bindings = new Map();
  const machineStart = raw.findIndex((o) => o.type === 'StateMachine');
  const stateMachine = machineStart < 0 ? [] : raw.slice(machineStart);
  let current = null;
  for (const object of machineStart < 0 ? raw : raw.slice(0, machineStart)) {
    if (object.type === 'LinearAnimation') {
      current = { ...withDefaults(defs, object), keyed: [] };
      animations.push(current);
    } else if (object.type === 'KeyedObject') {
      current.keyed.push({ objectId: object.props.objectId, properties: [] });
    } else if (object.type === 'KeyedProperty') {
      current.keyed.at(-1).properties.push({ propertyKey: object.props.propertyKey, frames: [] });
    } else if (object.type.startsWith('KeyFrame')) {
      if (object.type !== 'KeyFrameDouble') fail(`${object.type} 키프레임은 아직 지원하지 않는다`);
      current.keyed.at(-1).properties.at(-1).frames.push(withDefaults(defs, object));
    } else if (object.type === 'DataBindContext') {
      const { flags, propertyKey, sourcePathIds } = withDefaults(defs, object);
      // SVG 색 Props는 뷰 모델에서 도형으로 전달되는 기본 단방향 바인딩을 표현한다.
      if (flags !== 0) fail(`${name}의 색 바인딩은 flags=0만 지원한다 (flags=${flags})`);
      bindings.set(components.length - 1, {
        propertyKey,
        path: [...sourcePathIds],
      });
    } else if (object.type.startsWith('DataBind') || object.type.startsWith('Bindable')) {
      fail(`${object.type} 데이터 바인딩은 아직 지원하지 않는다`);
    } else {
      // 애니메이션 정의 사이에 끼는 보간기도 아트보드 객체로 센다(키프레임의 interpolatorId가 가리킨다).
      components.push({ ...object, props: withDefaults(defs, object) });
    }
  }
  return { artboard: components[0], components, animations, bindings, stateMachine };
}

/** DataBindContext.sourcePathIds 바이트 열을 varuint ID 목록으로 푼다. */
function decodePathIds(bytes) {
  if (!bytes?.length) return null;
  const ids = [];
  let p = 0;
  while (p < bytes.length) {
    let result = 0;
    let shift = 0;
    for (;;) {
      if (p >= bytes.length) return null;
      const byte = bytes[p++];
      result += (byte & 0x7f) * 2 ** shift;
      shift += 7;
      if (!(byte & 0x80)) break;
    }
    ids.push(result);
  }
  return ids;
}

function getViewModels(file) {
  const viewModels = [];
  for (const o of file.objects) {
    if (o.type === 'ViewModel') viewModels.push({ name: o.props.name, properties: [] });
    else if (o.type.startsWith('ViewModelProperty')) viewModels.at(-1).properties.push(o);
  }
  return viewModels;
}

/** CSS가 표현하는 한 레이어의 즉시 전환만 허용한다. 상태 ID와 애니메이션 ID는 각각 파일 내 순서다. */
function checkStateMachine(defs, artboard, objects, animations, viewModels) {
  const invalid = (message) => fail(`${artboard.name} 상태 머신: ${message}`);
  let index = 0;
  const peek = () => objects[index]?.type;
  const take = (type, { allow = [], require = {} } = {}) => {
    if (peek() !== type) invalid(`${type}이(가) 필요하다 (${peek() ?? '없음'})`);
    const object = objects[index++];
    const defaults = withDefaults(defs, { type, props: {} });
    for (const [key, value] of Object.entries(object.props)) {
      if (!allow.includes(key) && value !== (require[key] ?? defaults[key]))
        invalid(`${type}.${key} 값은 지원하지 않는다`);
    }
    const props = { ...defaults, ...object.props };
    for (const [key, value] of Object.entries(require)) {
      if (props[key] !== value) invalid(`${type}.${key}은(는) ${value}이어야 한다`);
    }
    return props;
  };

  if (artboard.defaultStateMachineId !== null && artboard.defaultStateMachineId !== 0)
    invalid('기본 상태 머신은 첫 번째여야 한다');
  take('StateMachine', { allow: ['name'] });
  take('StateMachineLayer', { allow: ['name'] });
  const states = [];
  while (index < objects.length) {
    const type = peek();
    if (!['AnyState', 'EntryState', 'ExitState', 'AnimationState'].includes(type))
      invalid(`${type}은(는) 지원하지 않는다`);
    const state = take(type, { allow: type === 'AnimationState' ? ['animationId'] : [] });
    const name = type === 'AnimationState' ? animations[state.animationId]?.name : type;
    if (!['AnyState', 'EntryState', 'ExitState', 'Spin', 'Reduced'].includes(name))
      invalid(`지원하지 않는 재생 대상: ${name ?? state.animationId}`);
    if (states.some((item) => item.name === name)) invalid(`${name} 상태가 중복된다`);

    if (type === 'AnyState' || type === 'ExitState') {
      states.push({ name });
      continue;
    }
    const { stateToId } = take('StateTransition', { allow: ['stateToId'] });
    if (type === 'EntryState') {
      states.push({ name, stateToId });
      continue;
    }

    take('TransitionViewModelCondition');
    take('BindablePropertyBoolean');
    const { sourcePathIds } = take('DataBindContext', {
      allow: ['sourcePathIds'],
      require: { propertyKey: BOOLEAN_PROPERTY_VALUE_KEY },
    });
    // 별도 변환기 없이 아트보드의 뷰 모델에서 직접 참조하는 경로([viewModelId, propertyId])만 지원한다.
    const pathIds = decodePathIds(sourcePathIds);
    const [viewModelId, propertyId] = pathIds ?? [];
    const property = viewModels[viewModelId]?.properties[propertyId];
    if (
      pathIds?.length !== 2 ||
      viewModelId !== artboard.viewModelId ||
      property?.type !== 'ViewModelPropertyBoolean' ||
      property.props.name !== 'reducedMotion'
    )
      invalid('전환 조건은 아트보드 뷰 모델의 reducedMotion이어야 한다');

    take('TransitionPropertyViewModelComparator');
    const { value } = take('TransitionValueBooleanComparator', { allow: ['value'] });
    states.push({ name, stateToId, value });
  }

  const transitions = [
    ['EntryState', 'Spin', undefined],
    ['Spin', 'Reduced', true],
    ['Reduced', 'Spin', false],
  ];
  for (const [from, to, value] of transitions) {
    const state = states.find((item) => item.name === from);
    if (states[state?.stateToId]?.name !== to || state?.value !== value)
      invalid(
        `${from} → ${to} 전환${value === undefined ? '' : ` (reducedMotion: ${value})`}이 필요하다`,
      );
  }
  if (states.length !== 5) invalid('AnyState와 ExitState가 필요하다');
}

const round = (value, digits = 6) => Number(value.toFixed(digits));
const toDeg = (rad) => round((rad * 180) / Math.PI, 5);

function ellipseCenter({ width, height, originX, originY, x = 0, y = 0 }) {
  return [x - originX * width + width / 2, y - originY * height + height / 2];
}

/** 원점과 선분 사이의 최단 거리. 투영점이 선분 밖에 있으면 가까운 끝점을 쓴다. */
function distanceToSegment([x, y], [endX, endY]) {
  const dx = endX - x;
  const dy = endY - y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(x, y);
  const t = Math.max(0, Math.min(1, -(x * dx + y * dy) / lengthSquared));
  return Math.hypot(x + t * dx, y + t * dy);
}

function ellipsePath(ellipse) {
  const { width, height } = ellipse;
  const rx = width / 2;
  const ry = height / 2;
  const [ox, oy] = ellipseCenter(ellipse);
  const k = CIRCLE_CONSTANT;
  const p = (px, py) => `${round(px, 4)} ${round(py, 4)}`;
  // Rive Ellipse::update와 같은 순서: 위 → 오른쪽 → 아래 → 왼쪽 (시계 방향)
  return [
    `M${p(ox, oy - ry)}`,
    `C${p(ox + rx * k, oy - ry)} ${p(ox + rx, oy - ry * k)} ${p(ox + rx, oy)}`,
    `C${p(ox + rx, oy + ry * k)} ${p(ox + rx * k, oy + ry)} ${p(ox, oy + ry)}`,
    `C${p(ox - rx * k, oy + ry)} ${p(ox - rx, oy + ry * k)} ${p(ox - rx, oy)}`,
    `C${p(ox - rx, oy - ry * k)} ${p(ox - rx * k, oy - ry)} ${p(ox, oy - ry)}`,
    'Z',
  ].join(' ');
}

function argbToCss(argb) {
  const a = ((argb >>> 24) & 255) / 255;
  const r = (argb >>> 16) & 255;
  const g = (argb >>> 8) & 255;
  const b = argb & 255;
  return a === 1 ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${round(a, 4)})`;
}

function generate(target, defs) {
  const rivPath = join(rivDir, target.riv);
  const file = readRiv(rivPath);
  const { artboard, components, animations, bindings, stateMachine } = sliceArtboard(
    file,
    defs,
    target.artboard,
  );
  const viewModels = getViewModels(file);
  checkStateMachine(defs, artboard.props, stateMachine, animations, viewModels);

  for (const [i, c] of components.entries()) {
    if (i === 0) continue;
    if (!supportedTypes.has(c.type))
      fail(`${target.artboard}의 ${c.type}(${c.props.name ?? i})은 아직 지원하지 않는다`);
  }
  const childrenOf = (index) =>
    components.flatMap((c, i) => (i > 0 && c.props.parentId === index ? [i] : []));
  const byName = (name) => {
    const matches = animations.filter((animation) => animation.name === name);
    if (matches.length !== 1) fail(`${target.artboard}에 ${name} 애니메이션이 하나 있어야 한다`);
    return matches[0];
  };
  const spin = byName('Spin');
  const reduced = byName('Reduced');
  const seconds = (animation) => round(animation.duration / animation.fps, 6);
  for (const animation of [spin, reduced]) {
    if (animation.loopValue !== 1) fail(`${animation.name} 애니메이션은 반복(loop)이어야 한다`);
    if (animation.speed !== 1) fail(`${animation.name} 애니메이션 속도는 1이어야 한다`);
    if (animation.enableWorkArea || animation.quantize)
      fail(`${animation.name}의 작업 영역과 프레임 단위 재생은 지원하지 않는다`);
    if (
      !Number.isFinite(animation.fps) ||
      animation.fps <= 0 ||
      !Number.isFinite(animation.duration) ||
      animation.duration <= 0 ||
      !Number.isFinite(seconds(animation)) ||
      seconds(animation) <= 0
    )
      fail(`${animation.name} 애니메이션의 fps와 duration은 유한한 양수여야 한다`);
  }

  /** objectId → { propertyKey → frames } */
  const keyedOf = (animation) => {
    const map = new Map();
    for (const keyed of animation.keyed) {
      const target = components[keyed.objectId];
      if (!target) fail(`${animation.name}: 키 대상 ${keyed.objectId}이(가) 없다`);
      for (const property of keyed.properties) {
        map.set(`${keyed.objectId}:${property.propertyKey}`, property.frames);
      }
    }
    return map;
  };
  const spinKeys = keyedOf(spin);
  const reducedKeys = keyedOf(reduced);
  const propertyName = (key) => defs.properties[key]?.name;
  /** 키프레임이 하나뿐인 트랙은 애니메이션 내내 그 값으로 멈춰 있다. */
  const isConstant = (frames) => frames?.length === 1;
  const baseValue = (objectId, propertyKey) => {
    const value = components[objectId].props[propertyName(propertyKey)];
    if (typeof value !== 'number')
      fail(`${components[objectId].type}.${propertyName(propertyKey)} 기본값이 없다`);
    return value;
  };
  /** 멈춘 자세: Reduced가 고정한 값, 없으면 객체의 기본값. 모션 줄이기와 첫 그림이 이 자세다. */
  const poseValue = (objectId, propertyKey) => {
    const frames = reducedKeys.get(`${objectId}:${propertyKey}`);
    return isConstant(frames) ? frames[0].value : baseValue(objectId, propertyKey);
  };
  const same = (a, b) => Math.abs(a - b) < 1e-6;
  /** Spin이 움직일 수 있는 속성 */
  const spinnable = {
    Node: ['rotation'],
    TrimPath: ['start', 'end'],
    LinearGradient: Object.keys(GRADIENT_KEYS),
  };
  /** 렌더러가 멈춘 자세(poseValue)에 반영하는 속성 */
  const poseSupported = {
    Node: ['rotation', 'opacity'],
    Shape: ['rotation', 'opacity'],
    TrimPath: ['start', 'end'],
    LinearGradient: Object.keys(GRADIENT_KEYS),
  };
  const supportsPose = (type, name) => (poseSupported[type] ?? []).includes(name);
  const describe = (key) => {
    const [objectId, propertyKey] = key.split(':').map(Number);
    const type = components[objectId].type;
    const name = propertyName(propertyKey);
    return { objectId, propertyKey, type, name, what: `${type}.${name}` };
  };
  for (const [key, frames] of spinKeys) {
    const { objectId, propertyKey, type, name, what } = describe(key);
    if (isConstant(frames)) {
      if (!supportsPose(type, name) && !same(frames[0].value, baseValue(objectId, propertyKey)))
        fail(`렌더러가 반영하지 않는 ${what} 고정 키는 기본값과 같아야 한다`);
      // Reduced에서 돌아올 때 값을 되돌리는 키. 기본 자세와 같아야 CSS가 따로 할 일이 없다.
      if (!same(frames[0].value, poseValue(objectId, propertyKey)))
        fail(`Spin이 고정한 ${what} 값이 멈춘 자세와 다르다`);
    } else {
      if (!(spinnable[type] ?? []).includes(name))
        fail(`Spin의 ${what} 애니메이션은 아직 지원하지 않는다`);
      // Rive는 상태가 바뀌어도 키 없는 속성을 되돌리지 않는다. Reduced가 자세를 고정해야 CSS와 같아진다.
      if (!isConstant(reducedKeys.get(key)))
        fail(`Reduced에 ${what}의 고정 자세(키프레임 하나)가 없다`);
    }
  }
  for (const [key, frames] of reducedKeys) {
    const { objectId, propertyKey, type, name, what } = describe(key);
    if (isConstant(frames)) {
      if (!supportsPose(type, name) && !same(frames[0].value, baseValue(objectId, propertyKey)))
        fail(`렌더러가 반영하지 않는 ${what} 고정 키는 기본값과 같아야 한다`);
      const spinFrames = spinKeys.get(key);
      if (!spinFrames && !same(frames[0].value, baseValue(objectId, propertyKey)))
        fail(`Reduced가 ${what}을(를) 바꾸지만 Spin은 그 값을 되돌리지 않는다`);
    } else {
      // 모션 줄이기에서는 위치·모양을 움직이지 않고 투명도만 바꾼다.
      if (what !== 'Node.opacity')
        fail(`Reduced의 ${what} 애니메이션은 지원하지 않는다 (투명도만 움직일 수 있다)`);
      if (!isConstant(spinKeys.get(key)))
        fail(`Spin에 ${what}의 고정 값(키프레임 하나)이 없다. 회전으로 돌아올 때 값이 남는다`);
    }
  }
  /** Rive 투명도(0~1)를 CSS opacity로 옮긴다. */
  const opacity = (value) => {
    if (value < 0 || value > 1) fail(`투명도 ${value}은(는) 0~1 범위가 아니다`);
    return round(value, 5);
  };

  const easingSpec = (frame) => {
    switch (frame.interpolationType) {
      case INTERPOLATION.linear:
      case INTERPOLATION.hold:
        return { type: frame.interpolationType };
      case INTERPOLATION.cubic: {
        const interpolator = components[frame.interpolatorId];
        if (interpolator?.type !== 'CubicEaseInterpolator')
          fail(`보간기 ${frame.interpolatorId}이(가) CubicEase가 아니다`);
        const { x1, y1, x2, y2 } = interpolator.props;
        if ([x1, x2].some((v) => v < 0 || v > 1))
          fail('cubic easing의 x 값은 0~1이어야 CSS로 옮길 수 있다');
        return { type: INTERPOLATION.cubic, points: [x1, y1, x2, y2] };
      }
      default:
        return fail(`보간 방식 ${frame.interpolationType}은(는) 아직 지원하지 않는다`);
    }
  };
  const easing = (frame) => {
    const spec = easingSpec(frame);
    if (spec.type === INTERPOLATION.linear) return 'linear';
    if (spec.type === INTERPOLATION.hold) return 'steps(1, end)';
    return `cubic-bezier(${spec.points.map((v) => round(v, 5)).join(', ')})`;
  };
  const sameEasing = (a, b) => {
    const specA = easingSpec(a);
    const specB = easingSpec(b);
    if (specA.type !== specB.type) return false;
    if (specA.type !== INTERPOLATION.cubic) return true;
    return specA.points.every((value, i) => value === specB.points[i]);
  };
  const checkBoundedEasing = (frame, what) => {
    const spec = easingSpec(frame);
    if (spec.type !== INTERPOLATION.cubic) return;
    const [, y1, , y2] = spec.points;
    if (![y1, y2].every((value) => value >= 0 && value <= 1))
      fail(`${what} easing은 0~1 범위를 벗어나는 보간을 지원하지 않는다`);
  };
  const percent = (animation, frame) => `${round((frame / animation.duration) * 100, 4)}%`;
  const checkFrames = (frames, what, animation) => {
    if (frames[0].frame !== 0 || frames.at(-1).frame !== animation.duration) {
      fail(
        `${animation.name}의 ${what} 키프레임은 0프레임과 마지막 프레임(${animation.duration})에 있어야 한다`,
      );
    }
  };
  /** 여러 키프레임으로 움직이는 트랙만 돌려준다. */
  const movingTrack = (keys, objectId, propertyKey) => {
    const frames = keys.get(`${objectId}:${propertyKey}`);
    return frames && !isConstant(frames) ? frames : undefined;
  };

  const keyframeBlocks = [];
  const styleBlocks = [];
  const usedColors = new Set();
  const varBlocks = [];
  let needsId = false;

  /**
   * 멈춘 자세(Reduced의 고정 값)를 기본으로 두고, 모션 줄이기를 켜지 않았으면 Spin을,
   * 켰으면 Reduced를 재생하는 클래스를 만든다(상태 머신의 reducedMotion 전환과 같다).
   * 트랙마다 @keyframes 하나. 키프레임 사이 easing은 Rive 키프레임의 보간 방식을 그대로 쓴다.
   * 반복의 마지막 키프레임에서 다음 반복 0프레임으로 넘어갈 때 Rive도 값을 끊고 처음으로 돌아간다. CSS infinite와 같다.
   */
  const addAnimatedStyle = (
    className,
    poseDecls,
    { spin: spinTracks = [], reduced: reducedTracks = [] },
  ) => {
    const media = [];
    for (const [query, animation, tracks] of [
      ['(prefers-reduced-motion: no-preference)', spin, spinTracks],
      ['(prefers-reduced-motion: reduce)', reduced, reducedTracks],
    ]) {
      if (!tracks.length) continue;
      const names = tracks.map((track, t) => {
        checkFrames(track.frames, className, animation);
        const name = `${className}${animation.name}${tracks.length > 1 ? t + 1 : ''}`;
        keyframeBlocks.push(
          `const ${name} = keyframes({\n${track.frames
            .map(
              (f, i) =>
                `  '${percent(animation, f.frame)}': { ${track.decl(f, i)}${i < track.frames.length - 1 ? `, animationTimingFunction: '${easing(f)}'` : ''} },`,
            )
            .join('\n')}\n});`,
        );
        return name;
      });
      media.push(
        `'${query}': { animation: \`${names.map((n) => `\${${n}} ${seconds(animation)}s infinite`).join(', ')}\` },`,
      );
    }
    const body = [poseDecls, media.length ? `'@media': {\n${media.join('\n')}\n}` : '']
      .filter(Boolean)
      .join(',\n');
    styleBlocks.push(`export const ${className} = style({
  '@layer': {
    [componentLayer]: {
      ${body},
    },
  },
});`);
  };

  /** 뷰 모델에 묶인 색은 colors 속성으로 받는다. CSS 변수를 그대로 넘길 수 있게 style로 건다. */
  const colorExpression = (paintIndex, propertyKey, fallback) => {
    const binding = bindings.get(paintIndex);
    if (!binding) return `'${argbToCss(fallback)}'`;
    if (binding.propertyKey !== propertyKey) fail('색 값 외 속성 바인딩은 지원하지 않는다');
    const pathIds = decodePathIds(binding.path);
    if (pathIds?.length !== 2) fail(`색 바인딩 경로 ${binding.path}는 직접 참조만 지원한다`);
    const [viewModelId, propertyId] = pathIds;
    const property = viewModels[viewModelId]?.properties[propertyId];
    if (viewModelId !== artboard.props.viewModelId || property?.type !== 'ViewModelPropertyColor')
      fail(`색 바인딩 경로 ${binding.path}가 아트보드 뷰 모델의 색 속성이 아니다`);
    const { name } = property.props;
    usedColors.add(name);
    return `colors.${name}`;
  };

  const renderNode = (index, depth) => {
    const node = components[index];
    const pad = '  '.repeat(depth);
    const children = childrenOf(index);
    const p = node.props;
    if (node.type === 'Node' || node.type === 'Shape') {
      const transform = [];
      if (p.x || p.y) transform.push(`translate(${round(p.x, 4)} ${round(p.y, 4)})`);
      if (p.scaleX !== 1 || p.scaleY !== 1)
        fail(`${p.name}: 크기 변형(scale)은 아직 지원하지 않는다`);
      const rotationFrames = movingTrack(spinKeys, index, ROTATION_KEY);
      const opacityFrames = movingTrack(reducedKeys, index, OPACITY_KEY);
      const poseRotation = poseValue(index, ROTATION_KEY);
      const poseOpacity = poseValue(index, OPACITY_KEY);
      const moving = rotationFrames || opacityFrames;
      const innerDepth = depth + (moving || poseRotation || poseOpacity !== 1 ? 2 : 1);
      let inner;
      const content =
        node.type === 'Shape'
          ? renderShape(index, innerDepth)
          : // Rive는 계층의 위쪽(파일에서 먼저 나온 객체)을 앞에 그린다. SVG는 나중 요소가 앞이라 뒤집는다.
            [...children]
              .reverse()
              .map((c) => renderNode(c, innerDepth))
              .filter(Boolean)
              .join('\n');
      if (moving) {
        const className = camel(`${p.name} motion`);
        const pose = [];
        if (rotationFrames || poseRotation)
          pose.push(`transform: 'rotate(${toDeg(poseRotation)}deg)'`);
        if (poseOpacity !== 1) pose.push(`opacity: ${opacity(poseOpacity)}`);
        addAnimatedStyle(className, pose.join(', '), {
          spin: rotationFrames
            ? [{ frames: rotationFrames, decl: (f) => `transform: 'rotate(${toDeg(f.value)}deg)'` }]
            : [],
          // Rive 투명도는 자식 칠에 곱해진다. 자식이 겹치지 않으면 그룹 opacity와 같다.
          reduced: opacityFrames
            ? [{ frames: opacityFrames, decl: (f) => `opacity: ${opacity(f.value)}` }]
            : [],
        });
        inner = `${pad}  <g className={styles.${className}}>\n${content}\n${pad}  </g>`;
      } else if (poseRotation || poseOpacity !== 1) {
        const attrs = [];
        if (poseRotation) attrs.push(`transform="rotate(${toDeg(poseRotation)})"`);
        if (poseOpacity !== 1) attrs.push(`opacity={${opacity(poseOpacity)}}`);
        inner = `${pad}  <g ${attrs.join(' ')}>\n${content}\n${pad}  </g>`;
      } else {
        inner = content;
      }
      const attr = transform.length ? ` transform="${transform.join(' ')}"` : '';
      const label = p.name ? `${pad}{/* ${p.name} */}\n` : '';
      return `${label}${pad}<g${attr}>\n${inner}\n${pad}</g>`;
    }
    if (ignoredTypes.has(node.type)) return '';
    return fail(`${node.type}(${p.name ?? index})을(를) 그릴 수 없다`);
  };

  const renderShape = (shapeIndex, depth) => {
    const pad = '  '.repeat(depth);
    const children = childrenOf(shapeIndex);
    const paths = children.filter((i) => components[i].type === 'Ellipse');
    const strokes = children.filter((i) => components[i].type === 'Stroke');
    const others = children.filter((i) => !paths.includes(i) && !strokes.includes(i));
    if (others.length)
      fail(
        `도형 안의 ${others.map((i) => components[i].type).join(', ')}은(는) 아직 지원하지 않는다`,
      );
    if (paths.length !== 1 || strokes.length !== 1)
      fail('도형 하나에 경로 하나와 선 하나만 지원한다 (채우기 없음)');
    const d = ellipsePath(components[paths[0]].props);
    const strokeIndex = strokes[0];
    const stroke = components[strokeIndex].props;
    if (!stroke.isVisible) return '';
    const strokeChildren = childrenOf(strokeIndex);
    const colorIndex = strokeChildren.find((i) => components[i].type === 'SolidColor');
    const gradientIndex = strokeChildren.find((i) => components[i].type === 'LinearGradient');
    const trimIndex = strokeChildren.find((i) => components[i].type === 'TrimPath');
    if ((colorIndex === undefined) === (gradientIndex === undefined))
      fail('선 색은 단색 하나 또는 선형 그라데이션 하나여야 한다');

    const attrs = [
      `d="${d}"`,
      'fill="none"',
      `style={{ stroke: ${
        gradientIndex === undefined
          ? colorExpression(colorIndex, COLOR_VALUE_KEY, components[colorIndex].props.colorValue)
          : "'#fff'"
      } }}`,
      `strokeWidth={${round(stroke.thickness, 4)}}`,
      `strokeLinecap="${STROKE_CAP[stroke.cap] ?? fail(`선 끝 ${stroke.cap}`)}"`,
      `strokeLinejoin="${STROKE_JOIN[stroke.join] ?? fail(`선 이음 ${stroke.join}`)}"`,
    ];

    if (trimIndex !== undefined) {
      const trim = components[trimIndex].props;
      if (trim.modeValue !== 1) fail('트림은 sequential 모드만 지원한다');
      if (trim.offset) fail('트림 offset은 아직 지원하지 않는다');
      const startFrames = movingTrack(spinKeys, trimIndex, TRIM_START_KEY);
      const endFrames = movingTrack(spinKeys, trimIndex, TRIM_END_KEY);
      const dash = (start, end) => {
        if (!(start >= 0 && start <= end && end <= 1))
          fail(`트림은 0 ≤ start ≤ end ≤ 1이어야 한다 (start=${start}, end=${end})`);
        // 보이는 구간: start ~ end. 간격을 전체 길이보다 길게 둬서 한 번만 그린다.
        return `strokeDasharray: '${round((end - start) * PATH_LENGTH, 5)} ${PATH_LENGTH * 2}', strokeDashoffset: '${round(-start * PATH_LENGTH, 5)}'`;
      };
      const className = camel(`${components[shapeIndex].props.name} trim`);
      const pose = dash(poseValue(trimIndex, TRIM_START_KEY), poseValue(trimIndex, TRIM_END_KEY));
      if (startFrames || endFrames) {
        if (!startFrames || !endFrames) fail('트림 start와 end는 함께 움직여야 한다');
        checkFrames(startFrames, 'trim.start', spin);
        if (
          startFrames.length !== endFrames.length ||
          startFrames.some(
            (f, i) =>
              f.frame !== endFrames[i].frame ||
              (i < startFrames.length - 1 && !sameEasing(f, endFrames[i])),
          )
        ) {
          // 대시 길이(end - start)와 위치(start)를 한 easing으로 옮기려면 두 값의 키프레임 시점과 easing이 같아야 한다.
          fail('트림 start와 end의 키프레임 시점·easing이 같아야 CSS 대시로 그대로 옮길 수 있다');
        }
        // 같은 0~1 진행률로 보간하면 구간 전체에서 start와 end의 범위와 순서가 유지된다.
        for (const frame of startFrames.slice(0, -1)) checkBoundedEasing(frame, '트림');
        addAnimatedStyle(className, pose, {
          spin: [{ frames: startFrames, decl: (f, i) => dash(f.value, endFrames[i].value) }],
        });
      } else {
        addAnimatedStyle(className, pose, {});
      }
      attrs.push(`pathLength={${PATH_LENGTH}}`, `className={styles.${className}}`);
    }
    const pathMarkup = (indent) =>
      `${indent}<path\n${attrs.map((a) => `${indent}  ${a}`).join('\n')}\n${indent}/>`;
    if (gradientIndex === undefined) return pathMarkup(pad);
    return renderGradientStroke(
      shapeIndex,
      gradientIndex,
      components[paths[0]].props,
      stroke,
      pathMarkup,
      pad,
    );
  };

  /**
   * SVG 그라데이션 좌표(x1·y1·x2·y2)는 CSS로 움직일 수 없다. 그래서
   * 1) 선은 마스크로만 쓰고(흰 선 = 보이는 영역),
   * 2) 그 위에 (0,0)→(1,0) 고정 그라데이션을 칠한 사각형을 깔고,
   * 3) 사각형 좌표계를 matrix(dx, dy, -dy, dx, x1, y1)로 옮겨 (0,0)을 시작점, (1,0)을 끝점에 맞춘다.
   * 끝점 좌표는 @property 숫자 변수로 보간한다. 움직이는 좌표는 키프레임 시점과 easing을 공유해야 한다.
   */
  const renderGradientStroke = (shapeIndex, gradientIndex, ellipse, stroke, pathMarkup, pad) => {
    const gradient = components[gradientIndex].props;
    if (gradient.opacity !== 1) fail('그라데이션 opacity는 1만 지원한다');
    for (const key of ['transformX', 'transformY', 'transformRotation'])
      if (gradient[key]) fail(`그라데이션 ${key}는 아직 지원하지 않는다`);
    if (gradient.transformScaleX !== 1 || gradient.transformScaleY !== 1)
      fail('그라데이션 transformScale은 아직 지원하지 않는다');
    const stops = childrenOf(gradientIndex)
      .filter((i) => components[i].type === 'GradientStop')
      .sort((a, b) => components[a].props.position - components[b].props.position);
    if (stops.length < 2) fail('그라데이션 색 지점이 둘 이상이어야 한다');
    needsId = true;
    const base = camel(`${components[shapeIndex].props.name}`);
    const frameClass = `${base}GradientFrame`;

    // 끝점 네 값을 @property 숫자 변수로 만든다.
    const vars = Object.fromEntries(
      Object.keys(GRADIENT_KEYS).map((name) => [
        name,
        `${base}Gradient${name[0].toUpperCase()}${name.slice(1)}`,
      ]),
    );
    for (const v of Object.values(vars))
      varBlocks.push(
        `const ${v} = createVar({ syntax: '<number>', inherits: false, initialValue: '0' });`,
      );
    const pointDecls = (valueOf) =>
      `vars: { ${Object.entries(vars)
        .map(([name, v]) => `[${v}]: '${round(valueOf(name), 5)}'`)
        .join(', ')} }`;
    const moving = Object.entries(GRADIENT_KEYS).flatMap(([name, key]) => {
      const frames = movingTrack(spinKeys, gradientIndex, key);
      return frames ? [[name, frames]] : [];
    });
    const tracks = moving.map(([name, frames]) => ({
      frames,
      decl: (f) => `vars: { [${vars[name]}]: '${round(f.value, 5)}' }`,
    }));
    const reference = tracks[0]?.frames ?? [];
    for (const { frames } of tracks) {
      if (
        frames.length !== reference.length ||
        frames.some(
          (frame, i) =>
            frame.frame !== reference[i].frame ||
            (i < frames.length - 1 && !sameEasing(frame, reference[i])),
        )
      )
        fail('그라데이션 좌표의 키프레임 시점·easing이 같아야 한다');
    }

    const stillOf = (name) => poseValue(gradientIndex, GRADIENT_KEYS[name]);
    const [centerX, centerY] = ellipseCenter(ellipse);
    const sample = (valueOf) => {
      const [sx, sy, ex, ey] = Object.keys(GRADIENT_KEYS).map((name) => round(valueOf(name), 5));
      if (![sx, sy, ex, ey].every(Number.isFinite)) fail('그라데이션 좌표는 유한한 수여야 한다');
      return { vector: [ex - sx, ey - sy], startDistance: Math.hypot(sx - centerX, sy - centerY) };
    };
    const framesByName = new Map(moving);
    const pose = sample(stillOf);
    const samples = reference.map((_, i) =>
      sample((name) => framesByName.get(name)?.[i].value ?? stillOf(name)),
    );
    let minLength = Math.min(...[pose, ...samples].map(({ vector }) => Math.hypot(...vector)));
    for (let i = 0; i < reference.length - 1; i++) {
      const frame = reference[i];
      if (
        Number.parseFloat(percent(spin, frame.frame)) >=
        Number.parseFloat(percent(spin, reference[i + 1].frame))
      )
        fail('그라데이션 키프레임 시점은 CSS에서 중복 없이 증가해야 한다');
      if (frame.interpolationType === INTERPOLATION.hold) continue;
      checkBoundedEasing(frame, '그라데이션');
      // 시작점이 함께 움직여도 (끝점 - 시작점)은 같은 비율로 두 벡터 사이를 움직인다.
      minLength = Math.min(minLength, distanceToSegment(samples[i].vector, samples[i + 1].vector));
    }
    if (minLength < 1) fail('그라데이션 끝점이 너무 가까워 사각형 범위를 정할 수 없다');
    const extent = Math.max(ellipse.width, ellipse.height) / 2 + stroke.thickness / 2 + 1;
    const reach =
      Math.max(...[pose, ...samples].map(({ startDistance }) => startDistance)) + extent;
    const span = Math.ceil(reach / minLength) + 1;
    // createVar 값은 이미 var(--…) 꼴이다.
    const v = (name) => `\${${vars[name]}}`;
    const dx = `calc(${v('endX')} - ${v('startX')})`;
    const dy = `calc(${v('endY')} - ${v('startY')})`;
    const ndy = `calc(${v('startY')} - ${v('endY')})`;
    addAnimatedStyle(
      frameClass,
      `${pointDecls(stillOf)}, transform: \`matrix(${dx}, ${dy}, ${ndy}, ${dx}, ${v('startX')}, ${v('startY')})\``,
      { spin: tracks },
    );

    const stopMarkup = stops
      .map((i) => {
        const stop = components[i].props;
        return `${pad}  <stop offset={${round(stop.position, 5)}} style={{ stopColor: ${colorExpression(i, STOP_COLOR_KEY, stop.colorValue)} }} />`;
      })
      .join('\n');
    const id = (suffix) => `{\`\${uid}-${base}-${suffix}\`}`;
    const url = (suffix) => `{\`url(#\${uid}-${base}-${suffix})\`}`;
    const ox = round(centerX - extent, 4);
    const oy = round(centerY - extent, 4);
    return [
      `${pad}<mask id=${id('mask')} maskUnits="userSpaceOnUse" x={${ox}} y={${oy}} width={${round(extent * 2, 4)}} height={${round(extent * 2, 4)}} style={{ maskType: 'alpha' }}>`,
      pathMarkup(`${pad}  `),
      `${pad}</mask>`,
      `${pad}<linearGradient id=${id('paint')} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={1} y2={0}>`,
      stopMarkup,
      `${pad}</linearGradient>`,
      `${pad}<g mask=${url('mask')}>`,
      `${pad}  <rect x={${-span}} y={${-span}} width={${span * 2}} height={${span * 2}} fill=${url('paint')} className={styles.${frameClass}} />`,
      `${pad}</g>`,
    ].join('\n');
  };

  const ab = artboard.props;
  if (ab.originX || ab.originY) fail('아트보드 원점이 0이 아닌 경우는 아직 지원하지 않는다');
  const body = [...childrenOf(0)]
    .reverse()
    .map((i) => renderNode(i, 3))
    .filter(Boolean)
    .join('\n');

  const source = `${target.riv} · 아트보드 ${target.artboard}`;
  const header = `// 이 파일은 scripts/rive/gen-spinner.mjs가 ${source}에서 만든다. 직접 고치지 않는다.\n// Rive에서 고친 뒤 .riv를 다시 내보내고 \`pnpm --filter @bud-design/ui gen:spinner\`를 실행한다.\n`;
  const colorType = [...usedColors].map((c) => `${c}: string`).join('; ');

  const tsx = `${header}${needsId ? "import { useId } from 'react';\n" : ''}import type { SVGProps } from 'react';
import * as styles from './${target.component}.css';

export type ${target.component}Props = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  /** Rive 뷰 모델의 색 속성. CSS 색 값(토큰 변수 포함)을 넘긴다. */
  colors: { ${colorType} };
};

export function ${target.component}({ colors, ...rest }: ${target.component}Props) {
${needsId ? "  // 마스크·그라데이션 id가 화면의 다른 스피너와 겹치지 않게 한다.\n  const uid = useId().replace(/[^\\w-]/g, '');\n" : ''}  return (
    <svg viewBox="0 0 ${round(ab.width, 4)} ${round(ab.height, 4)}" fill="none" aria-hidden focusable="false" {...rest}>
${body}
    </svg>
  );
}
`;

  const css = `${header}import { ${varBlocks.length ? 'createVar, ' : ''}keyframes, style } from '@vanilla-extract/css';
import { componentLayer } from '../../../../../layers.css';

// Spin: ${spin.duration}프레임 / ${spin.fps}fps = ${round(seconds(spin), 4)}초 반복.
// Reduced: ${reduced.duration}프레임 / ${reduced.fps}fps = ${round(seconds(reduced), 4)}초 반복. 자세는 멈추고 투명도만 바뀐다.
// 기본은 Reduced의 멈춘 자세다. 모션 줄이기를 켜지 않았으면 Spin을, 켰으면 Reduced를 재생한다
// (상태 머신의 reducedMotion → Reduced 전환과 같다).
${varBlocks.join('\n')}

${keyframeBlocks.join('\n\n')}

${styleBlocks.join('\n\n')}
`;
  return [
    { path: join(generatedDir, `${target.component}.tsx`), content: tsx },
    { path: join(generatedDir, `${target.component}.css.ts`), content: css },
  ];
}

function camel(text) {
  const words = text.split(/[^A-Za-z0-9]+/).filter(Boolean);
  return words
    .map((w, i) => (i === 0 ? w[0].toLowerCase() + w.slice(1) : w[0].toUpperCase() + w.slice(1)))
    .join('');
}

const defs = JSON.parse(readFileSync(new URL('./rive-core-defs.json', import.meta.url), 'utf8'));
const check = process.argv.includes('--check');
let stale = 0;
for (const target of targets) {
  for (const out of generate(target, defs)) {
    // 레포 Prettier 설정으로 맞춰 둬야 포맷터와 --check가 서로 다투지 않는다.
    const options = await prettier.resolveConfig(out.path);
    out.content = await prettier.format(out.content, { ...options, filepath: out.path });
    let current = null;
    try {
      current = readFileSync(out.path, 'utf8');
    } catch {
      // 아직 생성된 적 없는 파일
    }
    if (check) {
      if (current !== out.content) {
        stale++;
        console.error(`다시 생성해야 한다: ${basename(out.path)}`);
      }
    } else if (current !== out.content) {
      mkdirSync(dirname(out.path), { recursive: true });
      writeFileSync(out.path, out.content);
      console.log(`생성: ${out.path.slice(pkgRoot.length + 1)}`);
    } else {
      console.log(`변경 없음: ${out.path.slice(pkgRoot.length + 1)}`);
    }
  }
}
if (stale) {
  console.error('`pnpm --filter @bud-design/ui gen:spinner`로 다시 생성한다.');
  process.exit(1);
}
