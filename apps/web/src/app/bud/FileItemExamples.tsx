'use client';

import { useEffect, useRef, useState } from 'react';
import { color, text } from '@bud-design/tokens';
import { TextButton } from '@/components/bud/Button/TextButton';
import { FileItem } from '@/components/bud/Files/FileItem';
import {
  FilePicker,
  type FilePickerError,
  type FilePickerHandle,
} from '@/components/bud/Files/FilePicker';
import { ConfirmModal } from '@/components/bud/Modal/ConfirmModal';

const pdfPolicy = {
  accept: '.pdf,application/pdf',
  maxFiles: 1,
  maxSizeBytes: 10 * 1024 * 1024,
};

const draftName = '팀 프로젝트 사용자 조사 및 결과 발표 자료.pdf';
const portfolioName = '프로젝트 경험과 결과를 정리한 2026년 포트폴리오.pdf';

function TileExample() {
  const [fileName, setFileName] = useState<string | null>(portfolioName);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<FilePickerError>();
  const picker = useRef<FilePickerHandle>(null);

  useEffect(() => {
    if (fileName !== null || open) return;
    picker.current?.focus();
  }, [fileName, open]);

  return (
    <div className='flex min-w-0 flex-col gap-[0.5rem]'>
      <h3 className={text.body.body2.semibold}>Tile · 제거 확인</h3>
      {fileName === null ? (
        <FilePicker
          ref={picker}
          policy={pdfPolicy}
          onFilesSelect={([file]) => {
            setFileName(file.name);
            setError(undefined);
          }}
          onValidationError={setError}
        />
      ) : (
        <FileItem
          appearance='Tile'
          fileName={fileName}
          showRemove
          onRemove={() => setOpen(true)}
        />
      )}
      {error && (
        <p
          role='alert'
          className={`${text.caption.caption1.regular} ${color.text.error}`}
        >
          {error === 'too_many'
            ? 'PDF 파일은 1개만 선택할 수 있어요.'
            : '최대 10MB의 PDF 파일만 업로드 가능해요.'}
        </p>
      )}
      <ConfirmModal
        open={open}
        onOpenChange={setOpen}
        title='이 파일을 정말 삭제하시겠습니까?'
        confirmLabel='삭제'
        confirmButtonColor='default'
        onConfirm={() => setFileName(null)}
      />
    </div>
  );
}

export function FileItemExamples() {
  const [draftAttached, setDraftAttached] = useState(true);

  return (
    <div className='flex w-full max-w-[29.75rem] flex-col gap-[1.5rem]'>
      <div className='flex flex-col gap-[0.5rem]'>
        <h3 className={text.body.body2.semibold}>Row · 보낸 첨부</h3>
        <FileItem fileName='제목.pdf' fileSize='1.2 MB' />
        <FileItem fileName='서버에서 복원한 첨부.pdf' />
      </div>
      <div className='flex flex-col items-start gap-[0.5rem]'>
        <h3 className={text.body.body2.semibold}>Row · 전송 전 첨부</h3>
        {draftAttached ? (
          <FileItem
            fileName={draftName}
            fileSize='1.2 MB'
            showRemove
            onRemove={() => setDraftAttached(false)}
          />
        ) : (
          <TextButton onClick={() => setDraftAttached(true)}>
            예시 첨부 복원
          </TextButton>
        )}
      </div>
      <TileExample />
    </div>
  );
}
