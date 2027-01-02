'use client';

import { useState, useSyncExternalStore } from 'react';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(listener: () => void) {
  const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
  mediaQuery.addEventListener('change', listener);
  return () => mediaQuery.removeEventListener('change', listener);
}

/**
 * 영상이 저절로 재생되지 않을 때만 재생 버튼을 보여 준다. 결과를 Video에 그대로 넘긴다.
 * 모션 줄이기를 켰거나 브라우저가 자동 재생을 막은 경우다.
 */
export function useAutoPlayFallback() {
  const [isBlocked, setIsBlocked] = useState(false);
  const isMotionReduced = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  );

  return {
    showPlaybackControl: isMotionReduced || isBlocked,
    onAutoPlayBlocked: () => setIsBlocked(true),
  };
}
