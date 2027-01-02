import { useId } from 'react';
import {
  CorrectionPortfolioIcon,
  ExperienceIcon,
  JobSearchIcon,
} from '@/components/bud/Icons';
import { Icon } from '@/components/ui/icon';

const SERVICE_ICONS = {
  recommendation: {
    ServiceIcon: JobSearchIcon,
    className: 'size-[3.625rem] md:size-[5.5625rem]',
    // 시안의 그라데이션은 도형보다 위에서 시작한다.
    gradient: { y1: -0.41, y2: 1 },
    gradientEndOffset: 1,
  },
  experience: {
    ServiceIcon: ExperienceIcon,
    className:
      'h-[3.75rem] w-[4rem] opacity-75 md:h-[6.25rem] md:w-[6.71875rem]',
    // 막대마다 그라데이션이 새로 시작하도록 막대와 간격(3:1)을 한 주기로 반복한다.
    gradient: { y1: 0, y2: 4 / 11, spreadMethod: 'repeat' },
    gradientEndOffset: 0.75,
  },
  correction: {
    ServiceIcon: CorrectionPortfolioIcon,
    className: 'size-[3.875rem] opacity-75 md:size-[6rem]',
    gradient: { y1: 0, y2: 1 },
    gradientEndOffset: 1,
  },
};

/** 메뉴와 같은 아이콘을 서비스 소개용 크기와 그라데이션으로 보여 준다. */
export function LandingServiceIcon({
  service,
}: {
  service: keyof typeof SERVICE_ICONS;
}) {
  const gradientId = useId();
  const { ServiceIcon, className, gradient, gradientEndOffset } =
    SERVICE_ICONS[service];

  return (
    <>
      <svg aria-hidden='true' width='0' height='0' className='absolute'>
        <linearGradient id={gradientId} x1='0' x2='0' {...gradient}>
          <stop stopColor='#3c69c3' />
          <stop offset={gradientEndOffset} stopColor='#a2aefb' />
        </linearGradient>
      </svg>
      <Icon
        // currentColor에는 단색만 넣을 수 있어 도형의 fill에 그라데이션을 지정한다.
        svg={
          <ServiceIcon
            preserveAspectRatio='none'
            className='[&_path]:fill-[inherit]'
            style={{ fill: `url(#${gradientId})` }}
          />
        }
        className={className}
      />
    </>
  );
}
