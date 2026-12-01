import { text, vars } from '@folioo/bud-tokens';

import { MainLogoSymbolIcon } from '@/components/icons';
import { Icon } from '@/components/ui/icon';

export default function NotFoundClientMobile() {
  return (
    <div
      className='flex min-h-[100dvh] flex-col items-center justify-center px-[1rem] pb-[2rem]'
      style={{
        backgroundColor: vars.color.bg.default,
        color: vars.color.text.default,
      }}
    >
      <div className='flex w-full max-w-[32.9375rem] flex-col items-center text-center'>
        <Icon
          svg={<MainLogoSymbolIcon />}
          color={vars.color.icon.primary}
          size={80}
          className='opacity-20'
        />

        <div className={`${text.header.h4} mt-[1.25rem] max-w-full`}>
          <h1>앗, 페이지를 찾을 수 없어요.</h1>
        </div>

        <p className={`${text.caption.caption1.regular} mt-[1.25rem]`}>
          잠시 후 다시 시도하거나, 메인 페이지로 이동해 주세요.
          <br />
          문제가 계속될 경우
          <br />
          <a
            href='mailto:teamie0701@gmail.com'
            className='underline underline-offset-[0.3125rem]'
            style={{ color: vars.color.text.link }}
          >
            teamie0701@gmail.com
          </a>
          으로 문의해 주세요.
        </p>
      </div>
    </div>
  );
}
