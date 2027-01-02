import { CorrectionPortfolioIcon } from '@/components/bud/Icons';
import { Icon } from '@/components/ui/icon';
import { color, radius, text, vars } from '@bud-design/tokens';

const DESCRIPTION = (
  <>
    지원하는 포지션에 딱 맞는 서류를 만들 수 있도록,
    <br />
    AI 컨설턴트가 포트폴리오를 첨삭해드려요.
  </>
);

const EMPTY_MESSAGE = (
  <>
    아직 진행된 첨삭이 없어요.
    <br />
    지원 상황에 딱 맞는 첨삭을 경험해보세요!
  </>
);

// BUD 글자 스타일은 폭에 따라 바꿀 수 없어, 크기가 다른 글자는 모바일용과 PC용을 나눠 그린다.
export function CorrectionMain() {
  return (
    <div className='w-full md:flex md:flex-col md:gap-[4.5rem] md:pb-[6.25rem]'>
      <header
        className={`${color.bg.secondary} w-full px-[1rem] py-[1.5rem] md:flex md:min-h-[15.625rem] md:items-center md:py-0`}
      >
        <div className='mx-auto flex w-full max-w-[66rem] flex-col gap-[1rem] md:gap-[1.25rem]'>
          <div className='flex items-center gap-[1rem] max-md:hidden'>
            <Icon
              svg={<CorrectionPortfolioIcon />}
              size={32}
              color={vars.color.icon.strong}
            />
            <h1 className={text.header.h3}>포트폴리오 첨삭</h1>
          </div>
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary} md:hidden`}
          >
            {DESCRIPTION}
          </p>
          <p
            className={`${text.body.body1.regular} ${color.text.secondary} max-md:hidden`}
          >
            {DESCRIPTION}
          </p>
          <p
            className={`${text.caption.caption1.regular} ${color.bg.default} ${color.text.link} ${radius.md} py-[0.5rem] text-center md:hidden`}
          >
            새로운 포트폴리오 첨삭은 PC에서만 할 수 있어요.
          </p>
        </div>
      </header>

      <section className='mx-auto w-full max-w-[68rem] px-[1rem] pt-[2rem] pb-[6.25rem] md:py-0'>
        <h2 className={`${text.header.h4} md:hidden`}>나의 첨삭</h2>
        <h2 className={`${text.header.h3} max-md:hidden`}>나의 첨삭</h2>
        <p
          className={`${text.body.body2.bold} ${color.text.unactive} mt-[3.25rem] text-center md:hidden`}
        >
          {EMPTY_MESSAGE}
        </p>
        <p
          className={`${text.header.h5} ${color.text.unactive} mt-[3.25rem] text-center max-md:hidden`}
        >
          {EMPTY_MESSAGE}
        </p>
      </section>
    </div>
  );
}
