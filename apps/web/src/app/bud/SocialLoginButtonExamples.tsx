import { type ReactNode } from 'react';
import { color, text } from '@bud-design/tokens';
import {
  SocialLoginButton,
  type SocialLoginButtonSocialType,
} from '@/components/bud/Button/SocialLoginButton';

function HeaderCell({ children }: { children: ReactNode }) {
  return (
    <th
      className={`${text.caption.caption1.semibold} ${color.text.secondary} px-[1rem] py-[0.75rem] text-left whitespace-nowrap`}
    >
      {children}
    </th>
  );
}

const services: { socialType: SocialLoginButtonSocialType; title: string }[] = [
  { socialType: 'kakao', title: 'Kakao' },
  { socialType: 'naver', title: 'Naver' },
];

/** Service × 상태. Hover·Pressed·Focus visible은 Default 열에서 입력으로 확인한다. */
export function SocialLoginButtonStateTable() {
  return (
    <div
      className={`overflow-x-auto rounded-[0.75rem] border ${color.border.divider}`}
    >
      <table className='w-full border-collapse'>
        <thead>
          <tr className={`border-b ${color.border.divider} ${color.bg.subtle}`}>
            <HeaderCell>Service</HeaderCell>
            <HeaderCell>Default · Hover · Pressed · Focus visible</HeaderCell>
            <HeaderCell>Disabled</HeaderCell>
          </tr>
        </thead>
        <tbody>
          {services.map(({ socialType, title }) => (
            <tr
              key={socialType}
              className={`border-b last:border-b-0 ${color.border.divider}`}
            >
              <th
                className={`${text.body.body2.semibold} px-[1rem] py-[1rem] text-left align-middle whitespace-nowrap`}
              >
                {title}
              </th>
              <td className='px-[1rem] py-[1rem]'>
                <div className='w-[19rem]'>
                  <SocialLoginButton socialType={socialType} />
                </div>
              </td>
              <td className='px-[1rem] py-[1rem]'>
                <div className='w-[19rem]'>
                  <SocialLoginButton socialType={socialType} disabled />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 로그인 화면 및 카카오톡 이동 모달 버튼 예시. */
export function SocialLoginButtonExamples() {
  return (
    <div className='flex flex-wrap items-start gap-6'>
      <section
        aria-label='로그인 화면'
        className={`flex flex-col items-start gap-3 rounded-lg border p-4 ${color.bg.default} ${color.border.divider}`}
      >
        <h4 className={text.body.body2.semibold}>로그인 화면</h4>
        <div className='flex w-[19rem] max-w-full flex-col gap-[0.75rem]'>
          <SocialLoginButton socialType='kakao' href='#social-login-button' />
          <SocialLoginButton socialType='naver' href='#social-login-button' />
        </div>
      </section>
      <section
        aria-label='카카오톡 이동 모달'
        className={`flex flex-col items-start gap-3 rounded-lg border p-4 ${color.bg.default} ${color.border.divider}`}
      >
        <h4 className={text.body.body2.semibold}>카카오톡 이동 모달 (v.3A)</h4>
        <div className='flex w-[19rem] max-w-full flex-col gap-[0.75rem]'>
          <SocialLoginButton socialType='kakao'>
            카카오톡에서 정리하기
          </SocialLoginButton>
        </div>
      </section>
    </div>
  );
}
