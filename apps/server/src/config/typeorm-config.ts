import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions, TypeOrmOptionsFactory } from '@nestjs/typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { LoggerOptions } from 'typeorm';
import { RedactingTypeOrmLogger } from './redacting-typeorm-logger';

@Injectable()
export class TypeOrmConfigService implements TypeOrmOptionsFactory {
    constructor(private readonly configService: ConfigService) {}

    createTypeOrmOptions(): TypeOrmModuleOptions {
        const profile = this.configService.get<string>('APP_PROFILE', 'local');
        const isProd = profile === 'prod';
        const supabaseOptions = this.resolveSupabaseOptions(profile);
        const logging: LoggerOptions = !isProd ? ['error', 'query'] : false;

        return {
            type: 'postgres',
            host: supabaseOptions?.host ?? this.configService.get<string>('DB_HOST'),
            port:
                supabaseOptions?.port ?? Number(this.configService.get<string>('DB_PORT') ?? 5432),
            username: supabaseOptions?.username ?? this.configService.get<string>('DB_USERNAME'),
            password: supabaseOptions?.password ?? this.configService.get<string>('DB_PASSWORD'),
            database: supabaseOptions?.database ?? this.configService.get<string>('DB_SCHEMA'),
            autoLoadEntities: true,
            synchronize: false,
            logging,
            // 첨부 파일명 같은 개인정보가 쿼리 파라미터로 로그에 남지 않게 한다.
            logger: new RedactingTypeOrmLogger(logging),
            namingStrategy: new SnakeNamingStrategy(),
        };
    }

    private resolveSupabaseOptions(
        profile: string
    ): { host: string; port: number; username: string; password: string; database: string } | null {
        if (profile === 'local') {
            return null;
        }

        const supabaseDbUrl = this.configService.get<string>('SUPABASE_DB_URL');
        if (!supabaseDbUrl) {
            return null;
        }

        try {
            const parsed = new URL(supabaseDbUrl);
            const databasePath = parsed.pathname.replace(/^\//, '');

            if (!databasePath) {
                return null;
            }

            return {
                host: parsed.hostname,
                port: Number(parsed.port || 5432),
                username: decodeURIComponent(parsed.username),
                password: decodeURIComponent(parsed.password),
                database: databasePath,
            };
        } catch {
            return null;
        }
    }
}
