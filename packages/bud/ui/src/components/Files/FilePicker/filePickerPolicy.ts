export interface FilePickerPolicy {
  /** 네이티브 파일 탐색기와 검사에 공통으로 사용하는 accept 값 */
  accept: string;
  maxFiles: number;
  maxSizeBytes: number;
}

export type FilePickerError = 'too_many' | 'invalid_type' | 'too_large';

export function validateFileSelection(
  files: readonly File[],
  { accept, maxFiles, maxSizeBytes }: FilePickerPolicy,
): FilePickerError | null {
  if (files.length > maxFiles) return 'too_many';

  const acceptedTypes = accept
    .toLowerCase()
    .split(',')
    .map((type) => type.trim())
    .filter(Boolean);

  if (acceptedTypes.length > 0) {
    for (const file of files) {
      const filename = file.name.toLowerCase();
      const mimeType = file.type.toLowerCase();
      const matchesType = acceptedTypes.some((type) => {
        if (type.startsWith('.')) return filename.endsWith(type);
        if (type.endsWith('/*')) return mimeType.startsWith(type.slice(0, -1));
        return mimeType === type;
      });

      if (!matchesType) return 'invalid_type';
    }
  }

  if (files.some((file) => file.size > maxSizeBytes)) return 'too_large';

  return null;
}
