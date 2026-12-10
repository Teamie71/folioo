import { matchesSignature } from './attachment-signature';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

describe('matchesSignature', () => {
    it.each([
        ['application/pdf', Buffer.from('%PDF-1.4')],
        ['image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])],
        ['image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe0])],
        [DOCX, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14])],
        [PPTX, Buffer.from([0x50, 0x4b, 0x05, 0x06])],
        ['text/plain', Buffer.from('안녕하세요 hello', 'utf8')],
        ['text/markdown', Buffer.from('# 회고\n- 결제 개선', 'utf8')],
    ])('%s 형식이 맞으면 통과한다', (contentType, head) => {
        expect(matchesSignature(contentType, head)).toBe(true);
    });

    it.each([
        ['application/pdf', Buffer.from('<html>')],
        ['image/png', Buffer.from([0xff, 0xd8, 0xff, 0xe0])],
        ['image/jpeg', Buffer.from([0xff, 0xd8])],
        [DOCX, Buffer.from('%PDF-1.4')],
        ['text/plain', Buffer.from([0xff, 0xfe, 0x00, 0x41])],
        ['text/markdown', Buffer.from([0xff, 0xfe, 0x00, 0x41])],
        ['image/gif', Buffer.from('GIF89a')],
    ])('%s 형식이 다르면 거절한다', (contentType, head) => {
        expect(matchesSignature(contentType, head)).toBe(false);
    });

    it('TXT 앞부분이 한글 중간에서 잘려도 통과한다', () => {
        const text = Buffer.from('가나다', 'utf8');
        expect(matchesSignature('text/plain', text.subarray(0, text.length - 1))).toBe(true);
    });
});
