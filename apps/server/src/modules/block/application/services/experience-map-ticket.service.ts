import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

const DEFAULT_TICKET_TTL_SECONDS = 300;

// turn: 대화 턴 실행용(한도 차감됨), read: 대화 내역 조회용(한도 차감 없음, 턴 실행 불가)
export type ExperienceMapTicketScope = 'turn' | 'read';

interface ExperienceMapTicketPayload {
    sub: string;
    sid: string;
    bid: string;
    scope: ExperienceMapTicketScope;
    rid?: string;
    /** 이번 턴의 첨부 ID(FO-188). AI 서버는 요청 본문이 아니라 이 값만 첨부로 인정한다. */
    aids?: string[];
}

export interface IssuedTicket {
    ticket: string;
    expiresIn: number;
    /** 티켓의 exp */
    expiresAt: Date;
}

@Injectable()
export class ExperienceMapTicketService {
    constructor(
        private readonly jwtService: JwtService,
        private readonly configService: ConfigService
    ) {}

    issueTicket(
        userId: number,
        sessionId: string,
        blockId: string,
        scope: ExperienceMapTicketScope,
        requestId?: string,
        attachmentIds: string[] = []
    ): IssuedTicket {
        const expiresIn = Number(
            this.configService.get<string>('EXPMAP_TICKET_TTL_SECONDS') ??
                DEFAULT_TICKET_TTL_SECONDS
        );
        const payload: ExperienceMapTicketPayload = {
            sub: String(userId),
            sid: sessionId,
            bid: blockId,
            scope,
            // 턴 티켓은 request_id에 묶어 티켓 1장으로 턴 1회만 실행되게 한다
            ...(requestId && { rid: requestId }),
            // 첨부가 없으면 claim을 넣지 않아 기존 티켓과 같은 모양을 유지한다
            ...(attachmentIds.length > 0 && { aids: attachmentIds }),
        };
        const ticket = this.jwtService.sign(payload, { expiresIn });
        const { exp } = this.jwtService.decode<{ exp: number }>(ticket);
        return { ticket, expiresIn, expiresAt: new Date(exp * 1000) };
    }
}
