'use client';

import { useEffect, useRef, useState } from 'react';

const RECOMMENDATION_INTRO_VIDEO_SRC = '/videos/recommendation-intro.mp4';
const RECOMMENDATION_INTRO_GIF_SRC = '/images/recommendation-intro.gif';
const ILLUSTRATION_CLASS = 'h-[17.5rem] w-[15.625rem] shrink-0 object-contain';

export function RecommendationLandingIllustration() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [useGif, setUseGif] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    const markBlocked = () => {
      if (!cancelled) setUseGif(true);
    };

    video.play().catch(markBlocked);
    video.addEventListener('error', markBlocked);

    return () => {
      cancelled = true;
      video.removeEventListener('error', markBlocked);
    };
  }, []);

  if (useGif) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={RECOMMENDATION_INTRO_GIF_SRC}
        alt=''
        className={ILLUSTRATION_CLASS}
        width={232}
        height={260}
        decoding='async'
        aria-hidden
      />
    );
  }

  return (
    <video
      ref={videoRef}
      src={RECOMMENDATION_INTRO_VIDEO_SRC}
      className={`${ILLUSTRATION_CLASS} outline-none [&::-webkit-media-controls]:!hidden [&::-webkit-media-controls-enclosure]:!hidden`}
      playsInline
      muted
      loop
      autoPlay
      preload='auto'
      controls={false}
      disablePictureInPicture
      disableRemotePlayback
      tabIndex={-1}
      controlsList='nodownload nofullscreen noremoteplayback noplaybackrate'
      aria-hidden
    />
  );
}
