import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CommitItemAction, CommitItemReqDTO } from './experience-map-commit.dto';

describe('CommitItemReqDTO explicit_request', () => {
    const errorsOf = async (explicitRequest: unknown) => {
        const item = plainToInstance(CommitItemReqDTO, {
            item_id: 'it_1',
            action: CommitItemAction.MOVE,
            target_id: '30',
            parent_id: '20',
            explicit_request: explicitRequest,
        });
        const errors = await validate(item);
        return errors.filter((error) => error.property === 'explicit_request');
    };

    it('단일 객체는 통과한다', async () => {
        expect(await errorsOf({ message_id: '5', quote: '옮겨줘' })).toHaveLength(0);
    });

    it('생략하면 검사하지 않는다', async () => {
        expect(await errorsOf(undefined)).toHaveLength(0);
    });

    it.each([[[]], [[{ message_id: '5', quote: '옮겨줘' }]]])(
        '배열은 근거로 받지 않는다: %j',
        async (explicitRequest) => {
            expect(await errorsOf(explicitRequest)).not.toHaveLength(0);
        }
    );
});
