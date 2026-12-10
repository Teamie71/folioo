jest.mock('typeorm-transactional', () => ({ Transactional: () => () => undefined }));
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ExperienceMapTicketFacade } from './experience-map-ticket.facade';
import { ExperienceMapTicketService } from '../services/experience-map-ticket.service';
import { BlockService } from '../services/block.service';
import { AiExperienceSessionService } from '../services/ai-experience-session.service';
import { AiAgentUsageService } from '../services/ai-agent-usage.service';
import { AttachmentLinkService } from 'src/modules/attachment/application/services/attachment-link.service';
import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';

const ATTACHMENT_ID = '8f1c2d3e-4b5a-4c6d-8e7f-90a1b2c3d4e5';
const OTHER_ID = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';

describe('ExperienceMapTicketFacade', () => {
    const jwtService = new JwtService({ secret: 'test-secret' });
    const ticketService = new ExperienceMapTicketService(jwtService, new ConfigService());
    let calls: string[];
    let usage: Record<string, jest.Mock>;
    let links: Record<string, jest.Mock>;
    let facade: ExperienceMapTicketFacade;

    beforeEach(() => {
        calls = [];
        usage = {
            lockUser: jest.fn(() => calls.push('lockUser')),
            hasReservation: jest.fn(() => Promise.resolve(false)),
            consume: jest.fn(() => calls.push('consume')),
        };
        links = {
            prepareTicketAttachments: jest.fn((_u, _r, _b, ids?: string[]) => {
                calls.push('prepare');
                return Promise.resolve(ids ?? []);
            }),
            saveTicketLinks: jest.fn(() => calls.push('saveLink')),
        };
        facade = new ExperienceMapTicketFacade(
            { findExperienceOrThrow: jest.fn() } as unknown as BlockService,
            {
                getOrCreate: jest.fn().mockResolvedValue({ sessionId: 'session-1' }),
            } as unknown as AiExperienceSessionService,
            ticketService,
            usage as unknown as AiAgentUsageService,
            links as unknown as AttachmentLinkService
        );
    });

    it('턴 티켓은 scope=turn과 rid를 담는다', () => {
        const { ticket } = ticketService.issueTicket(1, 'session-1', '12', 'turn', 'req-1');

        expect(jwtService.verify(ticket)).toMatchObject({ scope: 'turn', rid: 'req-1' });
    });

    it('첨부가 없으면 티켓에 aids를 넣지 않고 빈 목록으로 연결을 건너뛴다', async () => {
        const res = await facade.issueTicket(1, '12');

        expect(jwtService.verify<Record<string, unknown>>(res.ticket)).not.toHaveProperty('aids');
        expect(res.attachment_ids).toEqual([]);
        expect(links.saveTicketLinks).toHaveBeenCalledWith(
            expect.objectContaining({ attachmentIds: [] })
        );
    });

    it('첨부를 확인한 뒤 기록하고, 티켓 aids와 같은 순서로 티켓 만료 시각까지 연결한다', async () => {
        const res = await facade.issueTicket(1, '12', 'req-1', [OTHER_ID, ATTACHMENT_ID]);
        const payload = jwtService.verify<{ aids: string[]; exp: number }>(res.ticket);

        expect(payload.aids).toEqual([OTHER_ID, ATTACHMENT_ID]);
        expect(res.attachment_ids).toEqual([OTHER_ID, ATTACHMENT_ID]);
        expect(calls).toEqual(['lockUser', 'prepare', 'consume', 'saveLink']);
        expect(links.saveTicketLinks).toHaveBeenCalledWith({
            userId: 1,
            requestId: 'req-1',
            attachmentIds: [OTHER_ID, ATTACHMENT_ID],
            blockId: '12',
            ticketExpiresAt: new Date(payload.exp * 1000),
        });
    });

    it('활동과 재시도 여부를 첨부 확인에 넘긴다', async () => {
        usage.hasReservation.mockResolvedValue(true);
        await facade.issueTicket(1, '12', 'req-1', [ATTACHMENT_ID]);

        expect(links.prepareTicketAttachments).toHaveBeenCalledWith(
            1,
            'req-1',
            '12',
            [ATTACHMENT_ID],
            true
        );
    });

    it('첨부를 연결할 수 없으면 사용량을 기록하지 않는다', async () => {
        links.prepareTicketAttachments.mockRejectedValue(
            new BusinessException(ErrorCode.ATTACHMENT_GONE)
        );

        await expect(facade.issueTicket(1, '12', 'req-1', [ATTACHMENT_ID])).rejects.toEqual(
            new BusinessException(ErrorCode.ATTACHMENT_GONE)
        );
        expect(usage.consume).not.toHaveBeenCalled();
    });

    it('조회용 티켓은 한도를 차감하지 않고 scope=read를 담는다', async () => {
        const res = await facade.issueReadTicket(1, '12');
        const payload = jwtService.verify<Record<string, unknown>>(res.ticket);

        expect(usage.consume).not.toHaveBeenCalled();
        expect(payload).not.toHaveProperty('rid');
        expect(payload).not.toHaveProperty('aids');
        expect(payload).toMatchObject({
            sub: '1',
            sid: 'session-1',
            bid: '12',
            scope: 'read',
        });
    });
});
