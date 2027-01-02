import { text } from '@bud-design/tokens';
import Link from 'next/link';
import { ActionButton } from '@/components/bud/Button/ActionButton';

/** 기능 소개 구역의 머리말. 기능 이름, 제목, 시작 버튼을 보여준다. */
export function LandingIntroduction({
  label,
  title,
  action,
  href,
}: {
  label: string;
  title: string;
  action: string;
  href: string;
}) {
  return (
    <>
      <p
        className={`md:text-(length:--bud-typography-header-h4-size)/(--bud-typography-header-h4-line-height) md:font-bold ${text.body.body2.semibold}`}
      >
        {label}
      </p>
      <h2
        className={`mt-[1rem] whitespace-pre-line md:mt-[1.75rem] md:text-(length:--bud-typography-header-h1-size)/(--bud-typography-header-h1-line-height) ${text.header.h3}`}
      >
        {title}
      </h2>
      <ActionButton
        href={href}
        linkComponent={Link}
        variant='gradient'
        className='mt-[2.5rem] md:mt-[2rem]'
      >
        {action} <span aria-hidden='true'>→</span>
      </ActionButton>
    </>
  );
}
