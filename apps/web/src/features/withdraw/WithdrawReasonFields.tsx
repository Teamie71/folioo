'use client';

import { text, vars } from '@bud-design/tokens';
import Link from 'next/link';
import { TextButton } from '@/components/bud/Button/TextButton';
import { SelectDropdown } from '@/components/bud/Select/SelectDropdown';
import { TextField } from '@/components/bud/TextField/TextField';
import { OTHER_REASON, WITHDRAW_REASONS } from './withdrawReasons';

/** 탈퇴 이유를 고르고, 고른 이유에 맞는 안내나 입력칸을 보여 준다. */
export function WithdrawReasonFields({
  reason,
  onReasonChange,
  otherReason,
  onOtherReasonChange,
}: {
  reason: string | null;
  onReasonChange: (reason: string | null) => void;
  otherReason: string;
  onOtherReasonChange: (otherReason: string) => void;
}) {
  const guide = WITHDRAW_REASONS.find(({ value }) => value === reason)?.guide;

  return (
    <>
      <SelectDropdown
        className='max-w-[23.5rem]'
        aria-label='탈퇴 이유'
        placeholder='탈퇴 이유 선택'
        options={WITHDRAW_REASONS}
        value={reason}
        onValueChange={onReasonChange}
      />
      {guide && (
        <div className='mt-[2rem] flex flex-col items-start gap-[2rem]'>
          <p
            className={`break-keep whitespace-pre-line ${text.body.body2.regular}`}
          >
            {guide.text}
          </p>
          {guide.link && (
            <TextButton
              color='secondary'
              underline
              href={guide.link.href}
              {...(guide.link.isExternal
                ? { target: '_blank', rel: 'noopener noreferrer' }
                : { linkComponent: Link })}
            >
              {guide.link.label}
            </TextButton>
          )}
        </div>
      )}
      {reason === OTHER_REASON && (
        <TextField
          className='mt-[1.5rem]'
          showLabel={false}
          aria-label='기타 탈퇴 이유'
          placeholder='이유를 알려주세요.'
          required={false}
          maxLength={300}
          minHeight='6rem'
          // BUD 문서에서 탈퇴 기타 사유만 예외로 정한 모서리와 여백이다.
          style={{
            borderRadius: vars.radius.md,
            padding: `${vars.spacing.sm} ${vars.spacing.lg}`,
            lineHeight: vars.typography.body.body2.regular.lineHeight,
          }}
          value={otherReason}
          onChange={(event) => onOtherReasonChange(event.target.value)}
        />
      )}
    </>
  );
}
