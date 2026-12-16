'use client';

import { useRef } from 'react';
import { ActionButton, InputField } from '@bud-design/ui';
import {
  TextFieldExampleCard as Card,
  TextFieldExampleGrid as Grid,
} from './TextFieldExampleGrid';
import { legacySingleBox } from './TextFieldExamples.css';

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

export function InputFieldExamples() {
  const focusExample = useRef<HTMLInputElement>(null);
  const company = applicationFields[0];

  return (
    <div className='flex flex-col gap-6'>
      <Grid title='Default · Invalid · 값 표시'>
        <Card title='기본'>
          <InputField
            className='max-w-[32.25rem]'
            label={company.label}
            placeholder={company.placeholder}
          />
        </Card>
        <Card title='미입력 오류'>
          <InputField
            className='max-w-[32.25rem]'
            label={company.label}
            placeholder={company.placeholder}
            state='invalid'
            errorMessage='지원 기업명을 입력해주세요.'
          />
        </Card>
        <Card title='입력된 값'>
          <InputField
            className='max-w-[32.25rem]'
            label={company.label}
            value={company.value}
            showValue
          />
        </Card>
      </Grid>

      <Grid title='첨삭 지원 정보'>
        {applicationFields.map(({ label, placeholder, value }) => (
          <Card key={label} title={label}>
            <InputField label={label} placeholder={placeholder} />
            <InputField
              label={label}
              placeholder={placeholder}
              state='invalid'
              errorMessage={
                label === '지원 기업명'
                  ? '지원 기업명을 입력해주세요.'
                  : '지원 직무명을 입력해주세요.'
              }
            />
            <InputField
              label={label}
              value={value}
              required={false}
              showValue
            />
          </Card>
        ))}
      </Grid>

      <Grid title='경험 맵 확대율'>
        {([100, 25, 200] as const).map((zoom) => (
          <Card key={zoom} title={`${zoom}%`}>
            <InputField
              appearance='zoom'
              label={`경험 맵 확대율 ${zoom}%`}
              defaultValue={zoom}
            />
          </Card>
        ))}
      </Grid>

      <Grid title='이전 가이드 · Single Box'>
        <Card title='Default'>
          <InputField
            className={legacySingleBox}
            label={company.label}
            required={false}
            placeholder={company.placeholder}
          />
        </Card>
        <Card title='Focus'>
          <InputField
            className={legacySingleBox}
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
        </Card>
        <Card title='Error'>
          <InputField
            className={legacySingleBox}
            label={company.label}
            required={false}
            state='invalid'
            errorMessage='오류 메세지'
          />
        </Card>
      </Grid>
    </div>
  );
}
