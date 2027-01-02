"""프로그램 설명: 말뜻을 판단하는 LLM의 테스트 대역

작성자: 최진혁
최초 작성일: 2026.12.22
"""

from features.experience_agent.tools.intent import (
    AnswerVerdict,
    RequestedEdit,
    RequestReading,
)


class FakeIntent:
    """정해 둔 판단만 돌려주고 받은 입력을 남긴다. fails면 판단에 실패한다."""

    def __init__(
        self,
        *edits: dict,
        fails: bool = False,
        needs_map_check: bool | None = None,
        needs_organize: bool = False,
    ):
        self.edits, self.fails, self.needs_map_check = edits, fails, needs_map_check
        self.needs_organize = needs_organize
        self.payloads: list[dict] = []

    async def read_request(self, payload):
        self.payloads.append(payload)
        if self.fails:
            return None
        return RequestReading(
            final_request="", edits=[RequestedEdit.model_validate(edit) for edit in self.edits]
        )

    async def judge_answer(self, payload):
        self.payloads.append(payload)
        if self.needs_map_check is None:
            return None
        return AnswerVerdict(
            reason="", needs_map_check=self.needs_map_check, needs_organize=self.needs_organize
        )


def asked(kind: str, *ids: str, form: str = "command", pointing: str = "named", **rest) -> dict:
    """사용자의 말을 읽은 결과 하나."""
    return {"form": form, "kind": kind, "pointing": pointing, "ids": list(ids), **rest}
