'use client';

import { useState, type ReactNode } from 'react';
import { color, text } from '@bud-design/tokens';
import { ChevronDownIcon } from '@/components/bud/Icons';
import {
  Checkbox,
  type CheckboxChecked,
  type CheckboxShape,
} from '@/components/bud/Select/Checkbox';

function HeaderCell({ children }: { children: ReactNode }) {
  return (
    <th
      className={`${text.caption.caption1.semibold} ${color.text.secondary} px-[1rem] py-[0.75rem] text-left whitespace-nowrap`}
    >
      {children}
    </th>
  );
}

/** 표 안에서도 눌러 볼 수 있게 칸마다 상태를 둔다. */
function StatefulCheckbox({
  shape,
  initial,
  disabled,
  name,
}: {
  shape: CheckboxShape;
  initial: CheckboxChecked;
  disabled?: boolean;
  name: string;
}) {
  const [checked, setChecked] = useState<CheckboxChecked>(initial);
  return (
    <Checkbox
      shape={shape}
      selectArea='control'
      aria-label={name}
      checked={checked}
      onCheckedChange={setChecked}
      disabled={disabled}
    />
  );
}

const shapes: { shape: CheckboxShape; title: string }[] = [
  { shape: 'square', title: 'Square' },
  { shape: 'circle', title: 'Circle' },
];

const states: {
  title: string;
  initial: CheckboxChecked;
  disabled?: boolean;
}[] = [
  { title: 'Unchecked', initial: false },
  { title: 'Checked', initial: true },
  { title: 'Mixed', initial: 'mixed' },
  { title: 'Disabled', initial: false, disabled: true },
  { title: 'Disabled · Checked', initial: true, disabled: true },
  { title: 'Disabled · Mixed', initial: 'mixed', disabled: true },
];

/** Shape × 상태. Focus visible은 Tab 키로 확인한다. */
export function CheckboxStateTable() {
  return (
    <div
      className={`overflow-x-auto rounded-[0.75rem] border ${color.border.divider}`}
    >
      <table className='w-full border-collapse'>
        <thead>
          <tr className={`border-b ${color.border.divider} ${color.bg.subtle}`}>
            <HeaderCell>Shape</HeaderCell>
            {states.map(({ title }) => (
              <HeaderCell key={title}>{title}</HeaderCell>
            ))}
          </tr>
        </thead>
        <tbody>
          {shapes.map(({ shape, title }) => (
            <tr
              key={shape}
              className={`border-b last:border-b-0 ${color.border.divider}`}
            >
              <th
                className={`${text.body.body2.semibold} px-[1rem] py-[1rem] text-left align-middle whitespace-nowrap`}
              >
                {title}
              </th>
              {states.map((state) => (
                <td key={state.title} className='px-[1rem] py-[1rem]'>
                  <StatefulCheckbox
                    shape={shape}
                    initial={state.initial}
                    disabled={state.disabled}
                    name={`${title} ${state.title}`}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ExampleCard({
  title,
  meta,
  children,
}: {
  title: string;
  meta: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={`flex flex-col items-start gap-3 rounded-lg border p-4 ${color.bg.default} ${color.border.divider}`}
    >
      <div className='flex flex-col gap-[0.25rem]'>
        <h4 className={text.body.body2.semibold}>{title}</h4>
        <span
          className={`${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          {meta}
        </span>
      </div>
      {children}
    </section>
  );
}

const terms = [
  { id: 'service', title: '서비스 이용약관', required: true },
  { id: 'privacy', title: '개인정보 처리방침', required: true },
  { id: 'marketing', title: '마케팅 정보 수신', required: false },
] as const;

type TermId = (typeof terms)[number]['id'];

/** 약관: 전체 동의는 세 항목을 함께 바꾸고, 일부만 동의하면 Mixed로 표시한다. */
function TermsExample() {
  const [agreed, setAgreed] = useState<Record<TermId, boolean>>({
    service: false,
    privacy: true,
    marketing: false,
  });
  const count = Object.values(agreed).filter(Boolean).length;
  const all: CheckboxChecked =
    count === terms.length ? true : count > 0 ? 'mixed' : false;

  return (
    <div className='flex w-full max-w-[32rem] flex-col gap-[1.75rem]'>
      <Checkbox
        preset='agreement'
        label={<span className={text.header.h4}>전체 동의하기</span>}
        checked={all}
        onCheckedChange={(next) =>
          setAgreed({ service: next, privacy: next, marketing: next })
        }
        className={`w-full rounded-[0.75rem] p-[1.25rem] ${color.bg.secondary}`}
      />
      <div className='flex flex-col gap-[1.75rem] px-[1.25rem]'>
        {terms.map(({ id, title, required }) => (
          <div key={id} className='flex items-center gap-[0.5rem]'>
            <Checkbox
              preset='agreement'
              label={
                <span className='inline-flex items-baseline gap-[0.375rem]'>
                  <span className={text.header.h4}>{title}</span>
                  <span className={`${text.header.h5} ${color.text.secondary}`}>
                    ({required ? '필수' : '선택'})
                  </span>
                </span>
              }
              checked={agreed[id]}
              onCheckedChange={(next) =>
                setAgreed((prev) => ({ ...prev, [id]: next }))
              }
            />
            <ChevronDownIcon
              color='strong'
              aria-hidden='true'
              focusable={false}
              className='shrink-0'
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function SelectAreaExample() {
  const [control, setControl] = useState(false);
  const [label, setLabel] = useState(false);
  return (
    <div className='grid gap-[1.25rem]'>
      <Checkbox
        selectArea='control'
        label='control: 체크 표시만 눌린다'
        description='라벨 글자나 보조 문구를 눌러도 바뀌지 않는다.'
        checked={control}
        onCheckedChange={setControl}
      />
      <Checkbox
        selectArea='label'
        label='label(기본): 체크 표시와 라벨까지 눌린다'
        description='보조 문구와 라벨 오른쪽 빈 곳은 눌리지 않는다.'
        checked={label}
        onCheckedChange={setLabel}
      />
    </div>
  );
}

/** 맵 블록 모양만 흉내 낸다(184×37 · radius-md · 그림자). 실제 맵 블록은 화면 컴포넌트다. */
function MapBlock({ title }: { title: string }) {
  return (
    <span
      className={`${text.caption.caption1.regular} inline-flex h-[2.3125rem] w-[11.5rem] items-center truncate rounded-[0.5rem] border px-[0.75rem] shadow-[0_2px_6px_rgba(0,0,0,0.15)] ${color.bg.default} ${color.border.divider}`}
    >
      {title}
    </span>
  );
}

function MapBlockExample() {
  const blocks = ['교내 창업 경진대회 대상 수상', '사내 해커톤 우수상'];
  const [selected, setSelected] = useState<string[]>([blocks[1]]);
  return (
    <div className='flex flex-wrap gap-[2rem] p-[0.5rem]'>
      {blocks.map((title) => (
        <Checkbox
          key={title}
          shape='circle'
          selectArea='block'
          aria-label={title}
          checked={selected.includes(title)}
          onCheckedChange={(next) =>
            setSelected((prev) =>
              next ? [...prev, title] : prev.filter((t) => t !== title),
            )
          }
        >
          <MapBlock title={title} />
        </Checkbox>
      ))}
    </div>
  );
}

export function CheckboxExamples() {
  return (
    <div className='grid gap-4'>
      <ExampleCard
        title='약관 동의'
        meta="preset='agreement' · 28px CheckCircleIcon · 전체 동의는 일부만 동의하면 checked='mixed'"
      >
        <TermsExample />
      </ExampleCard>
      <ExampleCard
        title='선택 영역'
        meta="selectArea='control' | 'label' | 'block' · 블록은 아래 맵 블록 예시"
      >
        <SelectAreaExample />
      </ExampleCard>
      <ExampleCard
        title='맵 블록 선택'
        meta="selectArea='block' · 블록 전체가 선택 영역, 이름은 블록 제목"
      >
        <MapBlockExample />
      </ExampleCard>
    </div>
  );
}
