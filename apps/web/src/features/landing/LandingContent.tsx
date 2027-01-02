'use client';

import { MotionConfig } from 'framer-motion';
import { LandingCorrectionSection } from './LandingCorrectionSection';
import { LandingCorrectionStepsSection } from './LandingCorrectionStepsSection';
import { LandingExperienceSection } from './LandingExperienceSection';
import { LandingFaqSection } from './LandingFaqSection';
import { LandingHeroSection } from './LandingHeroSection';
import { LandingRecommendationSection } from './LandingRecommendationSection';
import { LandingStartSection } from './LandingStartSection';

export function LandingContent() {
  return (
    <MotionConfig reducedMotion='user'>
      <div className='relative isolate overflow-clip'>
        <div
          aria-hidden='true'
          className='absolute inset-x-0 top-[6.25rem] -z-10 h-[27.5rem] bg-[linear-gradient(#ffffff00,#c4ccff_50%,#ffffff00)] opacity-50 blur-[3.125rem] md:-top-[5rem] md:bottom-0 md:h-auto md:bg-[linear-gradient(#ffffff00,#c4ccff_35%,#f2f4ff66_55%,#ffffff00)]'
        />
        <LandingHeroSection />
        <LandingRecommendationSection />
      </div>
      <LandingExperienceSection />
      <LandingCorrectionSection />
      <LandingCorrectionStepsSection />
      <LandingFaqSection />
      <LandingStartSection />
    </MotionConfig>
  );
}
