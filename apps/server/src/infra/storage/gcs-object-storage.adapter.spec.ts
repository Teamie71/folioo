import { ConfigService } from '@nestjs/config';
import { GcsObjectStorageAdapter } from './gcs-object-storage.adapter';

const getFiles = jest.fn();

jest.mock('@google-cloud/storage', () => ({
    Storage: jest.fn().mockImplementation(() => ({
        bucket: jest.fn(() => ({ getFiles })),
    })),
}));

describe('GcsObjectStorageAdapter.listObjects', () => {
    const create = () =>
        new GcsObjectStorageAdapter(new ConfigService({ ATTACHMENT_BUCKET: 'bucket' }));
    const params = { prefix: 'attachments/', pageToken: null, maxResults: 1000 };

    beforeEach(() => getFiles.mockReset());

    it('fields를 지정해 받은 원본 객체에서 이름·generation·생성 시각을 읽는다', async () => {
        // @google-cloud/storage 7.x는 fields를 주면 File 대신 API 응답 항목을 그대로 돌려준다.
        getFiles.mockResolvedValue([
            [
                {
                    name: 'attachments/a',
                    generation: '1700000000000001',
                    timeCreated: '2027-01-01T00:00:00.000Z',
                },
                {
                    name: 'attachments/b',
                    generation: 1700000000000002,
                    timeCreated: '2027-01-02T00:00:00.000Z',
                },
            ],
            { pageToken: 'next' },
        ]);

        const page = await create().listObjects(params);

        expect(getFiles).toHaveBeenCalledWith(
            expect.objectContaining({
                prefix: 'attachments/',
                maxResults: 1000,
                autoPaginate: false,
                fields: 'items(name,generation,timeCreated),nextPageToken',
            })
        );
        expect(page).toEqual({
            items: [
                {
                    name: 'attachments/a',
                    generation: '1700000000000001',
                    createdAt: new Date('2027-01-01T00:00:00.000Z'),
                },
                {
                    name: 'attachments/b',
                    generation: '1700000000000002',
                    createdAt: new Date('2027-01-02T00:00:00.000Z'),
                },
            ],
            nextPageToken: 'next',
        });
    });

    it('metadata를 가진 File 형태도 읽는다', async () => {
        getFiles.mockResolvedValue([
            [
                {
                    name: 'attachments/a',
                    metadata: { generation: '7', timeCreated: '2027-01-01T00:00:00.000Z' },
                },
            ],
            null,
        ]);

        const page = await create().listObjects(params);

        expect(page).toEqual({
            items: [
                {
                    name: 'attachments/a',
                    generation: '7',
                    createdAt: new Date('2027-01-01T00:00:00.000Z'),
                },
            ],
            nextPageToken: null,
        });
    });

    it('다음 쪽 토큰을 그대로 넘긴다', async () => {
        getFiles.mockResolvedValue([[], null]);
        await create().listObjects({ ...params, pageToken: 'token-1' });
        expect(getFiles).toHaveBeenCalledWith(expect.objectContaining({ pageToken: 'token-1' }));
    });

    it('필수 필드가 없으면 실패한다', async () => {
        getFiles.mockResolvedValue([
            [{ name: 'attachments/a', timeCreated: '2027-01-01T00:00:00.000Z' }],
            null,
        ]);
        await expect(create().listObjects(params)).rejects.toThrow('GCS 목록에');
    });
});
