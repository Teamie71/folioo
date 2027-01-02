import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { createOpenApiDocument } from './config/swagger.config';

const OPENAPI_FILE_PATH = resolve(__dirname, '../openapi.json');
const logger = new Logger('OpenApiExport');

async function renderOpenApiJson(): Promise<string> {
    const app = await NestFactory.create(AppModule, {
        preview: true,
        abortOnError: false,
        logger: ['error'],
    });
    const document = await createOpenApiDocument(app);
    await app.close();
    return `${JSON.stringify(document, null, 2)}\n`;
}

function isCommittedFileLatest(latestJson: string): boolean {
    return existsSync(OPENAPI_FILE_PATH) && readFileSync(OPENAPI_FILE_PATH, 'utf8') === latestJson;
}

async function run(): Promise<void> {
    const latestJson = await renderOpenApiJson();

    if (!process.argv.includes('--check')) {
        writeFileSync(OPENAPI_FILE_PATH, latestJson);
        return;
    }

    if (!isCommittedFileLatest(latestJson)) {
        logger.error(
            'openapi.json이 코드와 다릅니다. 저장소 루트에서 pnpm run api:openapi를 실행하고 변경된 파일을 커밋하세요.'
        );
        process.exitCode = 1;
    }
}

run().catch((error: unknown) => {
    logger.error(error instanceof Error ? error.stack : String(error));
    process.exitCode = 1;
});
