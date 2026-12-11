import { CorrectionPortfolioIcon } from '@/components/bud/Icons';
import { Icon } from '@/components/ui/icon';
import { color, radius, text, vars } from '@bud-design/tokens';

export function CorrectionMain({ isMobile = false }: { isMobile?: boolean }) {
  return (
    <div
      className={
        isMobile ? 'w-full' : 'flex flex-col gap-[4.5rem] pb-[6.25rem]'
      }
    >
      <header
        className={`${color.bg.secondary} w-full px-[1rem] ${isMobile ? 'py-[1.5rem]' : 'flex min-h-[15.625rem] items-center'}`}
      >
        <div
          className={`flex flex-col ${isMobile ? 'gap-[1rem]' : 'mx-auto w-full max-w-[66rem] gap-[1.25rem]'}`}
        >
          {!isMobile && (
            <div className='flex items-center gap-[1rem]'>
              <Icon
                svg={<CorrectionPortfolioIcon />}
                size={32}
                color={vars.color.icon.strong}
              />
              <h1 className={text.header.h3}>포트폴리오 첨삭</h1>
            </div>
          )}
          <p
            className={`${isMobile ? text.caption.caption1.regular : text.body.body1.regular} ${color.text.secondary}`}
          >
            지원하는 포지션에 딱 맞는 서류를 만들 수 있도록,
            <br />
            AI 컨설턴트가 포트폴리오를 첨삭해드려요.
          </p>
          {isMobile && (
            <p
              className={`${text.caption.caption1.regular} ${color.bg.default} ${color.text.link} ${radius.md} py-[0.5rem] text-center`}
            >
              새로운 포트폴리오 첨삭은 PC에서만 할 수 있어요.
            </p>
          )}
        </div>
      </header>

      <section
        className={`px-[1rem] ${isMobile ? 'pt-[2rem] pb-[6.25rem]' : 'mx-auto w-full max-w-[68rem]'}`}
      >
        <h2 className={isMobile ? text.header.h4 : text.header.h3}>
          나의 첨삭
        </h2>
        <p
          className={`${isMobile ? text.body.body2.bold : text.header.h5} ${color.text.unactive} mt-[3.25rem] text-center`}
        >
          아직 진행된 첨삭이 없어요.
          <br />
          지원 상황에 딱 맞는 첨삭을 경험해보세요!
        </p>
      </section>
    </div>
  );
}
