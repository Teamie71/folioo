import type { FilePickerError, FilePickerPolicy } from '@bud-design/ui';

const agentMaxFiles = 5;
const agentMaxSizeMiB = 100;
const bytesPerMiB = 1024 ** 2;

const agentFormats = [
  { label: 'PDF', extensions: ['.pdf'] },
  { label: 'PNG', extensions: ['.png'] },
  { label: 'JPG/JPEG', extensions: ['.jpg', '.jpeg'] },
  { label: 'DOCX', extensions: ['.docx'] },
  { label: 'PPTX', extensions: ['.pptx'] },
  { label: 'TXT', extensions: ['.txt'] },
  { label: 'MD', extensions: ['.md'] },
];

export const agentFilePolicy = {
  accept: agentFormats.flatMap(({ extensions }) => extensions).join(','),
  maxFiles: agentMaxFiles,
  maxSizeBytes: agentMaxSizeMiB * bytesPerMiB,
} satisfies FilePickerPolicy;

export const agentFileErrors: Record<FilePickerError, string> = {
  too_many: `파일은 한 번에 최대 ${agentMaxFiles}개까지만 첨부할 수 있어요.`,
  invalid_type: '첨부할 수 없는 파일 형식이에요.',
  too_large: `파일당 최대 ${agentMaxSizeMiB}MB까지 첨부할 수 있어요.`,
};
