'use client';

import { color, radius, text } from '@bud-design/tokens';
import Link from 'next/link';
import { Skeleton } from '@/components/bud/Alert/Skeleton';
import { ChevronRightIcon } from '@/components/bud/Icons';
import { Toggle } from '@/components/bud/Select/Toggle';
import { InlineTextEditor } from '@/components/bud/TextField/InlineTextEditor';
import {
  useProfile,
  useUpdateMarketingAgreement,
  useUpdateProfileName,
} from '@/hooks/useProfile';
import { SocialBadge } from './SocialBadge';

const POLICY_LINKS = [
  { label: '서비스 이용약관', href: '/tos' },
  { label: '개인정보 처리방침', href: '/privacy' },
  { label: '마케팅 정보 수신', href: '/marketing' },
];

// InlineTextEditor는 이름 양옆에 여백이 있어, 이름의 왼쪽을 이메일과 맞춘다.
const NAME_EDITOR = 'w-full data-[mode=display]:[&>div]:px-0';

const LAYOUT = {
  modal: {
    root: 'gap-[1.5rem]',
    account: 'min-h-[7rem] gap-[1rem] px-[1.75rem] py-[1.5rem]',
    device: 'pc',
    nameEditor: `${NAME_EDITOR} gap-[1.25rem]`,
    email: `gap-[0.75rem] ${text.body.body2.regular}`,
    menu: `${radius['2xl']} px-[1.75rem] py-[0.5rem]`,
    row: `h-[3.75rem] ${text.body.body1.regular}`,
    agreement: 'pt-[1rem] pr-[0.25rem] pb-[1.5rem]',
    agreementLabel: text.body.body1.regular,
    withdraw: `pt-[1.5rem] pb-[1rem] ${text.body.body1.regular}`,
    arrowSize: 28,
  },
  page: {
    root: 'gap-[1.25rem]',
    // 이름 입력칸이 위아래 8px 여백을 포함한다. 수정할 때 아래가 밀리지 않도록 보기와 수정의 간격을 같게 둔다.
    account: `min-h-[6.25rem] ${radius.lg} ${color.bg.default} px-[1rem] pt-[0.75rem] pb-[1.25rem] gap-[0.5rem]`,
    device: 'mobile',
    nameEditor: `${NAME_EDITOR} min-h-[calc(1lh+1rem)]`,
    email: `gap-[0.5rem] ${text.caption.caption1.regular}`,
    menu: `${radius.lg} px-[1rem]`,
    row: `h-[4rem] ${text.body.body2.regular}`,
    agreement: 'py-[1.25rem]',
    agreementLabel: text.body.body2.regular,
    withdraw: `h-[4rem] ${text.body.body2.regular}`,
    arrowSize: 20,
  },
} as const;

/** 이름, 이메일, 약관, 마케팅 수신 동의, 회원 탈퇴. PC 모달과 모바일 페이지가 함께 쓴다. */
export function ProfileContent({
  layout,
  onNavigate,
}: {
  layout: keyof typeof LAYOUT;
  /** 약관이나 회원 탈퇴 화면으로 이동할 때 */
  onNavigate?: () => void;
}) {
  const styles = LAYOUT[layout];
  const { data: profile, isPending } = useProfile();
  const { mutateAsync: updateName } = useUpdateProfileName();
  const marketingAgreement = useUpdateMarketingAgreement();

  // 저장하는 동안에는 누른 값을 먼저 보여 주고, 실패하면 원래 값으로 돌아간다.
  const isMarketingAgreed = marketingAgreement.isPending
    ? marketingAgreement.variables
    : (profile?.isMarketingAgreed ?? false);

  const arrow = (
    <ChevronRightIcon
      color='strong'
      width={styles.arrowSize}
      height={styles.arrowSize}
      className='shrink-0'
      aria-hidden
    />
  );

  return (
    <div className={`flex flex-col ${styles.root}`}>
      <div className={`flex flex-col justify-center ${styles.account}`}>
        {profile ? (
          <>
            {/* 저장에 실패하면 입력한 이름을 그대로 두어 다시 저장할 수 있다. */}
            <InlineTextEditor
              className={styles.nameEditor}
              device={styles.device}
              label='프로필 이름'
              editButton='always'
              value={profile.name}
              maxLength={25}
              onSave={(name) => updateName(name)}
            />
            <p
              className={`flex items-center ${styles.email} ${color.text.secondary}`}
            >
              <SocialBadge type={profile.socialAccount.type} />
              <span className='min-w-0 wrap-anywhere'>
                {profile.socialAccount.email ?? '-'}
              </span>
            </p>
          </>
        ) : isPending ? (
          <div role='status' aria-label='프로필을 불러오는 중'>
            <Skeleton textStyle='h5' width={94} />
            <Skeleton textStyle='body2' width={186} />
          </div>
        ) : (
          <p className={text.header.h5}>-</p>
        )}
      </div>

      <div className={`flex flex-col ${color.bg.default} ${styles.menu}`}>
        {POLICY_LINKS.map(({ label, href }) => (
          <Link
            key={href}
            href={href}
            onNavigate={onNavigate}
            className={`flex items-center justify-between ${styles.row}`}
          >
            {label}
            {arrow}
          </Link>
        ))}
        <Toggle
          className={styles.agreement}
          label={
            <span className={`break-keep ${styles.agreementLabel}`}>
              마케팅 정보 수신 동의
            </span>
          }
          checked={isMarketingAgreed}
          disabled={!profile}
          onCheckedChange={(checked) => marketingAgreement.mutate(checked)}
        />
        <div
          aria-hidden
          className={`-mb-px border-t ${color.border.divider}`}
        />
        <Link
          href='/withdraw'
          onNavigate={onNavigate}
          className={`flex items-center justify-between ${styles.withdraw} ${color.text.error}`}
        >
          회원 탈퇴
          {arrow}
        </Link>
      </div>
    </div>
  );
}
