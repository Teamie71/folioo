'use client';

import { useRef, type ReactNode } from 'react';
import { text } from '@bud-design/tokens';
import { ActionButton, InputField } from '@bud-design/ui';
import { MapZoomController } from './MapZoomController';
import {
  TextFieldExampleCard as Card,
  TextFieldExampleGrid as Grid,
} from './TextFieldExampleGrid';
import { legacyField, legacySingleBox } from './TextFieldExamples.css';

const singleBoxClassName = `flex max-w-[32.25rem] flex-col gap-2 [&>div]:contents [&_label]:sr-only [&_p]:order-1 [&_input]:[line-height:inherit] ${text.textfield} ${legacyField} ${legacySingleBox}`;

const applicationFields = [
  {
    label: '지원 기업명',
    placeholder: '기업명을 입력해주세요.',
    value: '삼성 SDI',
  },
  {
    label: '지원 직무명',
    placeholder: '직무명을 입력해주세요.',
    value: '품질관리',
  },
];

function InputFieldExampleRow({
  title,
  columns = 'sm:grid-cols-[repeat(2,32.25rem)]',
  scrollable = true,
  children,
}: {
  title: string;
  columns?: string;
  scrollable?: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className='flex min-w-0 flex-col gap-3'>
      <h4 className={text.body.body1.semibold}>{title}</h4>
      <div className={scrollable ? 'overflow-x-auto' : 'min-w-0'}>
        <div className={`grid gap-x-10 gap-y-4 ${columns}`}>{children}</div>
      </div>
    </section>
  );
}

export function InputFieldExamples() {
  const focusExample = useRef<HTMLInputElement>(null);
  const company = applicationFields[0];

  return (
    <div className='flex flex-col gap-6'>
      <Grid title='Default · Invalid · 값 표시'>
        <Card title='기본' wide>
          <InputField
            className='max-w-[32.25rem]'
            label={company.label}
            placeholder={company.placeholder}
          />
        </Card>
        <Card title='미입력 오류' wide>
          <InputField
            className='max-w-[32.25rem]'
            label={company.label}
            placeholder={company.placeholder}
            state='invalid'
            errorMessage='지원 기업명을 입력해주세요.'
          />
        </Card>
        <Card title='입력된 값' wide>
          <InputField
            className='max-w-[32.25rem]'
            label={company.label}
            value={company.value}
            showValue
          />
        </Card>
      </Grid>

      <InputFieldExampleRow title='첨삭 지원 정보'>
        {applicationFields.map(({ label, placeholder }) => (
          <InputField
            key={label}
            label={label}
            placeholder={placeholder}
            maxLength={20}
          />
        ))}
      </InputFieldExampleRow>

      <InputFieldExampleRow
        title='첨삭 결과 · 지원 정보'
        columns='sm:grid-cols-[repeat(2,minmax(0,39rem))]'
        scrollable={false}
      >
        {applicationFields.map(({ label, value }) => (
          <InputField
            key={label}
            label={label}
            value={value}
            required={false}
            showValue
          />
        ))}
      </InputFieldExampleRow>

      <InputFieldExampleRow title='첨삭 미입력 오류 · 이전 시안'>
        {applicationFields.map(({ label, placeholder }) => (
          <InputField
            key={label}
            label={label}
            placeholder={placeholder}
            maxLength={20}
            state='invalid'
            errorMessage={`${label}을 입력해주세요.`}
          />
        ))}
      </InputFieldExampleRow>

      <Grid title='경험 맵 확대율'>
        {([100, 25, 200] as const).map((zoom) => (
          <Card key={zoom} title={`${zoom}%`}>
            <MapZoomController
              label={`경험 맵 확대율 ${zoom}%`}
              defaultValue={zoom}
            />
          </Card>
        ))}
      </Grid>

      <InputFieldExampleRow
        title='이전 가이드 · Single Box'
        columns='sm:grid-cols-[repeat(3,32.25rem)]'
      >
        <div className='flex min-w-0 flex-col gap-2'>
          <h5 className={text.caption.caption1.semibold}>Default</h5>
          <InputField
            className={singleBoxClassName}
            label={company.label}
            required={false}
            placeholder={company.placeholder}
          />
        </div>
        <div className='flex min-w-0 flex-col gap-2'>
          <h5 className={text.caption.caption1.semibold}>Focus</h5>
          <InputField
            className={singleBoxClassName}
            ref={focusExample}
            label='기업명'
            required={false}
          />
          <ActionButton
            size='s'
            variant='brandOutline'
            className='self-start'
            onClick={() => focusExample.current?.focus()}
          >
            입력창에 포커스
          </ActionButton>
        </div>
        <div className='flex min-w-0 flex-col gap-2'>
          <h5 className={text.caption.caption1.semibold}>Error</h5>
          <InputField
            className={singleBoxClassName}
            label={company.label}
            required={false}
            state='invalid'
            errorMessage='오류 메세지'
          />
        </div>
      </InputFieldExampleRow>
    </div>
  );
}
