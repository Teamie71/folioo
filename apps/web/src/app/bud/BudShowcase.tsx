'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  ActionButton,
  type ActionButtonSize,
  type ActionButtonVariant,
  type ActionButtonWidth,
} from '@/components/bud/Button/ActionButton';
import { Spinner, type SpinnerSize } from '@/components/bud/Alert/Spinner';
import { TextButton } from '@/components/bud/Button/TextButton';
import { color, text } from '@bud-design/tokens';
import { InfoCircleIcon, PlusIcon, TrashIcon } from '@/components/bud/Icons';
import { IconButtonExamples } from './IconButtonExamples';
import { modalShowcaseItems } from './ModalExamples';
import { TextButtonExamples, TextButtonStateTable } from './TextButtonExamples';
import {
  SocialLoginButtonExamples,
  SocialLoginButtonStateTable,
} from './SocialLoginButtonExamples';
import { CheckboxExamples, CheckboxStateTable } from './CheckboxExamples';
import { SelectDropdownExamples } from './SelectDropdownExamples';
import { RadioGroupExamples } from './RadioGroupExamples';
import { LinkCardExamples } from './LinkCardExamples';
import { TagExamples } from './TagExamples';
import {
  CardAgentExamples,
  CardExamples,
  CardHollandExamples,
  CardReviewExamples,
} from './CardExamples';
import { CardCompositions } from './CardCompositions';
import { ToggleExamples } from './ToggleExamples';
import { TabsExamples } from './TabsExamples';
import { AccordionExamples } from './AccordionExamples';
import { ActionMenuExamples } from './ActionMenuExamples';
import { InlineNoticeExamples } from './InlineNoticeExamples';
import { BannerExamples } from './BannerExamples';
import { StepperExamples } from './StepperExamples';
import { ProgressBarExamples } from './ProgressBarExamples';
import { SkeletonExamples } from './SkeletonExamples';
import { StatusIndicatorExamples } from './StatusIndicatorExamples';
import { EmptyStateExamples } from './EmptyStateExamples';
import { ErrorStateExamples } from './ErrorStateExamples';
import { ToastExamples } from './ToastExamples';
import { TooltipExamples } from './TooltipExamples';
import { SnackbarExamples } from './SnackbarExamples';
import { NavigationItemExamples } from './NavigationItemExamples';
import { NavbarExamples } from './NavbarExamples';
import { SidebarExamples } from './SidebarExamples';
import { MobileNavbarExamples } from './MobileNavbarExamples';
import { FooterExamples } from './FooterExamples';
import { RichTextExamples } from './RichTextExamples';
import { VideoExamples } from './VideoExamples';
import { InputFieldExamples } from './InputFieldExamples';
import { TextFieldExamples } from './TextFieldExamples';
import { SearchFieldExamples } from './SearchFieldExamples';
import { InlineTextEditorExamples } from './InlineTextEditorExamples';
import * as showcaseStyles from './BudShowcase.css';

const FIGMA_NAVIGATION_ITEM =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14997-856';
const FIGMA_NAVBAR =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14999-605';
const FIGMA_SIDEBAR =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14999-908';
const FIGMA_MOBILE_NAVBAR =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=15000-628';
const FIGMA_FOOTER =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=15000-1108';
const FIGMA_BANNER =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14889-248';
const FIGMA_STEPPER =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14889-429';
const FIGMA_PROGRESS_BAR =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14889-562';
const FIGMA_SKELETON =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14890-375';
const FIGMA_STATUS_INDICATOR =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14890-520';
const FIGMA_EMPTY_STATE =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14890-651';
const FIGMA_ERROR_STATE =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14890-843';
const FIGMA_INLINE_NOTICE =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14888-781';
const FIGMA_TOAST =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14888-416';
const FIGMA_TOOLTIP =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14888-280';
const FIGMA_SNACKBAR =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14888-635';
import { FileItemExamples } from './FileItemExamples';
import { FilePickerExamples } from './FilePickerExamples';

const FIGMA_ACTION_BUTTON =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14655-1213';
const FIGMA_ICON_BUTTON =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14669-1197';
const FIGMA_TEXT_BUTTON =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14868-609';
const FIGMA_SOCIAL_LOGIN_BUTTON =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14868-763';
const FIGMA_SELECT_DROPDOWN =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14871-272';
const FIGMA_CHECKBOX =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14871-427';
const FIGMA_RADIO_GROUP =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14871-595';
const FIGMA_TOGGLE =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14872-254';
const FIGMA_TABS =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14872-426';
const FIGMA_ACCORDION =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14872-588';
const FIGMA_ACTION_MENU =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14872-768';
const FIGMA_VIDEO =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14974-475';
const FIGMA_RICH_TEXT =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14974-936';

const sizes: ActionButtonSize[] = ['xs', 's', 'm', 'l', 'xl', 'modal'];
const variants: ActionButtonVariant[] = [
  'primary',
  'brandOutline',
  'neutralOutline',
  'ghost',
  'elevated',
  'gradient',
  'criticalSubtle',
];

const sizeLabel: Record<ActionButtonSize, string> = {
  xs: 'XS',
  s: 'S',
  m: 'M',
  l: 'L',
  xl: 'XL',
  modal: 'Modal',
};

const variantLabel: Record<ActionButtonVariant, string> = {
  primary: 'Primary',
  brandOutline: 'Brand outline',
  neutralOutline: 'Neutral outline',
  ghost: 'Ghost',
  elevated: 'Elevated',
  gradient: 'Gradient',
  criticalSubtle: 'Critical subtle',
};

const wait = (ms = 2000) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Figma의 Size × State 표와 같은 크기·외형 짝 */
const sizeStateRows: {
  size: ActionButtonSize;
  variant: ActionButtonVariant;
  icon?: ReactNode;
  label: string;
  height: number;
}[] = [
  { size: 'xs', variant: 'neutralOutline', label: '다시 시도', height: 29 },
  { size: 's', variant: 'brandOutline', label: '버튼 텍스트', height: 37 },
  {
    size: 'm',
    variant: 'neutralOutline',
    icon: <TrashIcon width={20} height={20} />,
    label: '활동 삭제',
    height: 40,
  },
  { size: 'l', variant: 'primary', label: '버튼 텍스트', height: 48 },
  {
    size: 'xl',
    variant: 'elevated',
    icon: <PlusIcon />,
    label: '버튼 텍스트',
    height: 64,
  },
];

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className='flex scroll-mt-[2rem] flex-col gap-[1rem]'>
      <div className='flex flex-col gap-[0.25rem]'>
        <h3 className={text.header.h4}>{title}</h3>
        {description && (
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            {description}
          </p>
        )}
      </div>
      {children}
    </section>
  );
}

function Panel({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`overflow-x-auto rounded-[0.75rem] border ${color.border.divider} ${className}`}
    >
      {children}
    </div>
  );
}

function HeaderCell({ children }: { children: ReactNode }) {
  return (
    <th
      className={`${text.caption.caption1.semibold} ${color.text.secondary} px-[1rem] py-[0.75rem] text-left whitespace-nowrap`}
    >
      {children}
    </th>
  );
}

function RowHeader({ title, meta }: { title: string; meta?: string }) {
  return (
    <th className='px-[1rem] py-[1rem] text-left align-middle whitespace-nowrap'>
      <div className={text.body.body2.semibold}>{title}</div>
      {meta && (
        <div
          className={`${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          {meta}
        </div>
      )}
    </th>
  );
}

function measured(height: number) {
  return (node: HTMLElement | null) => {
    if (!node) return;
    const actual = Math.round(node.getBoundingClientRect().height * 10) / 10;
    node.dataset.measuredHeight = String(actual);
    node.title = `실측 높이 ${actual}px · Figma ${height}px`;
  };
}

function SizeStateTable() {
  return (
    <Panel>
      <table className='w-full border-collapse'>
        <thead className={color.bg.subtle}>
          <tr>
            <HeaderCell>Size · 외형</HeaderCell>
            <HeaderCell>Default · Hover · Pressed · Focus visible</HeaderCell>
            <HeaderCell>Disabled</HeaderCell>
            <HeaderCell>Loading</HeaderCell>
          </tr>
        </thead>
        <tbody>
          {sizeStateRows.map((row) => (
            <tr key={row.size} className={`border-t ${color.border.divider}`}>
              <RowHeader
                title={sizeLabel[row.size]}
                meta={`${variantLabel[row.variant]} · Figma 높이 ${row.height}`}
              />
              <td className='px-[1rem] py-[1rem]'>
                <ActionButton
                  ref={measured(row.height)}
                  size={row.size}
                  variant={row.variant}
                  icon={row.icon}
                >
                  {row.label}
                </ActionButton>
              </td>
              <td className='px-[1rem] py-[1rem]'>
                <ActionButton
                  size={row.size}
                  variant={row.variant}
                  icon={row.icon}
                  disabled
                >
                  {row.label}
                </ActionButton>
              </td>
              <td className='px-[1rem] py-[1rem]'>
                <ActionButton
                  size={row.size}
                  variant={row.variant}
                  icon={row.icon}
                  loading
                >
                  {row.label}
                </ActionButton>
              </td>
            </tr>
          ))}
          <tr className={`border-t ${color.border.divider}`}>
            <RowHeader
              title='Modal'
              meta='Neutral outline + Primary · Figma 높이 40'
            />
            <td className='px-[1rem] py-[1rem]'>
              <div className='grid w-[15rem] grid-cols-2 gap-[0.5rem]'>
                <ActionButton
                  ref={measured(40)}
                  size='modal'
                  variant='neutralOutline'
                  width='fill'
                >
                  삭제
                </ActionButton>
                <ActionButton size='modal' variant='primary' width='fill'>
                  진행
                </ActionButton>
              </div>
            </td>
            <td className='px-[1rem] py-[1rem]'>
              <div className='grid w-[15rem] grid-cols-2 gap-[0.5rem]'>
                <ActionButton
                  size='modal'
                  variant='neutralOutline'
                  width='fill'
                  disabled
                >
                  삭제
                </ActionButton>
                <ActionButton
                  size='modal'
                  variant='primary'
                  width='fill'
                  disabled
                >
                  진행
                </ActionButton>
              </div>
            </td>
            <td className='px-[1rem] py-[1rem]'>
              <div className='grid w-[15rem] grid-cols-2 gap-[0.5rem]'>
                <ActionButton
                  size='modal'
                  variant='neutralOutline'
                  width='fill'
                  loading
                >
                  삭제
                </ActionButton>
                <ActionButton
                  size='modal'
                  variant='primary'
                  width='fill'
                  loading
                >
                  진행
                </ActionButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </Panel>
  );
}

function VariantSizeTable() {
  return (
    <Panel>
      <table className='w-full border-collapse'>
        <thead className={color.bg.subtle}>
          <tr>
            <HeaderCell>Variant</HeaderCell>
            {sizes.map((size) => (
              <HeaderCell key={size}>{sizeLabel[size]}</HeaderCell>
            ))}
          </tr>
        </thead>
        <tbody>
          {variants.map((variant) => (
            <tr key={variant} className={`border-t ${color.border.divider}`}>
              <RowHeader title={variantLabel[variant]} />
              {sizes.map((size) => (
                <td key={size} className='px-[1rem] py-[1rem]'>
                  <ActionButton size={size} variant={variant}>
                    버튼 텍스트
                  </ActionButton>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

type IconChoice = 'none' | 'leading' | 'trailing';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className='flex flex-col gap-[0.25rem]'>
      <span
        className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
      >
        {label}
      </span>
      {children}
    </label>
  );
}

const controlClass = `${text.body.body2.regular} h-[2.5rem] rounded-[0.5rem] border px-[0.75rem] ${color.border.button} ${color.bg.default}`;

function Playground() {
  const [label, setLabel] = useState('버튼 텍스트');
  const [size, setSize] = useState<ActionButtonSize>('l');
  const [variant, setVariant] = useState<ActionButtonVariant>('primary');
  const [iconChoice, setIconChoice] = useState<IconChoice>('none');
  const [width, setWidth] = useState<ActionButtonWidth>('hug');
  const [disabled, setDisabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [asLink, setAsLink] = useState(false);
  const [clicks, setClicks] = useState(0);

  const icon = iconChoice === 'none' ? undefined : <PlusIcon />;
  const props = [
    size !== 'l' && `size="${size}"`,
    variant !== 'primary' && `variant="${variant}"`,
    icon && 'icon={<PlusIcon />}',
    iconChoice === 'trailing' && 'iconPosition="trailing"',
    width !== 'hug' && `width="${width}"`,
    disabled && 'disabled',
    loading && 'loading',
    asLink && 'href="#playground"',
  ].filter(Boolean);
  const code = `<ActionButton${props.length ? ` ${props.join(' ')}` : ''}>\n  ${label}\n</ActionButton>`;

  const shared = {
    size,
    variant,
    icon,
    iconPosition:
      iconChoice === 'trailing' ? ('trailing' as const) : ('leading' as const),
    width,
    disabled,
    loading,
  };

  return (
    <Panel className='grid gap-[1.5rem] p-[1.5rem] lg:grid-cols-[18rem_1fr]'>
      <div className='flex flex-col gap-[0.75rem]'>
        <Field label='Label'>
          <input
            className={controlClass}
            value={label}
            onChange={(event) => setLabel(event.target.value)}
          />
        </Field>
        <Field label='Size'>
          <select
            className={controlClass}
            value={size}
            onChange={(event) =>
              setSize(event.target.value as ActionButtonSize)
            }
          >
            {sizes.map((value) => (
              <option key={value} value={value}>
                {sizeLabel[value]}
              </option>
            ))}
          </select>
        </Field>
        <Field label='Variant'>
          <select
            className={controlClass}
            value={variant}
            onChange={(event) =>
              setVariant(event.target.value as ActionButtonVariant)
            }
          >
            {variants.map((value) => (
              <option key={value} value={value}>
                {variantLabel[value]}
              </option>
            ))}
          </select>
        </Field>
        <Field label='Icon position'>
          <select
            className={controlClass}
            value={iconChoice}
            onChange={(event) =>
              setIconChoice(event.target.value as IconChoice)
            }
          >
            <option value='none'>None</option>
            <option value='leading'>Leading</option>
            <option value='trailing'>Trailing</option>
          </select>
        </Field>
        <Field label='Width'>
          <select
            className={controlClass}
            value={width}
            onChange={(event) =>
              setWidth(event.target.value as ActionButtonWidth)
            }
          >
            <option value='hug'>Hug</option>
            <option value='fill'>Fill container</option>
          </select>
        </Field>
        <div
          className={`${text.body.body2.regular} flex flex-wrap gap-x-[1rem] gap-y-[0.5rem]`}
        >
          {(
            [
              ['Disabled', disabled, setDisabled],
              ['Loading', loading, setLoading],
              ['링크(href)', asLink, setAsLink],
            ] as const
          ).map(([name, checked, setChecked]) => (
            <label key={name} className='flex items-center gap-[0.375rem]'>
              <input
                type='checkbox'
                checked={checked}
                onChange={(event) => setChecked(event.target.checked)}
              />
              {name}
            </label>
          ))}
        </div>
      </div>

      <div className='flex min-w-0 flex-col gap-[1rem]'>
        <div
          className={`flex min-h-[10rem] items-center justify-center rounded-[0.5rem] p-[2rem] ${color.bg.subtle}`}
        >
          <div className={width === 'fill' ? 'w-full max-w-[24rem]' : ''}>
            {asLink ? (
              <ActionButton
                {...shared}
                href='#playground'
                onClick={() => setClicks((n) => n + 1)}
              >
                {label}
              </ActionButton>
            ) : (
              <ActionButton {...shared} onClick={() => setClicks((n) => n + 1)}>
                {label}
              </ActionButton>
            )}
          </div>
        </div>
        <p
          className={`${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          onClick 실행 {clicks}회 · Disabled와 Loading에서는 늘어나지 않아야
          한다.
        </p>
        <pre
          className={`${text.caption.caption1.regular} overflow-x-auto rounded-[0.5rem] p-[1rem] ${color.bg.inverse} ${color.text.inverse}`}
        >
          {code}
        </pre>
      </div>
    </Panel>
  );
}

function SparkleIcon() {
  return (
    <svg width='24' height='24' viewBox='0 0 24 24' fill='none' aria-hidden>
      <path
        d='M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z'
        fill='currentColor'
      />
    </svg>
  );
}

function ExampleCard({
  exampleProps,
  title,
  children,
}: {
  exampleProps: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <Panel className='flex flex-col gap-[1rem] p-[1.5rem]'>
      <div className='flex flex-col gap-[0.25rem]'>
        <span className={text.body.body2.semibold}>{title}</span>
        <code
          className={`${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          {exampleProps}
        </code>
      </div>
      <div>{children}</div>
    </Panel>
  );
}

function CtaDemo() {
  const [loading, setLoading] = useState(false);

  async function handleStart() {
    setLoading(true);
    try {
      await wait();
    } finally {
      setLoading(false);
    }
  }

  return (
    <ActionButton
      size='l'
      variant='primary'
      icon={<SparkleIcon />}
      loading={loading}
      onClick={handleStart}
    >
      정리 시작
    </ActionButton>
  );
}

function ModalFooterDemo() {
  const [loading, setLoading] = useState(false);

  async function handleConfirm() {
    setLoading(true);
    try {
      await wait();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className='grid max-w-[20rem] grid-cols-2 gap-3'>
      <ActionButton
        size='modal'
        variant='neutralOutline'
        width='fill'
        disabled={loading}
        onClick={() => {}}
      >
        취소
      </ActionButton>
      <ActionButton
        size='modal'
        variant='primary'
        width='fill'
        loading={loading}
        onClick={handleConfirm}
      >
        삭제
      </ActionButton>
    </div>
  );
}

function Examples() {
  return (
    <div className='grid gap-[1rem] xl:grid-cols-2'>
      <ExampleCard
        exampleProps='size="xs" variant="neutralOutline" icon={<InfoCircleIcon />}'
        title='직무 추천 결과 전체 유형 보기'
      >
        <ActionButton
          size='xs'
          variant='neutralOutline'
          icon={<InfoCircleIcon aria-hidden focusable={false} />}
        >
          전체 유형 보기
        </ActionButton>
      </ExampleCard>
      <ExampleCard
        exampleProps='size="l" variant="primary" loading'
        title='실행 CTA'
      >
        <CtaDemo />
      </ExampleCard>
      <ExampleCard exampleProps='href="..."' title='이동 링크'>
        <div className='flex flex-wrap items-center gap-4'>
          <ActionButton
            href='#examples'
            size='xl'
            variant='elevated'
            icon={<PlusIcon />}
          >
            경험 추가하기
          </ActionButton>
          <ActionButton href='#examples' size='s' variant='brandOutline'>
            전체 보기
          </ActionButton>
        </div>
      </ExampleCard>
      <ExampleCard exampleProps='size="modal" width="fill"' title='모달 하단'>
        <ModalFooterDemo />
      </ExampleCard>
    </div>
  );
}

const FIGMA_SPINNER =
  'https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14889-692';

const spinnerSizes: { size: SpinnerSize; meta: string }[] = [
  { size: 'inline', meta: '12' },
  { size: 'button', meta: '20' },
  { size: 'page', meta: '60' },
];

function SpinnerTable() {
  return (
    <Panel>
      <table className='w-full border-collapse'>
        <thead>
          <tr>
            <HeaderCell>Size</HeaderCell>
            <HeaderCell>Brand</HeaderCell>
            <HeaderCell>Inverse</HeaderCell>
          </tr>
        </thead>
        <tbody>
          {spinnerSizes.map(({ size, meta }) => (
            <tr key={size}>
              <RowHeader title={size} meta={meta} />
              <td className='px-[1rem] py-[1rem]'>
                <Spinner size={size} aria-label={`${size} 로딩 중`} />
              </td>
              <td className='px-[1rem] py-[1rem]'>
                <span
                  className={`inline-flex rounded-[0.5rem] p-[0.75rem] ${color.bg.primary}`}
                >
                  <Spinner
                    size={size}
                    tone='inverse'
                    aria-label={`${size} inverse 로딩 중`}
                  />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function SpinnerLabel() {
  return (
    <div className='flex flex-wrap items-end gap-[2rem]'>
      <Spinner size='page' label='맞춤 직무를 분석 중이에요.' />
      <span
        className={`inline-flex rounded-[0.75rem] p-[1.5rem] ${color.bg.primary}`}
      >
        <Spinner
          size='page'
          tone='inverse'
          label='맞춤 직무를 분석 중이에요.'
        />
      </span>
    </div>
  );
}

const textFieldShowcaseItems = [
  {
    id: 'input-field',
    label: 'InputField',
    figmaNode: '14597-209',
    Examples: InputFieldExamples,
  },
  {
    id: 'text-field',
    label: 'TextField',
    figmaNode: '14598-209',
    Examples: TextFieldExamples,
  },
  {
    id: 'search-field',
    label: 'SearchField',
    figmaNode: '14599-241',
    Examples: SearchFieldExamples,
  },
  {
    id: 'inline-text-editor',
    label: 'InlineTextEditor',
    figmaNode: '14599-725',
    Examples: InlineTextEditorExamples,
  },
] as const;

// Figma 카테고리 페이지 순서. 아직 만들지 않은 카테고리는 비활성으로 표시한다.
const fileShowcaseItems = [
  { id: 'file-picker', label: 'FilePicker' },
  { id: 'file-item', label: 'FileItem' },
];

const nav = [
  {
    category: 'Alert',
    items: [
      { id: 'spinner', label: 'Spinner' },
      { id: 'tooltip', label: 'Tooltip' },
      { id: 'toast', label: 'Toast' },
      { id: 'snackbar', label: 'Snackbar' },
      { id: 'inline-notice', label: 'InlineNotice' },
      { id: 'banner', label: 'Banner' },
      { id: 'stepper', label: 'Stepper' },
      { id: 'progress-bar', label: 'ProgressBar' },
      { id: 'skeleton', label: 'Skeleton' },
      { id: 'status-indicator', label: 'StatusIndicator' },
      { id: 'empty-state', label: 'EmptyState' },
      { id: 'error-state', label: 'ErrorState' },
    ],
  },
  {
    category: 'Button',
    items: [
      { id: 'action-button', label: 'ActionButton' },
      { id: 'icon-button', label: 'IconButton' },
      { id: 'text-button', label: 'TextButton' },
      { id: 'social-login-button', label: 'SocialLoginButton' },
    ],
  },
  {
    category: 'Card',
    items: [
      { id: 'card', label: 'Card' },
      { id: 'link-card', label: 'LinkCard' },
      { id: 'tag', label: 'Tag' },
    ],
  },
  {
    category: 'Content',
    items: [
      { id: 'video', label: 'Video' },
      { id: 'rich-text', label: 'RichText' },
    ],
  },
  {
    category: 'Files',
    items: fileShowcaseItems,
  },
  { category: 'Modal', items: modalShowcaseItems },
  {
    category: 'Navigation',
    items: [
      { id: 'navigation-item', label: 'NavigationItem' },
      { id: 'navbar', label: 'Navbar' },
      { id: 'sidebar', label: 'Sidebar' },
      { id: 'mobile-navbar', label: 'MobileNavbar' },
      { id: 'footer', label: 'Footer' },
    ],
  },
  {
    category: 'Select',
    items: [
      { id: 'select-dropdown', label: 'SelectDropdown' },
      { id: 'checkbox', label: 'Checkbox' },
      { id: 'radio-group', label: 'RadioGroup' },
      { id: 'toggle', label: 'Toggle' },
      { id: 'tabs', label: 'Tabs' },
      { id: 'accordion', label: 'Accordion' },
      { id: 'action-menu', label: 'ActionMenu' },
    ],
  },
  { category: 'TextField', items: textFieldShowcaseItems },
];

const navItemIds = nav.flatMap(({ items }) => items.map((item) => item.id));
const BUD_SCROLL_STORAGE_KEY = 'bud-showcase-scroll-v1';

interface SavedShowcaseScroll {
  windowScrollY: number;
  sidebarScrollTop: number;
  activeId: string;
}

function readSavedShowcaseScroll(): SavedShowcaseScroll | null {
  try {
    const raw = window.sessionStorage.getItem(BUD_SCROLL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedShowcaseScroll>;
    if (
      typeof parsed.windowScrollY !== 'number' ||
      typeof parsed.sidebarScrollTop !== 'number' ||
      typeof parsed.activeId !== 'string'
    ) {
      return null;
    }
    return parsed as SavedShowcaseScroll;
  } catch {
    return null;
  }
}

function writeSavedShowcaseScroll(state: SavedShowcaseScroll) {
  try {
    window.sessionStorage.setItem(
      BUD_SCROLL_STORAGE_KEY,
      JSON.stringify(state),
    );
  } catch {
    // sessionStorage가 막힌 환경에서는 조용히 건너뛴다.
  }
}

function isReloadNavigation(): boolean {
  const entry = performance.getEntriesByType('navigation')[0] as
    PerformanceNavigationTiming | undefined;
  return entry?.type === 'reload';
}

function resolveCurrentSectionId(): string {
  const atBottom =
    window.scrollY + window.innerHeight >=
    document.documentElement.scrollHeight - 16;

  if (atBottom) {
    const lastId = navItemIds[navItemIds.length - 1];
    if (lastId) return lastId;
  }

  const readingLine = 120;
  let current = navItemIds[0] ?? 'spinner';

  for (const id of navItemIds) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (el.getBoundingClientRect().top <= readingLine) {
      current = id;
    } else {
      break;
    }
  }
  return current;
}

export function BudShowcase() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeIdRef = useRef<string>(navItemIds[0] ?? 'spinner');
  const sidebarRef = useRef<HTMLElement>(null);
  const navListRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const hasPositionedIndicatorRef = useRef(false);
  const hasRestoredScrollRef = useRef(false);
  const skipInitialSidebarRevealRef = useRef(false);
  const programmaticScrollRef = useRef(false);
  const scrollIdleTimerRef = useRef<number | null>(null);

  const syncIndicator = useCallback((id: string | null, instant = false) => {
    if (!id) return;
    const indicator = indicatorRef.current;
    const navList = navListRef.current;
    const link = linkRefs.current[id];
    if (!indicator || !navList || !link) return;

    const listRect = navList.getBoundingClientRect();
    const linkRect = link.getBoundingClientRect();
    const top = linkRect.top - listRect.top;
    const height = linkRect.height;

    if (instant || !hasPositionedIndicatorRef.current) {
      indicator.classList.add(showcaseStyles.activeIndicatorInstant);
      indicator.style.transform = `translateY(${top}px)`;
      indicator.style.height = `${height}px`;
      indicator.style.opacity = '1';
      void indicator.offsetHeight;
      indicator.classList.remove(showcaseStyles.activeIndicatorInstant);
      hasPositionedIndicatorRef.current = true;
      return;
    }

    indicator.style.transform = `translateY(${top}px)`;
    indicator.style.height = `${height}px`;
    indicator.style.opacity = '1';
  }, []);

  useLayoutEffect(() => {
    if (activeId) {
      activeIdRef.current = activeId;
    }
    syncIndicator(activeId);
  }, [activeId, syncIndicator]);

  useEffect(() => {
    if (!activeId) return;
    if (skipInitialSidebarRevealRef.current) {
      skipInitialSidebarRevealRef.current = false;
      return;
    }
    const sidebar = sidebarRef.current;
    const link = linkRefs.current[activeId];
    if (!sidebar || !link) return;

    const sidebarRect = sidebar.getBoundingClientRect();
    if (sidebarRect.height === 0) return;

    const linkRect = link.getBoundingClientRect();
    const margin = 48;
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    if (linkRect.top < sidebarRect.top + margin) {
      sidebar.scrollBy({
        top: linkRect.top - (sidebarRect.top + margin),
        behavior: reduced ? 'auto' : 'smooth',
      });
    } else if (linkRect.bottom > sidebarRect.bottom - margin) {
      sidebar.scrollBy({
        top: linkRect.bottom - (sidebarRect.bottom - margin),
        behavior: reduced ? 'auto' : 'smooth',
      });
    }
  }, [activeId]);

  useLayoutEffect(() => {
    const persistScrollState = (overrideActiveId?: string) => {
      if (!hasRestoredScrollRef.current) return;
      writeSavedShowcaseScroll({
        windowScrollY: window.scrollY,
        sidebarScrollTop: sidebarRef.current?.scrollTop ?? 0,
        activeId:
          overrideActiveId ??
          (programmaticScrollRef.current
            ? activeIdRef.current
            : resolveCurrentSectionId()),
      });
    };

    const resolveInitialActiveId = (): string => {
      const hash = window.location.hash.replace(/^#/, '');
      const validHash = hash && navItemIds.includes(hash) ? hash : '';
      const saved = readSavedShowcaseScroll();

      if (isReloadNavigation()) {
        if (sidebarRef.current && saved) {
          sidebarRef.current.scrollTop = saved.sidebarScrollTop;
          skipInitialSidebarRevealRef.current = true;
        }
        // 브라우저는 새로고침 시 window.scrollY를 페인트 전에 네이티브 복원한다.
        // 복원되지 못한 예외 케이스에만 저장된 위치로 보정한다.
        if (window.scrollY === 0 && saved && saved.windowScrollY > 0) {
          window.scrollTo(0, saved.windowScrollY);
        } else if (
          window.scrollY === 0 &&
          !saved &&
          validHash &&
          validHash !== navItemIds[0]
        ) {
          document.getElementById(validHash)?.scrollIntoView({
            behavior: 'auto',
            block: 'start',
          });
          return validHash;
        }
        return resolveCurrentSectionId();
      }

      if (validHash) {
        if (window.scrollY === 0 && validHash !== navItemIds[0]) {
          document.getElementById(validHash)?.scrollIntoView({
            behavior: 'auto',
            block: 'start',
          });
        }
        return validHash;
      }

      return resolveCurrentSectionId();
    };

    let rafId = 0;
    const stopProgrammaticLock = () => {
      programmaticScrollRef.current = false;
      if (scrollIdleTimerRef.current !== null) {
        window.clearTimeout(scrollIdleTimerRef.current);
        scrollIdleTimerRef.current = null;
      }
      persistScrollState();
    };

    const scheduleProgrammaticRelease = () => {
      if (scrollIdleTimerRef.current !== null) {
        window.clearTimeout(scrollIdleTimerRef.current);
      }
      scrollIdleTimerRef.current = window.setTimeout(stopProgrammaticLock, 150);
    };

    const onScroll = () => {
      if (programmaticScrollRef.current) {
        scheduleProgrammaticRelease();
        return;
      }
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const next = resolveCurrentSectionId();
        setActiveId((prev) => (prev === next ? prev : next));
        persistScrollState(next);
      });
    };

    const onSidebarScroll = () => {
      persistScrollState();
    };

    const onResize = () => {
      syncIndicator(resolveCurrentSectionId(), true);
      onScroll();
    };

    const onHashChange = () => {
      const hash = window.location.hash.replace(/^#/, '');
      if (hash && navItemIds.includes(hash)) {
        programmaticScrollRef.current = true;
        document.getElementById(hash)?.scrollIntoView({
          behavior: 'auto',
          block: 'start',
        });
        setActiveId(hash);
        scheduleProgrammaticRelease();
        persistScrollState(hash);
      } else {
        const next = resolveCurrentSectionId();
        setActiveId(next);
        persistScrollState(next);
      }
    };

    const onBeforeUnload = () => {
      persistScrollState();
    };

    const initialActiveId = resolveInitialActiveId();
    hasRestoredScrollRef.current = true;
    activeIdRef.current = initialActiveId;
    syncIndicator(initialActiveId, true);
    persistScrollState(initialActiveId);

    const initRaf = window.requestAnimationFrame(() => {
      const settled = resolveCurrentSectionId();
      const hash = window.location.hash.replace(/^#/, '');
      const targetId =
        !isReloadNavigation() && hash && navItemIds.includes(hash)
          ? hash
          : settled;
      setActiveId(targetId);
      syncIndicator(targetId, true);
      persistScrollState(targetId);
    });

    const sidebar = sidebarRef.current;
    sidebar?.addEventListener('scroll', onSidebarScroll, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('scrollend', stopProgrammaticLock, {
      passive: true,
    });
    window.addEventListener('wheel', stopProgrammaticLock, { passive: true });
    window.addEventListener('touchstart', stopProgrammaticLock, {
      passive: true,
    });
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('pagehide', onBeforeUnload);
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      window.cancelAnimationFrame(initRaf);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (scrollIdleTimerRef.current !== null) {
        window.clearTimeout(scrollIdleTimerRef.current);
        scrollIdleTimerRef.current = null;
      }
      programmaticScrollRef.current = false;
      sidebar?.removeEventListener('scroll', onSidebarScroll);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('scrollend', stopProgrammaticLock);
      window.removeEventListener('wheel', stopProgrammaticLock);
      window.removeEventListener('touchstart', stopProgrammaticLock);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('pagehide', onBeforeUnload);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [syncIndicator]);

  const handleNavClick =
    (id: string) => (event: MouseEvent<HTMLAnchorElement>) => {
      const target = document.getElementById(id);
      if (!target) return;

      event.preventDefault();
      setActiveId(id);
      activeIdRef.current = id;
      programmaticScrollRef.current = true;
      if (scrollIdleTimerRef.current !== null) {
        window.clearTimeout(scrollIdleTimerRef.current);
      }
      scrollIdleTimerRef.current = window.setTimeout(() => {
        programmaticScrollRef.current = false;
        scrollIdleTimerRef.current = null;
      }, 200);

      const reduced = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      target.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'start',
      });
      window.history.replaceState(null, '', `#${id}`);
    };

  return (
    <div className={`${showcaseStyles.shell} items-start`}>
      <nav
        ref={sidebarRef}
        data-bud-sidebar=''
        aria-label='BUD 컴포넌트 목차'
        className={`${showcaseStyles.sidebar} lg:sticky lg:top-0 lg:h-dvh`}
      >
        <span className={showcaseStyles.sidebarTitle}>BUD</span>
        <div ref={navListRef} className={showcaseStyles.navList}>
          <span
            ref={indicatorRef}
            aria-hidden='true'
            className={showcaseStyles.activeIndicator}
          />
          {nav.map(({ category, items }) => (
            <div key={category} className={showcaseStyles.categoryGroup}>
              <span className={showcaseStyles.categoryLabel}>{category}</span>
              {items.length ? (
                items.map((item) => (
                  <a
                    key={item.id}
                    ref={(node) => {
                      linkRefs.current[item.id] = node;
                    }}
                    href={`#${item.id}`}
                    aria-current={activeId === item.id ? 'location' : undefined}
                    onClick={handleNavClick(item.id)}
                    className={showcaseStyles.navLink}
                  >
                    {item.label}
                  </a>
                ))
              ) : (
                <span className={showcaseStyles.navEmpty}>예정</span>
              )}
            </div>
          ))}
        </div>
      </nav>

      <main className={showcaseStyles.main}>
        <header className='flex flex-col gap-[0.5rem]'>
          <h1 className={text.header.h2}>BUD 컴포넌트 확인</h1>
          <p className={`${text.body.body2.regular} ${color.text.secondary}`}>
            <code>@bud-design/ui</code>의 공개 API로 렌더링한다. Hover·Pressed는
            마우스로, Focus visible은 Tab 키로 확인한다.
          </p>
          <nav
            aria-label='Files · Modal 쇼케이스 바로가기'
            className='flex flex-wrap gap-x-3 gap-y-2 lg:hidden'
          >
            {[...fileShowcaseItems, ...modalShowcaseItems].map(
              ({ id, label }) => (
                <a
                  key={id}
                  href={`#${id}`}
                  className={`${text.caption.caption1.regular} ${color.text.link} underline`}
                >
                  {label}
                </a>
              ),
            )}
          </nav>
          <nav
            aria-label='TextField 쇼케이스 바로가기'
            className='flex flex-wrap gap-x-3 gap-y-2 lg:hidden'
          >
            {textFieldShowcaseItems.map(({ id, label }) => (
              <a
                key={id}
                href={`#${id}`}
                className={`${text.caption.caption1.regular} ${color.text.link} underline`}
              >
                {label}
              </a>
            ))}
          </nav>
        </header>

        <article
          id='spinner'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Alert
            </span>
            <h2 className={text.header.h3}>Spinner</h2>
            <a
              href={FIGMA_SPINNER}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Spinner
            </a>
          </div>

          <Section
            id='spinner-sizes'
            title='Size × Tone'
            description='Rive 원본(.riv)에서 생성한 SVG·CSS라 런타임 없이 첫 화면부터 바로 돈다. Inline·Button은 트랙 없는 단색, Page는 트랙과 그라데이션. 모션 줄이기를 켜면 회전 없이 고리만 천천히 옅어졌다 진해진다.'
          >
            <SpinnerTable />
          </Section>

          <Section
            id='spinner-label'
            title='Label'
            description='caption1/regular, 간격 spacing-xs'
          >
            <SpinnerLabel />
          </Section>
        </article>

        <article
          id='tooltip'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Alert
            </span>
            <h2 className={text.header.h3}>Tooltip</h2>
            <a
              href={FIGMA_TOOLTIP}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Tooltip
            </a>
          </div>

          <Section
            id='tooltip-examples'
            title='지원 조합'
            description='트리거 위로 포인터를 옮기거나 Tab으로 포커스한다. 말풍선으로 포인터를 옮겼을 때 유지되는지, Escape로 닫히는지 확인할 수 있다.'
          >
            <TooltipExamples />
          </Section>
        </article>

        <article
          id='toast'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Alert
            </span>
            <h2 className={text.header.h3}>Toast</h2>
            <a
              href={FIGMA_TOAST}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Toast
            </a>
          </div>

          <Section
            id='toast-examples'
            title='조합 · 배치 · 타이머'
            description='표면 bg/secondary · border/divider · radius-lg · 패딩 16/32. 액션은 TextButton(m · primary · underline), 주의 아이콘은 ErrorIcon(color="primary")을 사용한다.'
          >
            <ToastExamples />
          </Section>
        </article>

        <article
          id='snackbar'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Alert
            </span>
            <h2 className={text.header.h3}>Snackbar</h2>
            <a
              href={FIGMA_SNACKBAR}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Snackbar
            </a>
          </div>

          <Section id='snackbar-examples' title='로그인 안내'>
            <SnackbarExamples />
          </Section>
        </article>

        <article
          id='inline-notice'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Alert
            </span>
            <h2 className={text.header.h3}>InlineNotice</h2>
            <a
              href={FIGMA_INLINE_NOTICE}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma InlineNotice
            </a>
          </div>

          <Section
            id='inline-notice-examples'
            title='Callout · Text Error · 폼 오류'
            description='Callout·Info(모바일 PC 전용 안내 · 흰 면/연보라 면), Text·Error(14px PDF·폼 오류 · 16px 아이콘과 액션 조합), 선택 아이콘·TextButton 액션을 지원한다.'
          >
            <InlineNoticeExamples />
          </Section>
        </article>

        <article
          id='banner'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Alert
            </span>
            <h2 className={text.header.h3}>Banner</h2>
            <a
              href={FIGMA_BANNER}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Banner
            </a>
          </div>

          <Section
            id='banner-examples'
            title='OBT 피드백 공지'
            description='PC는 오른쪽 액션(TextButton)과 닫기, 모바일은 Tag · 메시지 전체가 링크다. 배경은 OBT 그라데이션, 강조 문구는 <strong>으로 굵게(PC bold · 모바일 semibold) 표시한다.'
          >
            <BannerExamples />
          </Section>
        </article>

        <article
          id='stepper'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Alert
            </span>
            <h2 className={text.header.h3}>Stepper</h2>
            <a
              href={FIGMA_STEPPER}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Stepper
            </a>
          </div>

          <Section
            id='stepper-examples'
            title='첨삭 4단계 · PC 직무 찾기 문항 세분화'
            description='확정 8px(spacing.xs) 트랙 · 완료/현재 body2 bold · 현재 단계 aria-current="step". 선택 전/후 분리 채움(filledSteps), 문항 세분화(activeSegment), 라벨 숨김(showLabels=false)을 지원한다.'
          >
            <StepperExamples />
          </Section>
        </article>

        <article
          id='progress-bar'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Alert
            </span>
            <h2 className={text.header.h3}>ProgressBar</h2>
            <a
              href={FIGMA_PROGRESS_BAR}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma ProgressBar
            </a>
          </div>

          <Section
            id='progress-bar-examples'
            title='Segmented · Indeterminate · Continuous'
            description='모바일 직무 찾기(Segmented 4px · 간격 2px · 문항 세분화), 경험 맵 로딩(Indeterminate PC 8px / 모바일 4px), 확정 연속 진행률을 지원한다.'
          >
            <ProgressBarExamples />
          </Section>
        </article>

        <article
          id='skeleton'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Alert
            </span>
            <h2 className={text.header.h3}>Skeleton</h2>
            <a
              href={FIGMA_SKELETON}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Skeleton
            </a>
          </div>

          <Section
            id='skeleton-examples'
            title='실제 사용 조합'
            description='Text는 들어올 글자의 줄 높이를 유지하고, Block은 제목 줄 · 말풍선 자리에 쓴다. 간격과 로딩 안내는 각 화면이 맡는다.'
          >
            <SkeletonExamples />
          </Section>
        </article>

        <article
          id='status-indicator'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Alert
            </span>
            <h2 className={text.header.h3}>StatusIndicator</h2>
            <a
              href={FIGMA_STATUS_INDICATOR}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma StatusIndicator
            </a>
          </div>

          <Section
            id='status-indicator-examples'
            title='실제 사용 조합'
            description='활동 행의 작업 상태를 제목 옆에 작게 표시한다. 상태가 없는 행에는 넣지 않고, 라벨을 숨겨도 행 이름에 상태가 이어진다.'
          >
            <StatusIndicatorExamples />
          </Section>
        </article>

        <article
          id='empty-state'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Alert
            </span>
            <h2 className={text.header.h3}>EmptyState</h2>
            <a
              href={FIGMA_EMPTY_STATE}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma EmptyState
            </a>
          </div>

          <Section
            id='empty-state-examples'
            title='실제 사용 조합'
            description='조회가 성공했지만 보여줄 데이터가 없을 때 쓴다. 문구와 다음 행동만 맡고, 배경과 위아래 위치는 각 화면이 정한다.'
          >
            <EmptyStateExamples />
          </Section>
        </article>

        <article
          id='error-state'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Alert
            </span>
            <h2 className={text.header.h3}>ErrorState</h2>
            <a
              href={FIGMA_ERROR_STATE}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma ErrorState
            </a>
          </div>

          <Section
            id='error-state-examples'
            title='실제 사용 조합'
            description='콘텐츠를 불러오거나 작업을 완료하지 못했을 때 실패한 대상과 복구 행동을 보여준다. Page와 Chat은 color.text.default, Section과 재시도 실패 추가 안내는 color.text.secondary를 쓴다.'
          >
            <ErrorStateExamples />
          </Section>
        </article>

        <article
          id='action-button'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Button
            </span>
            <h2 className={text.header.h3}>ActionButton</h2>
            <a
              href={FIGMA_ACTION_BUTTON}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Action Button
            </a>
          </div>

          <Section
            id='action-button-states'
            title='Size × State'
            description='Figma 표와 같은 크기·외형 짝. 첫 열 버튼에 마우스를 올리면 실측 높이가 보인다.'
          >
            <SizeStateTable />
          </Section>

          <Section
            id='action-button-variants'
            title='Variant × Size'
            description='기본 상태'
          >
            <VariantSizeTable />
          </Section>

          <Section
            id='playground'
            title='Playground'
            description='Props를 바꿔 조합을 확인한다. 아래 코드는 선택한 Props를 그대로 보여준다.'
          >
            <Playground />
          </Section>

          <Section id='examples' title='사용 조합'>
            <Examples />
          </Section>
        </article>

        <article
          id='icon-button'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h3}>IconButton</h2>
            <a
              href={FIGMA_ICON_BUTTON}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Icon Button
            </a>
          </div>
          <Section id='icon-button-examples' title='사용 조합'>
            <IconButtonExamples />
          </Section>
        </article>

        <article
          id='text-button'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h3}>TextButton</h2>
            <a
              href={FIGMA_TEXT_BUTTON}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Text Button
            </a>
          </div>
          <Section
            id='text-button-states'
            title='사용처 × State'
            description='Primary는 Hover에서 밑줄, Secondary는 Hover에서 text/default. Disabled·Loading은 text/unactive로 바뀌고 Hover·눌림이 없다.'
          >
            <TextButtonStateTable />
          </Section>
          <Section id='text-button-examples' title='사용 조합'>
            <TextButtonExamples />
          </Section>
        </article>

        <article
          id='social-login-button'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h3}>SocialLoginButton</h2>
            <a
              href={FIGMA_SOCIAL_LOGIN_BUTTON}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Social Login Button
            </a>
          </div>
          <Section
            id='social-login-button-states'
            title='Service × State'
            description='Hover에서도 브랜드 배경을 유지하고 눌림은 0.95 모션만 쓴다. Disabled는 ActionButton Primary 비활성 외형을 따른다.'
          >
            <SocialLoginButtonStateTable />
          </Section>
          <Section id='social-login-button-examples' title='사용 조합'>
            <SocialLoginButtonExamples />
          </Section>
        </article>

        <article
          id='card'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-1'>
            <h2 className={text.header.h3}>Card</h2>
            <a
              href='https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14956-624'
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Card
            </a>
          </div>
          <nav aria-label='Card 사례 바로가기' className='flex flex-wrap gap-4'>
            <TextButton href='#card-examples' color='secondary' underline>
              외형과 크기
            </TextButton>
            <TextButton href='#card-review' color='secondary' underline>
              첨삭 결과
            </TextButton>
            <TextButton href='#card-results' color='secondary' underline>
              Holland 흥미 유형
            </TextButton>
            <TextButton href='#card-activities' color='secondary' underline>
              활동 상세
            </TextButton>
            <TextButton href='#card-agent' color='secondary' underline>
              에이전트 채팅
            </TextButton>
          </nav>
          <Section id='card-examples' title='외형과 크기'>
            <CardExamples />
          </Section>
          <Section id='card-review' title='첨삭 결과'>
            <CardReviewExamples />
          </Section>
          <Section id='card-results' title='추천 결과 · Holland 흥미 유형'>
            <CardHollandExamples />
          </Section>
          <Section id='card-agent' title='에이전트 채팅'>
            <CardAgentExamples />
          </Section>
          <Section id='card-compositions' title='화면별 참고 사례'>
            <a
              href='https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14843-501'
              target='_blank'
              rel='noreferrer'
              className={`self-start underline ${text.caption.caption1.regular} ${color.text.link}`}
            >
              Figma 화면별 지원 조합
            </a>
            <CardCompositions />
          </Section>
        </article>
        <article
          id='link-card'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-1'>
            <h2 className={text.header.h3}>LinkCard</h2>
            <a
              href='https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14954-601'
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma LinkCard
            </a>
          </div>
          <Section
            id='link-card-examples'
            title='사용 조합'
            description='Default에 마우스를 올려 그림자를 확인하세요. 카드를 누르면 같은 화면에서 눌림 효과를 볼 수 있습니다.'
          >
            <LinkCardExamples />
          </Section>
        </article>
        <article id='tag' className='flex scroll-mt-[2rem] flex-col gap-[2rem]'>
          <div className='flex flex-col gap-1'>
            <h2 className={text.header.h3}>Tag</h2>
            <a
              href='https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14953-582'
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Tag
            </a>
          </div>
          <Section
            id='tag-examples'
            title='Neutral outline'
            description='직무나 활동 분류를 한 줄로 표시합니다. 마지막 예시는 너비를 140px로 제한해 긴 문구가 어떻게 줄어드는지 보여 줍니다.'
          >
            <TagExamples />
          </Section>
        </article>

        <article
          id='video'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h3}>Video</h2>
            <a
              href={FIGMA_VIDEO}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Video
            </a>
          </div>
          <Section
            id='video-examples'
            title='사용 조합'
            description='Figma Video · Content 지원 조합(랜딩 경험 정리 시연, 랜딩 첨삭 How It Works, 직무 추천 진입, 직무 추천 결과 시연, No source · Fallback, 모션 줄이기 · 재생 조작)을 실제 시연 영상으로 확인한다.'
          >
            <VideoExamples />
          </Section>
        </article>

        <article
          id='rich-text'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h3}>RichText</h2>
            <a
              href={FIGMA_RICH_TEXT}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma RichText
            </a>
          </div>
          <Section
            id='rich-text-examples'
            title='사용 조합'
            description='첨삭 결과 읽기용 Markdown(총평, 지원 정보 JD·기업 분석·강조 포인트, 활동 상세 원문 AST 인라인 강조, 원문·의견 없음 빈 상태, GFM·임의 HTML 차단·가로 스크롤 검증)을 확인한다. 첨삭은 PC 전용이다.'
          >
            <RichTextExamples />
          </Section>
        </article>

        <article
          id='file-picker'
          className='flex scroll-mt-[2rem] flex-col gap-[1rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Files
            </span>
            <h2 className={text.header.h3}>FilePicker</h2>
            <a
              href='https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14792-282'
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma FilePicker
            </a>
          </div>
          <FilePickerExamples />
        </article>

        <article
          id='file-item'
          className='flex scroll-mt-[2rem] flex-col gap-[1rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Files
            </span>
            <h2 className={text.header.h3}>FileItem</h2>
            <a
              href='https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=14792-308'
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma FileItem
            </a>
          </div>
          <FileItemExamples />
        </article>

        {modalShowcaseItems.map(({ id, label, figmaNode, Examples }) => (
          <article
            key={id}
            id={id}
            className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
          >
            <div className='flex flex-col gap-[0.25rem]'>
              <h2 className={text.header.h3}>{label}</h2>
              <a
                href={`https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=${figmaNode}`}
                target='_blank'
                rel='noreferrer'
                className={`${text.caption.caption1.regular} ${color.text.link} underline`}
              >
                Figma {label}
              </a>
            </div>
            <Section id={`${id}-states`} title='상태와 사용 조합'>
              <Examples />
            </Section>
          </article>
        ))}

        <article
          id='navigation-item'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h3}>NavigationItem</h2>
            <a
              href={FIGMA_NAVIGATION_ITEM}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma NavigationItem
            </a>
          </div>
          <Section
            id='navigation-item-examples'
            title='상태와 사용 조합'
            description='Tab으로 포커스 링과 아이콘 툴팁을 확인한다. Horizontal은 라벨이, Row는 배경색과 함께 라벨·아이콘이, Icon은 안쪽 아이콘이 눌리는 동안 줄어든다.'
          >
            <NavigationItemExamples />
          </Section>
        </article>

        <article
          id='navbar'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Navigation
            </span>
            <h2 className={text.header.h3}>Navbar</h2>
            <a
              href={FIGMA_NAVBAR}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Navbar
            </a>
          </div>
          <Section
            id='navbar-examples'
            title='실제 사용 조합'
            description='PC 홈 상단의 전역 이동 영역이다. 왼쪽에 로고와 Horizontal NavigationItem, 오른쪽에 피드백과 계정 진입(로그인 · MY ActionMenu · 세션 복원 중 투명 자리 확보)을 배치한다.'
          >
            <NavbarExamples />
          </Section>
        </article>

        <article
          id='sidebar'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Navigation
            </span>
            <h2 className={text.header.h3}>Sidebar</h2>
            <a
              href={FIGMA_SIDEBAR}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Sidebar
            </a>
          </div>
          <Section
            id='sidebar-examples'
            title='실제 사용 조합'
            description='PC 작업 화면의 전역 메뉴이다. 기본 접힘 상태에서 호버·빈 영역 클릭으로 펼치고, 접기 버튼이나 바깥 클릭으로 접는다. 화면 높이가 부족하면 내부 스크롤로 겹침 없이 모든 항목에 접근한다.'
          >
            <SidebarExamples />
          </Section>
        </article>

        <article
          id='mobile-navbar'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Navigation
            </span>
            <h2 className={text.header.h3}>MobileNavbar</h2>
            <a
              href={FIGMA_MOBILE_NAVBAR}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma MobileNavbar
            </a>
          </div>
          <Section
            id='mobile-navbar-examples'
            title='실제 사용 조합'
            description='모바일 상단바(Home · Page · Profile · 독립 정책 페이지)와 오른쪽 햄버거 메뉴 패널을 한 조합으로 제공한다. 일반 닫기 시 햄버거 버튼으로 포커스가 복귀하고, 로그아웃 선택 시 패널을 닫은 뒤 ConfirmModal을 연다.'
          >
            <MobileNavbarExamples />
          </Section>
        </article>

        <article
          id='footer'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <span
              className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
            >
              Navigation
            </span>
            <h2 className={text.header.h3}>Footer</h2>
            <a
              href={FIGMA_FOOTER}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Footer
            </a>
          </div>
          <Section
            id='footer-examples'
            title='실제 사용 조합'
            description='랜딩과 독립 약관 페이지의 반응형 푸터이다. 서비스 링크, ActionButton(M · Neutral outline) 피드백 CTA, 회사 정보, Instagram SNS 링크, 정책 링크와 저작권을 PC·모바일 공통 규격으로 제공한다.'
          >
            <FooterExamples />
          </Section>
        </article>

        <article
          id='select-dropdown'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h3}>SelectDropdown</h2>
            <a
              href={FIGMA_SELECT_DROPDOWN}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma SelectDropdown
            </a>
          </div>
          <Section id='select-dropdown-examples' title='사용 조합'>
            <SelectDropdownExamples />
          </Section>
        </article>

        <article
          id='checkbox'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h3}>Checkbox</h2>
            <a
              href={FIGMA_CHECKBOX}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Checkbox
            </a>
          </div>
          <Section
            id='checkbox-states'
            title='Shape × State'
            description='칸마다 눌러 볼 수 있다. 누르면 체크 표시만 0.95로 줄어든다. Mixed를 누르면 Checked가 된다. Focus visible은 Tab 키로 확인한다(color/border/focus 링).'
          >
            <CheckboxStateTable />
          </Section>
          <Section id='checkbox-examples' title='사용 조합'>
            <CheckboxExamples />
          </Section>
        </article>

        <article
          id='radio-group'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h3}>RadioGroup</h2>
            <a
              href={FIGMA_RADIO_GROUP}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma RadioGroup
            </a>
          </div>
          <Section
            id='radio-group-examples'
            title='사용 조합'
            description='Row · Chip · Scale · Card. Chip · Card는 보기 전체, Row · Scale은 표시만 누르면 0.95로 줄어든다. Focus visible은 Tab 키로 확인한다.'
          >
            <RadioGroupExamples />
          </Section>
        </article>
        <article
          id='toggle'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h3}>Toggle</h2>
            <a
              href={FIGMA_TOGGLE}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Toggle
            </a>
          </div>
          <Section id='toggle-examples' title='사용 조합'>
            <ToggleExamples />
          </Section>
        </article>
        <article
          id='tabs'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h3}>Tabs</h2>
            <a
              href={FIGMA_TABS}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Tabs
            </a>
          </div>
          <Section id='tabs-examples' title='사용 조합'>
            <TabsExamples />
          </Section>
        </article>
        <article
          id='accordion'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h3}>Accordion</h2>
            <a
              href={FIGMA_ACCORDION}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma Accordion
            </a>
          </div>
          <Section id='accordion-examples' title='사용 조합'>
            <AccordionExamples />
          </Section>
        </article>
        <article
          id='action-menu'
          className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
        >
          <div className='flex flex-col gap-[0.25rem]'>
            <h2 className={text.header.h3}>ActionMenu</h2>
            <a
              href={FIGMA_ACTION_MENU}
              target='_blank'
              rel='noreferrer'
              className={`${text.caption.caption1.regular} ${color.text.link} underline`}
            >
              Figma ActionMenu
            </a>
          </div>
          <Section
            id='action-menu-examples'
            title='사용 조합'
            description='Hover · 키보드 포커스는 color/bg/hover(200ms ease-out), 행을 누르면 0.95로 줄어든다. 트리거에서 Enter · Space · ↓로 열면 첫 행에 포커스가 간다. 열면 트리거 쪽에서 쏘듯 커지고, 하위 메뉴는 옆으로 나온다.'
          >
            <ActionMenuExamples />
          </Section>
        </article>

        {textFieldShowcaseItems.map(({ id, label, figmaNode, Examples }) => (
          <article
            key={id}
            id={id}
            className='flex scroll-mt-[2rem] flex-col gap-[2rem]'
          >
            <div className='flex flex-col gap-[0.25rem]'>
              <span
                className={`${text.caption.caption1.semibold} ${color.text.secondary}`}
              >
                TextField
              </span>
              <h2 className={text.header.h3}>{label}</h2>
              <a
                href={`https://www.figma.com/design/5k4lh10K3sV1fq297cQviV/?node-id=${figmaNode}`}
                target='_blank'
                rel='noreferrer'
                className={`${text.caption.caption1.regular} ${color.text.link} underline`}
              >
                Figma {label}
              </a>
            </div>
            <Section id={`${id}-examples`} title='상태와 사용 조합'>
              <Examples />
            </Section>
          </article>
        ))}
      </main>
    </div>
  );
}
