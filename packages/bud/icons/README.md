# @bud-design/icons

BUD 디자인 시스템의 공용 SVG 아이콘 패키지입니다.

## 설치

```sh
pnpm add @bud-design/icons
```

`@bud-design/ui` CLI로 프로젝트에 아이콘 진입점(`src/components/bud/Icons/index.ts`)을 한 번에 설치할 수 있습니다.

```sh
pnpm exec bud-design add Icons
# 아이콘 목록 갱신 시
pnpm exec bud-design add Icons --overwrite
```

## 사용

```tsx
import { CloseIcon, ErrorIcon } from '@/components/bud/Icons';

<CloseIcon aria-hidden="true" focusable={false} />;
```

- 단색 아이콘은 `currentColor`를 사용하므로 부모 요소의 `color`를 상속합니다.
- 원본 SVG는 `svg/` 디렉토리에서, 설치용 re-export 템플릿은 `examples/Icons/index.ts`에서 관리합니다.
