import { ShareIcon } from '@/components/bud/Icons';
import { Icon } from '@/components/ui/icon';
import { color, radius, text, vars } from '@bud-design/tokens';
import { RecommendationTestInvitation } from './RecommendationTestInvitation';

export function RecommendationResult({
  isShare = false,
}: {
  isShare?: boolean;
}) {
  const buttonClassName = `${color.border.button} ${radius.lg} flex flex-1 md:w-[9.75rem] md:flex-none cursor-pointer items-center justify-center border px-[0.625rem] py-[0.75rem]`;

  return (
    <div className='mx-auto min-h-[calc(100dvh-3.5rem)] w-full max-w-[64rem] pb-[2.5rem] md:min-h-[100dvh] md:pb-[6.25rem]'>
      <header
        className={`${color.bg.secondary} flex h-[2.625rem] items-center max-md:hidden`}
      >
        <h1
          className={`${text.header.h4} ${color.text.selected} mx-auto w-full max-w-[46.625rem]`}
        >
          직무 찾기 결과
        </h1>
      </header>

      {isShare && <RecommendationTestInvitation />}

      <div
        className={`mx-auto w-full max-w-[46.625rem] max-md:px-[1rem] ${isShare ? 'max-md:pt-[1.25rem]' : 'max-md:pt-[0.75rem]'}`}
      >
        <p className={`${text.body.body2.semibold} md:hidden`}>
          USERNAME 님은...
        </p>
        <p className={`${text.body.body2.bold} mt-[1.25rem] max-md:hidden`}>
          userName님은...
        </p>
        <h2 className={`${text.header.h3} mt-[1.5rem] text-center`}>
          일과 삶의 균형을 중시하는
          <br />
          체계형 인재
        </h2>

        <div className='mt-[2.5rem] flex items-center gap-[0.5rem]'>
          <span
            className={`${text.caption.caption1.bold} ${color.text.selected}`}
          >
            전공
          </span>
          <span className={text.caption.caption1.regular}>
            전공<span className='max-md:hidden'> 결과</span>
          </span>
        </div>

        <section className='mt-[2.5rem]'>
          <h3
            className={`${text.caption.caption1.bold} ${color.text.selected}`}
          >
            선호 근무 조건
          </h3>
          <div className='mt-[0.75rem] flex justify-center'></div>
        </section>

        <section className='mt-[2.5rem]'>
          <h3
            className={`${text.caption.caption1.bold} ${color.text.selected}`}
          >
            userName님께 딱 맞는 직무
          </h3>
          <div className='mt-[0.75rem]'></div>
        </section>

        <section className='mt-[2.5rem]'>
          <h3
            className={`${text.caption.caption1.bold} ${color.text.selected}`}
          >
            userName님께 딱 맞는 기업 형태
          </h3>
          <div className='mt-[0.75rem]'></div>
        </section>

        <section className='mt-[2.5rem]'>
          <h3 className={text.body.body2.bold}>
            모든 직무 준비의 시작, 경험 정리!
          </h3>
          <p className={`${text.caption.caption1.regular} mt-[0.25rem]`}>
            수업, 동아리, 아르바이트 경험도 모두 활용할 수 있어요.
          </p>
        </section>

        <p
          className={`${text.caption.caption1.regular} mt-[2.5rem] text-center`}
        >
          내 친구들의 맞춤 직무는 무엇일까요?
          <br />
          결과를 공유해 보세요!
        </p>

        <div className='mt-[2.5rem] flex gap-[1rem] md:items-center md:justify-center'>
          <button type='button' className={`${buttonClassName} gap-[0.375rem]`}>
            <Icon
              svg={<ShareIcon />}
              size={16}
              color={vars.color.icon.default}
            />
            <span className={text.caption.caption1.regular}>결과 공유하기</span>
          </button>
          <button type='button' className={buttonClassName}>
            <span className={text.caption.caption1.regular}>
              테스트 다시하기
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
