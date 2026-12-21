"""프로그램 설명: 경험정리 실행기와 기본 도구 등록을 한곳에서 조립

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | 실행기 조립·기본 도구(file_lookup) 등록 공통화, Studio가 사용 [FO-248] |
| 2026.12.18 | 최진혁 | 기본 도구에 experience_lookup 등록 [FO-250] |
| 2026.12.19 | 최진혁 | 기본 도구에 conversation_lookup 등록 [FO-251] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리에 따른 import 경로 변경 [FO-252] |
| 2026.12.21 | 최진혁 | 맵 저장 연결(committer) 전달. 기본은 미연결 [FO-252] |

## 역할

Studio와 이후 HTTP 실행 연결이 같은 저장소·도구 구성으로 AgentRuntime을 만들게 한다.
새 도구는 기능 구현 후 build_tool_registry에만 추가한다.
조립만 하며 DB·외부 서버 연결이나 HTTP 실행 차단(503) 해제는 하지 않는다.
"""

import asyncpg
from langchain_core.runnables import Runnable
from langgraph.checkpoint.base import BaseCheckpointSaver

from features.experience_agent.commit import MapCommitter
from features.experience_agent.config import AgentExecutionSettings
from features.experience_agent.integrations.files.catalog import ActivityFileRepository
from features.experience_agent.integrations.map_reader import ExperienceMapRepository
from features.experience_agent.runtime import AgentRuntime
from features.experience_agent.storage import ExperienceRepository
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.conversation_lookup.tool import build_conversation_lookup
from features.experience_agent.tools.experience_lookup.tool import build_experience_lookup
from features.experience_agent.tools.file_lookup.tool import build_file_lookup


def build_tool_registry(pool: asyncpg.Pool) -> ToolRegistry:
    """실제 핸들러가 구현된 도구만 등록한다. 파일 조회는 메인 서버 resolve와 GCS를 사용한다."""
    return ToolRegistry(
        {
            "conversation_lookup": build_conversation_lookup(pool),
            "experience_lookup": build_experience_lookup(pool),
            "file_lookup": build_file_lookup(pool),
        }
    )


def build_agent_runtime(
    pool: asyncpg.Pool,
    checkpointer: BaseCheckpointSaver,
    *,
    tools: ToolRegistry | None = None,
    model: Runnable | None = None,
    settings: AgentExecutionSettings | None = None,
    committer: MapCommitter | None = None,
) -> AgentRuntime:
    """같은 DB 연결로 기록·맵 조회·활동 첨부 목록·기본 도구를 묶은 실행기를 만든다.

    committer(ExperienceMapMainClient)는 변경안 도구를 등록할 때 함께 넘긴다.
    없으면 변경안이 생겨도 맵에 저장하지 않고 commit_not_connected로 멈춘다.
    """
    return AgentRuntime(
        ExperienceRepository(pool),
        ExperienceMapRepository(pool),
        checkpointer,
        tools=tools if tools is not None else build_tool_registry(pool),
        model=model,
        settings=settings,
        file_catalog=ActivityFileRepository(pool),
        committer=committer,
    )
