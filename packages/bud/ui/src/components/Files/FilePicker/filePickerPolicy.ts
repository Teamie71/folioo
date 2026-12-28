export interface FilePickerPolicy {
  /** 네이티브 파일 탐색기와 검사에 공통으로 사용하는 accept 값 */
  accept: string;
  maxFiles: number;
  maxSizeBytes: number;
}

export type FilePickerError = 'too_many' | 'invalid_type' | 'too_large';

export interface FilePickerPartitionResult {
  accepted: File[];
  errors: FilePickerError[];
}

function parseAcceptedTypes(accept: string): string[] {
  return accept
    .toLowerCase()
    .split(',')
    .map((type) => type.trim())
    .filter(Boolean);
}

function matchesAcceptedType(file: File, acceptedTypes: readonly string[]): boolean {
  if (acceptedTypes.length === 0) return true;
  const filename = file.name.toLowerCase();
  const mimeType = file.type.toLowerCase();
  return acceptedTypes.some((type) => {
    if (type.startsWith('.')) return filename.endsWith(type);
    if (type.endsWith('/*')) return mimeType.startsWith(type.slice(0, -1));
    return mimeType === type;
  });
}

export function validateFileSelection(
  files: readonly File[],
  { accept, maxFiles, maxSizeBytes }: FilePickerPolicy,
): FilePickerError | null {
  if (files.length > maxFiles) return 'too_many';

  const acceptedTypes = parseAcceptedTypes(accept);
  for (const file of files) {
    if (!matchesAcceptedType(file, acceptedTypes)) return 'invalid_type';
  }

  if (files.some((file) => file.size > maxSizeBytes)) return 'too_large';

  return null;
}

/**
 * 다중 첨부 부분 통과 검사.
 * 형식 미준수·용량 초과 파일은 개별 제외하고, 남은 파일은 `maxFiles - currentCount`까지만 통과시킨다.
 */
export function partitionFileSelection(
  files: readonly File[],
  { accept, maxFiles, maxSizeBytes }: FilePickerPolicy,
  currentCount = 0,
): FilePickerPartitionResult {
  const acceptedTypes = parseAcceptedTypes(accept);
  const valid: File[] = [];
  const errors: FilePickerError[] = [];
  const pushError = (error: FilePickerError) => {
    if (!errors.includes(error)) errors.push(error);
  };

  for (const file of files) {
    if (!matchesAcceptedType(file, acceptedTypes)) {
      pushError('invalid_type');
      continue;
    }
    if (file.size > maxSizeBytes) {
      pushError('too_large');
      continue;
    }
    valid.push(file);
  }

  const remaining = Math.max(0, maxFiles - currentCount);
  if (valid.length > remaining) {
    pushError('too_many');
    return { accepted: valid.slice(0, remaining), errors };
  }

  return { accepted: valid, errors };
}
