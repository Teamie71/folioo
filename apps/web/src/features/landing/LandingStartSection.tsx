import { text } from '@bud-design/tokens';
import { LandingLoginButton } from './LandingLoginButton';

export function LandingStartSection() {
  return (
    <section className='relative isolate overflow-clip pt-[13.8125rem] pb-[12.5rem] text-center md:pt-[28.75rem] md:pb-[25rem]'>
      <div
        aria-hidden='true'
        className='absolute top-[1.25rem] left-1/2 -z-10 h-[43.875rem] w-[142.5%] -translate-x-1/2 rounded-[50%] bg-[linear-gradient(#ffffffb3,#93b3f4_50%,#5060c5_75%)] opacity-40 blur-[3.125rem] md:top-[17.5rem] md:h-[101.4375rem] md:w-[120.3%]'
      />
      <h2
        className={`md:text-(length:--bud-typography-display-size)/(--bud-typography-display-line-height) ${text.header.h2}`}
      >
        지금,
        <br />
        경험을 서류로 바꾸세요.
      </h2>
      <LandingLoginButton className='mt-[3.75rem]'>
        무료로 사용하기
      </LandingLoginButton>
    </section>
  );
}
