import { color, primitive, radius, text } from '@folioo/bud-tokens';

export function CorrectionMainMobile() {
  return (
    <div className='w-full'>
      <div
        className={`${color.bg.secondary} flex flex-col gap-[1rem] px-[1rem] py-[1.5rem]`}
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
          className={`${text.caption.caption1.regular} ${color.bg.default} ${color.text.link} ${radius.md} py-[0.5rem] text-center`}
        >
          새로운 포트폴리오 첨삭은 PC에서만 할 수 있어요.
        </p>
      </div>

      <section className='px-[1rem] pt-[2rem] pb-[6.25rem]'>
        <h2 className={text.header.h4}>나의 첨삭</h2>
        <p
          className={`${text.body.body2.bold} ${color.text.unactive} mt-[3.25rem] text-center`}
        >
          아직 진행된 첨삭이 없어요.
          <br />
          지원 상황에 딱 맞는 첨삭을 경험해보세요!
        </p>
      </section>
    </div>
  );
}
