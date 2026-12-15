'use client';

import { useState } from 'react';
import { color, text } from '@bud-design/tokens';
import {
  FilePicker,
  type FilePickerError,
  type FilePickerPolicy,
  type FilePickerProps,
} from '@/components/bud/Files/FilePicker';

const previewPolicy = {
  accept: '.pdf,application/pdf',
  maxFiles: 1,
  maxSizeBytes: 10 * 1024 * 1024,
} satisfies FilePickerPolicy;

const previewErrors: Record<FilePickerError, string> = {
  too_many: 'PDF 파일은 1개만 선택할 수 있어요.',
  invalid_type: '최대 10MB의 PDF 파일만 업로드 가능해요.',
  too_large: '최대 10MB의 PDF 파일만 업로드 가능해요.',
};

type PickerExampleProps = Pick<FilePickerProps, 'appearance' | 'state'> & {
  title: string;
};

function PickerExample({ title, appearance, state }: PickerExampleProps) {
  const [filename, setFilename] = useState<string>();
  const [error, setError] = useState<FilePickerError>();

  return (
    <div className='flex min-w-0 flex-col items-start gap-[0.5rem]'>
      <h3 className={text.body.body2.semibold}>{title}</h3>
      <FilePicker
        {...(appearance === 'Icon'
          ? { appearance, state }
          : { appearance: 'Area' })}
        policy={previewPolicy}
        onFilesSelect={([file]) => {
          setFilename(file.name);
          setError(undefined);
        }}
        onValidationError={setError}
      />
      <output
        className={`${text.caption.caption1.regular} ${color.text.secondary} max-w-full wrap-anywhere`}
      >
        {filename}
      </output>
      {error && (
        <p
          role='alert'
          className={`${text.caption.caption1.regular} ${color.text.error}`}
        >
          {previewErrors[error]}
        </p>
      )}
    </div>
  );
}

export function FilePickerExamples() {
  return (
    <div className='flex w-full max-w-[29.75rem] flex-col gap-[1.5rem]'>
      <PickerExample title='Area' />
      <div className='flex flex-wrap gap-[2rem]'>
        <PickerExample title='Icon · Default' appearance='Icon' />
        <PickerExample title='Icon · Hover' appearance='Icon' state='Hover' />
      </div>
    </div>
  );
}
