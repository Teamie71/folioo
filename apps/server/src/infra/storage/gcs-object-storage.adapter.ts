import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Bucket, Storage } from '@google-cloud/storage';
import {
    ListedObjectPage,
    ObjectStoragePort,
    SignedUpload,
    StoredObjectMetadata,
} from 'src/common/ports/object-storage.port';

/**
 * GCS 어댑터.
 *
 * 인증은 ADC(Application Default Credentials)를 쓰고 JSON 키 파일을 받지 않는다.
 * - VM: 연결된 서비스 계정으로 IAM signBlob을 호출해 서명한다.
 *   서비스 계정에 roles/iam.serviceAccountTokenCreator가 필요하다.
 * - 로컬: `gcloud auth application-default login --impersonate-service-account=<dev 계정>`
 *
 * 버킷은 환경변수 ATTACHMENT_BUCKET으로 받는다. DB에는 버킷 이름을 저장하지 않는다.
 * 버킷이 없는 환경(업로드를 끈 환경)에서도 서버가 뜨도록 첫 호출 때 클라이언트를 만든다.
 */
@Injectable()
export class GcsObjectStorageAdapter extends ObjectStoragePort {
    private bucket: Bucket | null = null;

    constructor(private readonly configService: ConfigService) {
        super();
    }

    async createUploadUrl(params: {
        objectKey: string;
        contentType: string;
        sizeBytes: number;
        expiresAt: Date;
    }): Promise<SignedUpload> {
        const headers = {
            'Content-Type': params.contentType,
            // 최솟값과 최댓값을 모두 신고한 크기로 서명해 다른 크기의 업로드를 막는다.
            'x-goog-content-length-range': `${params.sizeBytes},${params.sizeBytes}`,
            // 이미 객체가 있으면 412. complete 이후 generation이 바뀌지 않게 한다.
            'x-goog-if-generation-match': '0',
        };
        const [url] = await this.getBucket()
            .file(params.objectKey)
            .getSignedUrl({
                version: 'v4',
                action: 'write',
                expires: params.expiresAt,
                contentType: params.contentType,
                extensionHeaders: {
                    'x-goog-content-length-range': headers['x-goog-content-length-range'],
                    'x-goog-if-generation-match': headers['x-goog-if-generation-match'],
                },
            });
        return { url, headers };
    }

    async createDownloadUrl(params: {
        objectKey: string;
        generation: string;
        expiresAt: Date;
    }): Promise<string> {
        // generation을 지정한 File은 서명 URL의 query에 generation을 넣어 함께 서명한다.
        const [url] = await this.getBucket()
            .file(params.objectKey, { generation: Number(params.generation) })
            .getSignedUrl({ version: 'v4', action: 'read', expires: params.expiresAt });
        return url;
    }

    async getMetadata(objectKey: string): Promise<StoredObjectMetadata | null> {
        try {
            const [metadata] = await this.getBucket().file(objectKey).getMetadata();
            if (metadata.generation === undefined || metadata.size === undefined) {
                throw new Error(`GCS 메타데이터에 generation 또는 size가 없습니다: ${objectKey}`);
            }
            return {
                generation: String(metadata.generation),
                sizeBytes: Number(metadata.size),
                contentType: metadata.contentType ?? null,
            };
        } catch (error) {
            if (isNotFound(error)) {
                return null;
            }
            throw error;
        }
    }

    async readHead(objectKey: string, generation: string, length: number): Promise<Buffer> {
        const [data] = await this.getBucket()
            .file(objectKey, { generation: Number(generation) })
            .download({ start: 0, end: length - 1 });
        return data;
    }

    async deleteObject(objectKey: string): Promise<void> {
        try {
            await this.getBucket().file(objectKey).delete();
        } catch (error) {
            if (isNotFound(error)) {
                return;
            }
            throw error;
        }
    }

    async listObjects(params: {
        prefix: string;
        pageToken: string | null;
        maxResults: number;
    }): Promise<ListedObjectPage> {
        // GCS는 이름의 사전순(바이트 순)으로 돌려준다. 필요한 필드만 받아 응답을 줄인다.
        const [files, nextQuery] = await this.getBucket().getFiles({
            prefix: params.prefix,
            maxResults: params.maxResults,
            pageToken: params.pageToken ?? undefined,
            autoPaginate: false,
            fields: 'items(name,generation,timeCreated),nextPageToken',
        });
        // fields를 지정하면 라이브러리가 File 대신 GCS 응답 원본 객체를 돌려준다(타입은 File[]로 같다).
        const items = (files as unknown as ListedFile[]).map((file) => {
            const { name, generation, timeCreated } = fieldsOf(file);
            if (!name || generation === undefined || timeCreated === undefined) {
                throw new Error('GCS 목록에 name, generation 또는 timeCreated가 없습니다');
            }
            return {
                name,
                generation: String(generation),
                createdAt: new Date(timeCreated),
            };
        });
        const nextPageToken =
            nextQuery && 'pageToken' in nextQuery && nextQuery.pageToken
                ? nextQuery.pageToken
                : null;
        return { items, nextPageToken };
    }

    private getBucket(): Bucket {
        if (!this.bucket) {
            const bucketName = this.configService.getOrThrow<string>('ATTACHMENT_BUCKET');
            this.bucket = new Storage({
                retryOptions: { autoRetry: true, maxRetries: 2, totalTimeout: 30 },
            }).bucket(bucketName);
        }
        return this.bucket;
    }
}

type ListedFields = {
    name?: string;
    generation?: string | number;
    timeCreated?: string;
};

/** `getFiles`가 돌려준 항목. `fields` 지정 시 원본 객체, 아니면 `metadata`를 가진 File. */
type ListedFile = ListedFields & { metadata?: ListedFields };

function fieldsOf(file: ListedFile): ListedFields {
    if (file.metadata) {
        return { ...file.metadata, name: file.name ?? file.metadata.name };
    }
    return file;
}

function isNotFound(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === 404
    );
}
