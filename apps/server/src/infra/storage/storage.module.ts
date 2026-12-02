import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ObjectStoragePort } from 'src/common/ports/object-storage.port';
import { GcsObjectStorageAdapter } from './gcs-object-storage.adapter';

@Module({
    imports: [ConfigModule],
    providers: [
        GcsObjectStorageAdapter,
        {
            provide: ObjectStoragePort,
            useExisting: GcsObjectStorageAdapter,
        },
    ],
    exports: [ObjectStoragePort],
})
export class StorageModule {}
