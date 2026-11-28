'use client';

import { ShareIcon } from '@/components/icons';
import { Icon } from '@/components/ui/icon';
import { text, vars } from '@folioo/bud-tokens';

import { RecommendationShareBanner } from '../shared/RecommendationShareBanner';

export function RecommendationResultMobile({ isShare }: { isShare: boolean }) {
  return (
    <div className='min-h-[calc(100dvh-52px)] pb-[2.5rem]'>
      {isShare && <RecommendationShareBanner />}

      <div className={`px-[1rem] ${isShare ? 'pt-[1.25rem]' : 'pt-[0.75rem]'}`}>
        <p className={text.body.body2.semibold}>USERNAME 님은...</p>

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
            style={{ color: vars.color.text.selected }}
            className={text.caption.caption1.bold}
          >
            전공
          </span>
          <span className={text.caption.caption1.regular}>전공</span>
        </div>

        <section className='mt-[2.5rem]'>
          <h3
            style={{ color: vars.color.text.selected }}
            className={text.caption.caption1.bold}
          >
            선호 근무 조건
          </h3>
          <div className='mt-[0.75rem] flex justify-center'></div>
        </section>

        <section className='mt-[2.5rem]'>
          <h3
            style={{ color: vars.color.text.selected }}
            className={text.caption.caption1.bold}
          >
            userName님께 딱 맞는 직무
          </h3>
          <div className='mt-[0.75rem]'></div>
        </section>

        <section className='mt-[2.5rem]'>
          <h3
            style={{ color: vars.color.text.selected }}
            className={text.caption.caption1.bold}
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

        <div className='mt-[2.5rem] flex gap-[1rem]'>
          {/*  Todo 버튼 공통 컴포넌트로 변경하기 */}
          <button
            type='button'
            className='border-gray4 flex flex-1 cursor-pointer items-center justify-center gap-[0.375rem] rounded-[12px] border px-[0.625rem] py-[0.75rem]'
          >
            <Icon
              svg={<ShareIcon />}
              size={16}
              color={vars.color.icon.selected}
            />
            <span className={text.caption.caption1.regular}>결과 공유하기</span>
          </button>
          <button
            type='button'
            className='border-gray4 flex flex-1 cursor-pointer items-center justify-center gap-[0.375rem] rounded-[12px] border px-[0.625rem] py-[0.75rem]'
          >
            <span className={text.caption.caption1.regular}>
              테스트 다시하기
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
