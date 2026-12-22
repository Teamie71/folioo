"""프로그램 설명: 경험정리 실행기와 기본 도구 등록을 한곳에서 조립

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | 실행기 조립·기본 도구(file_lookup) 등록 공통화, Studio가 사용 [FO-248] |
| 2026.12.18 | 최진혁 | 기본 도구에 experience_lookup 등록 [FO-250] |
| 2026.12.19 | 최진혁 | 기본 도구에 conversation_lookup 등록 [FO-251] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리에 따른 import 경로 변경 [FO-252] |
| 2026.12.21 | 최진혁 | 맵 저장 연결(committer) 전달. 기본은 미연결 [FO-252] |
| 2026.12.21 | 최진혁 | 기본 도구에 experience_organize 등록(파일 이웃 원문 이어 읽기 포함) [FO-252] |
| 2026.12.21 | 최진혁 | experience_organize에 파일 전체 원문 불러오기 연결 [FO-252] |
| 2026.12.21 | 최진혁 | 선택 제출 뒤 원문 묶음용 파일 이웃 쪽 읽기를 실행기에 연결 [FO-252] |
| 2026.12.22 | 최진혁 | 블록 편집·저장 이력 조회를 기본 도구에 연결 [FO-254] |

## 역할

Studio와 이후 HTTP 실행 연결이 같은 저장소·도구 구성으로 AgentRuntime을 만들게 한다.
새 도구는 기능 구현 후 build_tool_registry에만 추가한다.
조립만 하며 DB·외부 서버 연결이나 HTTP 실행 차단(503) 해제는 하지 않는다.
"""

import asyncpg
from langchain_core.runnables import Runnable
from langgraph.checkpoint.base import BaseCheckpointSaver

from features.experience_agent.agent.commit import MapCommitter
from features.experience_agent.agent.runtime import AgentRuntime
from features.experience_agent.config import AgentExecutionSettings
from features.experience_agent.integrations.files.attachments import AttachmentResolveClient
from features.experience_agent.integrations.files.catalog import ActivityFileRepository
from features.experience_agent.integrations.files.download import AttachmentDownloader
from features.experience_agent.integrations.files.flow import FileExtractionFlow
from features.experience_agent.integrations.files.reader import FileReader
from features.experience_agent.integrations.map.map_reader import ExperienceMapRepository
from features.experience_agent.storage import ExperienceRepository
from features.experience_agent.storage.file_extraction import FileExtractionRepository
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.block_edit.handler import build_block_edit
from features.experience_agent.tools.conversation_lookup.tool import build_conversation_lookup
from features.experience_agent.tools.experience_lookup.tool import build_experience_lookup
from features.experience_agent.tools.experience_organize.handler import build_experience_organize
from features.experience_agent.tools.experience_organize.sources.file_context import (
    SelectedFileContextFetcher,
)
from features.experience_agent.tools.experience_organize.sources.file_sources import WholeFileLoader
from features.experience_agent.tools.file_lookup.tool import build_file_lookup
from features.experience_agent.tools.map_change_lookup.handler import build_map_change_lookup


def _file_readers(pool: asyncpg.Pool) -> tuple[SelectedFileContextFetcher, WholeFileLoader]:
    """선택 경험의 앞뒤 쪽 이어 읽기와 파일 전체 불러오기. 파일 조회와 같은 추출 저장소를 쓴다."""
    resolver = AttachmentResolveClient()
    catalog = ActivityFileRepository(pool)
    repository = FileExtractionRepository(pool)
    flow = FileExtractionFlow(
        catalog=catalog,
        repository=repository,
        resolver=resolver,
        downloader=AttachmentDownloader(resolver),
    )
    reader = FileReader(flow=flow, repository=repository)
    return (
        SelectedFileContextFetcher(catalog=catalog, reader=reader),
        WholeFileLoader(catalog=catalog, reader=reader),
    )


def build_tool_registry(pool: asyncpg.Pool) -> ToolRegistry:
    """실제 핸들러가 구현된 도구만 등록한다. 파일 조회는 메인 서버 resolve와 GCS를 사용한다."""
    expander, files = _file_readers(pool)
    return ToolRegistry(
        {
            "conversation_lookup": build_conversation_lookup(pool),
            "experience_lookup": build_experience_lookup(pool),
            "experience_organize": build_experience_organize(pool, expander=expander, files=files),
            "file_lookup": build_file_lookup(pool),
            "block_edit": build_block_edit(ExperienceMapRepository(pool)),
            "map_change_lookup": build_map_change_lookup(pool),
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
        # 선택 제출 뒤 경험별 원문 묶음을 만들 때 파일 이웃 쪽을 읽는다.
        expander=_file_readers(pool)[0],
    )
