import { color, text, vars } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { MainLogoSymbolIcon } from '@/components/bud/Icons';
import { Icon } from '@/components/ui/icon';

const supportEmail = (
  <a
    href='mailto:teamie0701@gmail.com'
    className={`${color.text.link} underline underline-offset-[0.3125rem]`}
  >
    teamie0701@gmail.com
  </a>
);

/** 404와 화면 오류가 함께 쓰는 안내. 메인으로 갈 때는 오류가 남지 않도록 새로 불러온다. */
export function ErrorContent() {
  return (
    <>
      <div className='flex min-h-[100dvh] flex-col items-center justify-center px-[1rem] pb-[3.1875rem] text-center max-md:hidden'>
        <Icon
          svg={<MainLogoSymbolIcon />}
          color={vars.color.icon.primary}
          size={150}
          className='opacity-20'
        />
        <h1 className={`${text.display} mt-[3.75rem]`}>
          앗, 페이지를 찾을 수 없어요.
        </h1>
        <p className={`${text.body.body1.regular} mt-[2.5rem] mb-[5rem]`}>
          잠시 후 다시 시도하거나, 메인 페이지로 이동해 주세요.
          <br />
          문제가 계속될 경우 {supportEmail} 으로 문의해 주세요.
        </p>
        <ActionButton href='/' size='xl'>
          메인 페이지로 이동
        </ActionButton>
      </div>

      <div className='flex min-h-[calc(100dvh-3.5rem)] flex-col items-center justify-center px-[1rem] pb-[5.4375rem] text-center md:hidden'>
        <Icon
          svg={<MainLogoSymbolIcon />}
          color={vars.color.icon.primary}
          size={80}
          className='opacity-20'
        />
        <h1 className={`${text.header.h4} mt-[1.25rem]`}>
          앗, 페이지를 찾을 수 없어요.
        </h1>
        <p
          className={`${text.caption.caption1.regular} mt-[1.25rem] mb-[2.5rem]`}
        >
          잠시 후 다시 시도하거나, 메인 페이지로 이동해 주세요.
          <br />
          문제가 계속될 경우
          <br />
          {supportEmail} 으로 문의해 주세요.
        </p>
        <ActionButton href='/'>메인 페이지로 이동</ActionButton>
      </div>
    </>
  );
}
