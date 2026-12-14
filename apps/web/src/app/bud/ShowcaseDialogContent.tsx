import { useRef, useState } from 'react';
import Link from 'next/link';
import { color, text, vars } from '@bud-design/tokens';

import { TextButton } from '@/components/bud/Button/TextButton';
import {
  ChevronRightIcon,
  KakaoIcon,
  ProfileDefaultAccountIcon,
  ProfileEditNameIcon,
  ProfileKakaoAccountIcon,
  ProfileNaverAccountIcon,
  ProfileSaveNameIcon,
} from '@/components/bud/Icons';

type ProfileVariant = 'view' | 'editing' | 'kakao' | 'naver';

const profiles = {
  view: {
    name: '일이삼사오육칠팔구십일이삼사오육칠팔구십일이삼사오',
    accounts: [
      { Icon: ProfileKakaoAccountIcon, email: 'abcfolioo@daum.net' },
      { Icon: ProfileNaverAccountIcon, email: 'abcfolioo@naver.com' },
    ],
  },
  editing: {
    name: '이름이름이름',
    accounts: [
      { Icon: ProfileDefaultAccountIcon, email: 'abcfolioo@gmail.com' },
    ],
  },
  kakao: {
    name: '이름이름이름',
    accounts: [{ Icon: ProfileKakaoAccountIcon, email: 'abcfolioo@gmail.com' }],
  },
  naver: {
    name: '이름이름이름',
    accounts: [{ Icon: ProfileNaverAccountIcon, email: 'abcfolioo@naver.com' }],
  },
};

const profileLinks = [
  { href: '/tos', label: '서비스 이용약관' },
  { href: '/privacy', label: '개인정보 처리방침' },
  { href: '/marketing', label: '마케팅 정보 수신' },
];

export function ProfileExampleContent({
  variant,
}: {
  variant: ProfileVariant;
}) {
  const profile = profiles[variant];
  const [name, setName] = useState(profile.name);
  const [isEditing, setIsEditing] = useState(variant === 'editing');
  const [consented, setConsented] = useState(false);
  const nextFocus = useRef<'edit-button' | 'name-input' | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  return (
    <div className='flex flex-col gap-6'>
      <div className='flex flex-col gap-3 px-4 py-3 sm:px-7 sm:py-6'>
        <form
          className='flex min-w-0 items-center gap-3'
          onSubmit={(event) => {
            event.preventDefault();
            const nextName = nameInput.current?.value.trim();
            if (!nextName) return;
            setName(nextName);
            nextFocus.current = 'edit-button';
            setIsEditing(false);
          }}
        >
          {isEditing ? (
            <>
              <input
                ref={(input) => {
                  nameInput.current = input;
                  if (input && nextFocus.current === 'name-input') {
                    nextFocus.current = null;
                    input.focus();
                  }
                }}
                aria-label='이름'
                defaultValue={name}
                required
                className={`min-w-0 flex-1 rounded-md border px-3 py-1 ${color.border.button} ${text.body.body2.semibold}`}
              />
              <button
                key='save-name'
                type='submit'
                aria-label='이름 저장'
                className='grid size-8 shrink-0 place-items-center'
              >
                <ProfileSaveNameIcon aria-hidden='true' focusable={false} />
              </button>
            </>
          ) : (
            <>
              <p
                className={`min-w-0 flex-1 wrap-anywhere ${text.body.body2.semibold}`}
              >
                {name}
              </p>
              <button
                key='edit-name'
                ref={(button) => {
                  if (button && nextFocus.current === 'edit-button') {
                    nextFocus.current = null;
                    button.focus();
                  }
                }}
                type='button'
                aria-label='이름 수정'
                className='grid size-8 shrink-0 place-items-center'
                onClick={() => {
                  nextFocus.current = 'name-input';
                  setIsEditing(true);
                }}
              >
                <ProfileEditNameIcon
                  aria-hidden='true'
                  focusable={false}
                  style={{ color: vars.color.icon.default }}
                />
              </button>
            </>
          )}
        </form>
        {profile.accounts.map(({ Icon, email }) => (
          <p
            key={email}
            className={`flex items-center gap-3 ${text.body.body2.regular} ${color.text.secondary}`}
          >
            <Icon aria-hidden='true' focusable={false} className='shrink-0' />
            {email}
          </p>
        ))}
      </div>
      <div
        className={`flex flex-col rounded-[1.25rem] px-4 py-2 sm:px-7 ${color.bg.subtle}`}
      >
        {profileLinks.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            className='flex min-h-14 items-center justify-between gap-3'
          >
            {label}
            <ChevronRightIcon aria-hidden='true' />
          </Link>
        ))}
        <label className='flex min-h-14 items-center justify-between gap-3'>
          마케팅 정보 수신 동의
          <input
            type='checkbox'
            role='switch'
            checked={consented}
            onChange={(event) => setConsented(event.target.checked)}
            className='peer sr-only'
          />
          <span
            aria-hidden='true'
            className={`flex h-7 w-[3.25rem] shrink-0 items-center rounded-full px-1 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 ${consented ? `justify-end ${color.bg.primary}` : color.bg.unactive}`}
          >
            <span className={`size-5 rounded-full ${color.bg.default}`} />
          </span>
        </label>
        <Link
          href='/withdraw'
          className={`flex min-h-14 items-center justify-between gap-3 border-t ${color.border.divider} ${color.text.error}`}
        >
          회원 탈퇴
          <ChevronRightIcon className={color.text.default} aria-hidden='true' />
        </Link>
      </div>
    </div>
  );
}

const traits = [
  [
    '현장형 (R)',
    '분명하고, 체계적인 것을 좋아하고, 도구나 기계를 조작하는 활동이나 기술에 흥미가 있어요.',
  ],
  [
    '탐구형 (I)',
    '관찰적, 체계적이며 물리적, 생물학적, 문화적 현상의 창조적인 탐구를 수반하는 활동에 흥미가 있어요.',
  ],
  [
    '창작형 (A)',
    '예술적 창조와 표현, 변화와 다양성을 선호하고 틀에 박힌 것을 싫어하며 모호하고, 자유롭고, 상징적인 활동에 흥미가 있어요.',
  ],
  [
    '공감형 (S)',
    '타인의 문제를 듣고, 이해하고, 도와주고, 함께하는 활동에 흥미가 있어요.',
  ],
  [
    '추진형 (E)',
    '조직의 목적과 경제적인 이익을 얻기 위해 타인을 지도, 계획, 통제, 관리하는 일과 그 결과로 얻어지는 명예, 인정, 권위에 흥미가 있어요.',
  ],
  [
    '체계형 (C)',
    '정해진 원칙과 계획에 따라 자료를 기록, 정리, 조직하는 일을 좋아하고 체계적인 작업환경에서 사무적, 계산적 능력을 발휘하는 활동에 흥미가 있어요.',
  ],
];

export function TypeTraitsContent({
  sampleOnly = false,
}: {
  sampleOnly?: boolean;
}) {
  const items = sampleOnly ? traits.slice(0, 1) : traits;
  return (
    <dl className='flex flex-col gap-3'>
      {items.map(([name, description]) => (
        <div key={name}>
          <dt className={text.caption.caption1.semibold}>{name}</dt>
          <dd>{description}</dd>
        </div>
      ))}
    </dl>
  );
}

export function KakaoConnectActions({ onClose }: { onClose: () => void }) {
  return (
    <div className='mx-auto flex w-full max-w-[19rem] flex-col items-center gap-5'>
      <button
        type='button'
        onClick={onClose}
        className={`flex min-h-10 w-full items-center justify-center gap-2 rounded-lg px-4 py-2 ${color.social.kakao} ${color.text.default} ${text.body.body2.semibold}`}
      >
        <KakaoIcon aria-hidden='true' />
        카카오톡에서 정리하기
      </button>
      <TextButton size='s' color='secondary' onClick={onClose}>
        나중에 하기
      </TextButton>
    </div>
  );
}
