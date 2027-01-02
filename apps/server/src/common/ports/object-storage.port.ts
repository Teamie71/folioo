/**
 * 첨부 원본 저장소 인터페이스. 구현은 `src/infra/storage`(GCS)에 있다.
 *
 * 서명 URL은 1회용이 아니다. 로그·Sentry·checkpoint에 남기거나 LLM에 전달하지 않는다.
 */

export type SignedUpload = {
    url: string;
    /** 업로드할 때 그대로 보내야 하는 헤더. 서명에 포함되어 있어 바꾸면 거절된다. */
    headers: Record<string, string>;
};

export type StoredObjectMetadata = {
    generation: string;
    sizeBytes: number;
    contentType: string | null;
};

/** 목록 조회로 받은 객체 하나 */
export type ListedObject = {
    /** 객체 이름(전체 경로). 파일명이 아니라 `attachments/{id}` 같은 키다 */
    name: string;
    generation: string;
    createdAt: Date;
};

/** 목록 한 쪽. 다음 쪽이 없으면 nextPageToken은 null */
export type ListedObjectPage = {
    items: ListedObject[];
    nextPageToken: string | null;
};

export abstract class ObjectStoragePort {
    /**
     * 새 객체를 PUT으로 올리는 V4 서명 URL을 만든다.
     * Content-Type, 정확한 크기(x-goog-content-length-range), 새 객체만 허용하는 조건
     * (x-goog-if-generation-match: 0)을 서명에 포함한다.
     */
    abstract createUploadUrl(params: {
        objectKey: string;
        contentType: string;
        sizeBytes: number;
        expiresAt: Date;
    }): Promise<SignedUpload>;

    /**
     * 객체를 GET으로 읽는 V4 서명 URL을 만든다.
     * generation을 서명에 포함해 complete에서 확인한 버전만 읽게 한다.
     */
    abstract createDownloadUrl(params: {
        objectKey: string;
        generation: string;
        expiresAt: Date;
    }): Promise<string>;

    /** 객체 메타데이터. 객체가 없으면 null */
    abstract getMetadata(objectKey: string): Promise<StoredObjectMetadata | null>;

    /** generation을 고정해 앞부분 `length`바이트를 읽는다. 파일이 더 짧으면 있는 만큼만 준다. */
    abstract readHead(objectKey: string, generation: string, length: number): Promise<Buffer>;

    /**
     * 현재 객체를 지운다. 객체가 없으면 성공으로 본다(여러 번 호출해도 안전하다).
     * generation을 지정하지 않는다. complete 전에 지우는 PENDING 파일은 generation을 모르고,
     * 버킷은 versioning을 쓰지 않아 객체가 하나뿐이다.
     */
    abstract deleteObject(objectKey: string): Promise<void>;

    /**
     * `prefix`로 시작하는 현재 객체를 이름(바이트) 순서로 한 쪽씩 읽는다.
     * 정합성 점검(FO-192)이 DB와 같은 순서로 맞대어 비교하는 데 쓴다.
     */
    abstract listObjects(params: {
        prefix: string;
        pageToken: string | null;
        maxResults: number;
    }): Promise<ListedObjectPage>;
}
