import { ShareIcon } from '@/components/bud/Icons';
import { Icon } from '@/components/ui/icon';
import { color, radius, text, vars } from '@bud-design/tokens';
import { RecommendationShareBanner } from './RecommendationShareBanner';

export function RecommendationResult({
  isMobile = false,
  isShare = false,
}: {
  isMobile?: boolean;
  isShare?: boolean;
}) {
  const buttonClassName = `${color.border.button} ${radius.lg} flex ${isMobile ? 'flex-1' : 'w-[9.75rem]'} cursor-pointer items-center justify-center border px-[0.625rem] py-[0.75rem]`;

  return (
    <div
      className={
        isMobile
          ? 'min-h-[calc(100dvh-52px)] pb-[2.5rem]'
          : 'mx-auto min-h-[100dvh] w-full max-w-[64rem] pb-[6.25rem]'
      }
    >
      {!isMobile && (
        <header
          className={`${color.bg.secondary} flex h-[2.625rem] items-center`}
        >
          <h1
            className={`${text.header.h4} ${color.text.selected} mx-auto w-full max-w-[46.625rem]`}
          >
            직무 찾기 결과
          </h1>
        </header>
      )}

      {isShare && <RecommendationShareBanner />}

      <div
        className={
          isMobile
            ? `px-[1rem] ${isShare ? 'pt-[1.25rem]' : 'pt-[0.75rem]'}`
            : 'mx-auto w-full max-w-[46.625rem]'
        }
      >
        <p
          className={
            isMobile
              ? text.body.body2.semibold
              : `${text.body.body2.bold} mt-[1.25rem]`
          }
        >
          {isMobile ? 'USERNAME 님은...' : 'userName님은...'}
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
            {isMobile ? '전공' : '전공 결과'}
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

        <div
          className={`mt-[2.5rem] flex gap-[1rem] ${isMobile ? '' : 'items-center justify-center'}`}
        >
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
