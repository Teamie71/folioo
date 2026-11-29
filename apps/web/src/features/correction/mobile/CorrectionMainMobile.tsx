import { primitive, text, vars } from '@folioo/bud-tokens';

export function CorrectionMainMobile() {
  return (
    <div className='w-full'>
      <div
        style={{ backgroundColor: vars.color.bg.secondary }}
        className='flex flex-col gap-[1rem] px-[1rem] py-[1.5rem]'
      >
        <p
          className={text.caption.caption1.regular}
          style={{ color: primitive.color.gray['700'] }}
        >
          지원하는 포지션에 딱 맞는 서류를 만들 수 있도록,
          <br />
          AI 컨설턴트가 포트폴리오를 첨삭해드려요.
        </p>
        <p
          className={`${text.caption.caption1.regular} py-[0.5rem] text-center`}
          style={{
            backgroundColor: vars.color.bg.default,
            color: vars.color.text.link,
            borderRadius: vars.radius.md,
          }}
        >
          새로운 포트폴리오 첨삭은 PC에서만 할 수 있어요.
        </p>
      </div>

      <section className='px-[1rem] pt-[2rem] pb-[6.25rem]'>
        <div className={text.header.h4}>
          <h2>나의 첨삭</h2>
        </div>
        <p
          className={`${text.body.body2.bold} mt-[3.25rem] text-center`}
          style={{ color: vars.color.text.unactive }}
        >
          아직 진행된 첨삭이 없어요.
          <br />
          지원 상황에 딱 맞는 첨삭을 경험해보세요!
        </p>
      </section>
    </div>
  );
}
