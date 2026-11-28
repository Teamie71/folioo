'use client';

import { ShareIcon } from '@/components/icons';

import { Icon } from '@/components/ui/icon';
import { text, vars } from '@folioo/bud-tokens';

import { RecommendationShareBanner } from '../shared/RecommendationShareBanner';

export function RecommendationResult({ isShare }: { isShare: boolean }) {
  return (
    <div className='min-h-[100dvh] pb-[6.25rem]'>
      <div className='mx-auto w-[64rem]'>
        <header
          style={{ backgroundColor: vars.color.bg.secondary }}
          className='flex h-[2.625rem] items-center px-[8.6875rem]'
        >
          <h1
            className={text.header.h4}
            style={{ color: vars.color.text.selected }}
          >
            직무 찾기 결과
          </h1>
        </header>

        {isShare && <RecommendationShareBanner />}

        <div className='mx-auto w-[46.625rem]'>
          <p style={{ marginTop: '1.25rem' }} className={text.body.body2.bold}>
            userName님은...
          </p>
          <h2
            style={{ marginTop: '1.5rem', textAlign: 'center' }}
            className={text.header.h3}
          >
            일과 삶의 균형을 중시하는
            <br />
            체계형 인재
          </h2>

          <div className='mt-[2.5rem] flex items-center gap-[0.5rem]'>
            <span
              className={text.caption.caption1.bold}
              style={{ color: vars.color.text.selected }}
            >
              전공
            </span>
            <span className={text.caption.caption1.regular}>전공 결과</span>
          </div>

          <section className='mt-[2.5rem]'>
            <h3
              className={text.caption.caption1.bold}
              style={{ color: vars.color.text.selected }}
            >
              선호 근무 조건
            </h3>
            <div className='mt-[0.75rem] flex justify-center'></div>
          </section>

          <section className='mt-[2.5rem]'>
            <h3
              className={text.caption.caption1.bold}
              style={{ color: vars.color.text.selected }}
            >
              userName님께 딱 맞는 직무
            </h3>
            <div className='mt-[0.75rem]'></div>
          </section>

          <section className='mt-[2.5rem]'>
            <h3
              className={text.caption.caption1.bold}
              style={{ color: vars.color.text.selected }}
            >
              userName님께 딱 맞는 기업 형태
            </h3>
            <div className='mt-[0.75rem]'></div>
          </section>

          <section className='mt-[2.5rem]'>
            <h3 className={text.body.body2.bold}>
              모든 직무 준비의 시작, 경험 정리!
            </h3>
            <p
              style={{ marginTop: '0.25rem' }}
              className={text.caption.caption1.regular}
            >
              수업, 동아리, 아르바이트 경험도 모두 활용할 수 있어요.
            </p>
          </section>

          <p
            style={{ marginTop: '2.5rem', textAlign: 'center' }}
            className={text.caption.caption1.regular}
          >
            내 친구들의 맞춤 직무는 무엇일까요?
            <br />
            결과를 공유해 보세요!
          </p>

          <div className='mt-[2.5rem] flex items-center justify-center gap-[1rem]'>
            <button
              type='button'
              className='border-gray4 flex w-[9.75rem] cursor-pointer items-center justify-center gap-[0.375rem] rounded-[12px] border px-[0.625rem] py-[0.75rem]'
            >
              <Icon
                svg={<ShareIcon />}
                size={16}
                color={vars.color.icon.default}
              />
              <span className={text.caption.caption1.regular}>
                결과 공유하기
              </span>
            </button>
            <button
              type='button'

              className='border-gray4 flex w-[9.75rem] cursor-pointer items-center justify-center rounded-[12px] border px-[0.625rem] py-[0.75rem]'
            >
              <span className={text.caption.caption1.regular}>
                테스트 다시하기
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
