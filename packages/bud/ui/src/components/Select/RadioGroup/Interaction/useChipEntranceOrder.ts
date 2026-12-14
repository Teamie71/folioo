import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { staggerProperty, staggerStep } from './ChipEntrance.css';

/**
 * 보기가 나타나는 무작위 순서. 서버와 첫 렌더는 같은 결과(순서 없음)를 내고, 화면에 붙은 뒤 섞는다.
 * 보기는 설명이 끝난 뒤(약 1.6초) 나타나므로, 그 전에 순서가 정해지면 지연만 바뀐다.
 */
export function useChipEntranceOrder(count: number, enabled: boolean) {
  const [order, setOrder] = useState<number[] | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const next = Array.from({ length: count }, (_, index) => index);
    for (let index = next.length - 1; index > 0; index--) {
      const swap = Math.floor(Math.random() * (index + 1));
      [next[index], next[swap]] = [next[swap], next[index]];
    }
    setOrder(next);
  }, [count, enabled]);

  return (index: number): CSSProperties | undefined => {
    if (!enabled || order?.length !== count) return undefined;
    return { [staggerProperty]: `${order[index] * staggerStep}ms` } as CSSProperties;
  };
}
