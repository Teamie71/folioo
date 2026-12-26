import {
  validateFileSelection,
  type FilePickerError,
  type FilePickerPolicy,
} from '@/components/bud/Files/FilePicker';

const bytesPerMiB = 1024 ** 2;
const pdfLimit = 10;

export const correctionFilePolicy = {
  accept: '.pdf,application/pdf',
  maxFiles: 1,
  maxSizeBytes: pdfLimit * bytesPerMiB,
} satisfies FilePickerPolicy;

export async function validateCorrectionPdfSelection(
  files: readonly File[],
): Promise<FilePickerError | null> {
  const error = validateFileSelection(files, correctionFilePolicy);
  if (error || !files.length) return error;

  const [file] = files;
  if (!file.name.toLowerCase().endsWith('.pdf')) return 'invalid_type';
  if (file.type && file.type !== 'application/pdf') return 'invalid_type';

  try {
    return (await file.slice(0, 5).text()) === '%PDF-' ? null : 'invalid_type';
  } catch {
    return 'invalid_type';
  }
}

const pdfTypeOrSizeError =
  '최대 ' + pdfLimit + 'MB의 PDF 파일만 업로드 가능해요.';

export const correctionFileErrors: Record<FilePickerError, string> = {
  too_many:
    'PDF 파일은 ' + correctionFilePolicy.maxFiles + '개만 업로드할 수 있어요.',
  invalid_type: pdfTypeOrSizeError,
  too_large: pdfTypeOrSizeError,
};

export { agentFileErrors, agentFilePolicy } from './agentChatAttachmentPolicy';
