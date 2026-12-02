import { CorrectionPortfolioIcon } from '@/components/icons';
import { Icon } from '@/components/ui/icon';
import { color, text, vars } from '@folioo/bud-tokens';

export function CorrectionMain() {
  return (
    <div className='flex flex-col gap-[4.5rem] pb-[6.25rem]'>
      <header
        className={`${color.bg.secondary} flex min-h-[15.625rem] w-full items-center px-[1rem]`}
      >
        <div className='mx-auto flex w-full max-w-[66rem] flex-col gap-[1.25rem]'>
          <div className='flex items-center gap-[1.125rem]'>
            <Icon
              svg={<CorrectionPortfolioIcon />}
              size={32}
              color={vars.color.icon.strong}
            />
            <h1 className={text.header.h3}>포트폴리오 첨삭</h1>
          </div>
          <p className={text.body.body1.regular}>
            지원하는 포지션에 딱 맞는 서류를 만들 수 있도록,
            <br />
            AI 컨설턴트가 포트폴리오를 첨삭해드려요.
          </p>
        </div>
      </header>

      <section className='mx-auto w-full max-w-[68rem] px-[1rem]'>
        <h2 className={text.header.h3}>나의 첨삭</h2>
        <p
          className={`${text.header.h5} ${color.text.unactive} mt-[3.25rem] text-center`}
        >
          아직 진행된 첨삭이 없어요.
          <br />
          지원 상황에 딱 맞는 첨삭을 경험해보세요!
        </p>
      </section>
    </div>
  );
}
