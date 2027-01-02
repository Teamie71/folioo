import { color, text, vars } from '@bud-design/tokens';

import { MainLogoSymbolIcon } from '@/components/bud/Icons';
import { Icon } from '@/components/ui/icon';

export default function NotFoundClientMobile() {
  return (
    <div className='flex min-h-[calc(100dvh-3.5rem)] flex-col items-center justify-center px-[1rem] pb-[2rem]'>
      <div className='flex w-full max-w-[32.9375rem] flex-col items-center text-center'>
        <Icon
          svg={<MainLogoSymbolIcon />}
          color={vars.color.icon.primary}
          size={80}
          className='opacity-20'
        />

        <h1 className={`${text.header.h4} mt-[1.25rem] max-w-full`}>
          앗, 페이지를 찾을 수 없어요.
        </h1>

        <p className={`${text.caption.caption1.regular} mt-[1.25rem]`}>
          잠시 후 다시 시도하거나, 메인 페이지로 이동해 주세요.
          <br />
          문제가 계속될 경우
          <br />
          <a
            href='mailto:teamie0701@gmail.com'
            className={`${color.text.link} underline underline-offset-[0.3125rem]`}
          >
            teamie0701@gmail.com
          </a>
          으로 문의해 주세요.
        </p>
      </div>
    </div>
  );
}
