#!/usr/bin/env node
/*
  첨부 업로드 스모크 테스트 (FO-187)

  프론트 없이 발급 → GCS PUT → complete 순서를 확인한다.
  --negative를 주면 서명 조건을 어긴 PUT이 GCS에서 거절되는지도 확인한다.

  준비
  ----
  - 서버: ATTACHMENT_UPLOAD_ENABLED=true, ATTACHMENT_BUCKET 설정
  - 버킷: CORS·IAM 설정 (FO-186)
  - access token: docs/API.md의 Swagger 절차로 발급

  사용법
  ------
  FOLIOO_ACCESS_TOKEN=... node scripts/attachment-upload-smoke.mjs --file ./sample.pdf
  FOLIOO_ACCESS_TOKEN=... node scripts/attachment-upload-smoke.mjs --file ./sample.pdf --negative
  FOLIOO_ACCESS_TOKEN=... node scripts/attachment-upload-smoke.mjs --base http://localhost:3000 --file ./a.txt

  보안
  ----
  - 서명 URL과 파일명은 출력하지 않는다. URL은 1회용이 아니다.
  - 토큰을 이 파일에 적지 않는다.
*/
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';

const MIME_BY_EXTENSION = {
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.txt': 'text/plain',
};

function parseArgs(argv) {
    const args = { base: 'https://dev-api.folioo.ai.kr', tokenEnv: 'FOLIOO_ACCESS_TOKEN' };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--base') args.base = argv[++i];
        else if (arg === '--file') args.file = argv[++i];
        else if (arg === '--token-env') args.tokenEnv = argv[++i];
        else if (arg === '--negative') args.negative = true;
        else throw new Error(`알 수 없는 옵션: ${arg}`);
    }
    if (!args.file) throw new Error('--file <path>가 필요합니다.');
    return args;
}

async function api(base, token, method, path, body) {
    const response = await fetch(`${base}${path}`, {
        method,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    const json = await response.json().catch(() => null);
    return { status: response.status, json };
}

function describe(json) {
    return json?.error ? `${json.error.errorCode} ${json.error.reason}` : '';
}

async function issue(base, token, file, data, contentType) {
    const issued = await api(base, token, 'POST', '/attachments', {
        filename: basename(file),
        content_type: contentType,
        size_bytes: data.length,
    });
    if (issued.status !== 201 && issued.status !== 200) {
        throw new Error(`발급 실패: ${issued.status} ${describe(issued.json)}`);
    }
    return issued.json.result;
}

async function put(upload, data, headerOverrides = {}) {
    const headers = { ...upload.headers, ...headerOverrides };
    for (const [key, value] of Object.entries(headerOverrides)) {
        if (value === undefined) delete headers[key];
    }
    // 로그인 Authorization 헤더나 쿠키는 보내지 않는다.
    const response = await fetch(upload.upload_url, { method: 'PUT', headers, body: data });
    // GCS XML 오류 응답의 <Code>만 꺼낸다. 본문 전체는 서명 정보를 담을 수 있어 출력하지 않는다.
    const text = response.ok ? '' : await response.text().catch(() => '');
    const code = text.match(/<Code>([^<]+)<\/Code>/)?.[1] ?? '';
    return { status: response.status, code };
}

/** 서명 조건 위반은 GCS가 4xx로 거절해야 한다. 5xx는 거절 근거가 아니므로 실패로 본다. */
function isClientError(status) {
    return status >= 400 && status < 500;
}

const results = [];
function check(name, ok, detail) {
    results.push({ name, ok });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`);
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const token = process.env[args.tokenEnv];
    if (!token) throw new Error(`${args.tokenEnv} 환경변수가 필요합니다.`);

    const contentType = MIME_BY_EXTENSION[extname(args.file).toLowerCase()];
    if (!contentType) throw new Error('지원하지 않는 확장자입니다.');
    const data = await readFile(args.file);

    // 1. 정상 흐름
    const upload = await issue(args.base, token, args.file, data, contentType);
    check('발급', !!upload.attachment_id, `attachment_id=${upload.attachment_id}`);

    const uploaded = await put(upload, data);
    check('GCS PUT', uploaded.status === 200, `status=${uploaded.status} ${uploaded.code}`);

    const duplicate = await put(upload, data);
    check(
        '같은 URL로 다시 PUT하면 412',
        duplicate.status === 412,
        `status=${duplicate.status} ${duplicate.code}`
    );

    const completed = await api(
        args.base,
        token,
        'POST',
        `/attachments/${upload.attachment_id}/complete`
    );
    check(
        'complete',
        completed.status < 300 && completed.json?.result?.status === 'READY',
        `status=${completed.status} ${completed.json?.result?.status ?? describe(completed.json)}`
    );

    const again = await api(
        args.base,
        token,
        'POST',
        `/attachments/${upload.attachment_id}/complete`
    );
    check(
        'complete 재호출(멱등)',
        again.json?.result?.status === 'READY',
        `status=${again.status}`
    );

    // 2. 서명 조건 위반 (FO-186 서명 검증)
    if (args.negative) {
        const cases = [
            ['크기 헤더 없이 PUT', { 'x-goog-content-length-range': undefined }, data],
            ['신고와 다른 크기로 PUT', {}, Buffer.concat([data, Buffer.from(' ')])],
            ['Content-Type을 바꿔 PUT', { 'Content-Type': 'text/html' }, data],
            ['새 파일 조건 헤더 없이 PUT', { 'x-goog-if-generation-match': undefined }, data],
        ];
        for (const [name, overrides, body] of cases) {
            const target = await issue(args.base, token, args.file, data, contentType);
            const rejected = await put(target, body, overrides);
            check(
                `${name}은 4xx로 거절`,
                isClientError(rejected.status),
                `status=${rejected.status} ${rejected.code}`
            );
        }
    }

    const failed = results.filter((result) => !result.ok).length;
    console.log(`\n${results.length - failed}/${results.length} 통과`);
    process.exit(failed ? 1 : 0);
}

main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
});
