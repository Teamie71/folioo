/**
 * 파일 앞부분으로 실제 형식을 확인한다. 규칙은 AI 서버의 `validate_signature`와 같다.
 *
 * 확장자와 MIME은 클라이언트가 정하는 값이라 위조할 수 있다. 다만 DOCX와 PPTX는
 * 모두 ZIP이라 signature만으로 구분할 수 없고, TXT 전체의 UTF-8 검사와 문서 파싱은
 * AI 서버가 맡는다(읽을 수 없으면 file_unreadable).
 */

const ZIP_SIGNATURES = [
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from([0x50, 0x4b, 0x05, 0x06]),
    Buffer.from([0x50, 0x4b, 0x07, 0x08]),
];

const FILE_SIGNATURES: Readonly<Record<string, readonly Buffer[]>> = {
    'application/pdf': [Buffer.from('%PDF-', 'ascii')],
    'image/png': [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    'image/jpeg': [Buffer.from([0xff, 0xd8, 0xff])],
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ZIP_SIGNATURES,
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': ZIP_SIGNATURES,
};

const TEXT_TYPES: readonly string[] = ['text/plain', 'text/markdown'];

export function matchesSignature(contentType: string, head: Buffer): boolean {
    const signatures = Object.prototype.hasOwnProperty.call(FILE_SIGNATURES, contentType)
        ? FILE_SIGNATURES[contentType]
        : undefined;
    if (!signatures) {
        // text/plain·text/markdown은 signature가 없다. 앞부분이 UTF-8로 읽히는지로 판정한다.
        // 한글은 3바이트라 고정 길이로 자르면 문자 중간에서 끊기므로 stream 모드로
        // 디코딩해 끝의 잘린 문자는 오류로 보지 않는다.
        return TEXT_TYPES.includes(contentType) && isUtf8Prefix(head);
    }
    return signatures.some(
        (signature) =>
            head.length >= signature.length && head.subarray(0, signature.length).equals(signature)
    );
}

function isUtf8Prefix(head: Buffer): boolean {
    try {
        new TextDecoder('utf-8', { fatal: true }).decode(head, { stream: true });
        return true;
    } catch {
        return false;
    }
}
