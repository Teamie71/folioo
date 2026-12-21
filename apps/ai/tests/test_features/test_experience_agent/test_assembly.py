"""프로그램 설명: 실행기 조립과 기본 도구 등록 검증

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | 기본 도구(file_lookup) 등록·같은 DB 연결 사용·도구 주입 검증 [FO-248] |
| 2026.12.18 | 최진혁 | 기본 도구 experience_lookup 등록·같은 DB 연결 검증 [FO-250] |
| 2026.12.19 | 최진혁 | 기본 도구 conversation_lookup 등록·같은 DB 연결 검증 [FO-251] |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리에 따른 import 경로 변경 [FO-252] |
| 2026.12.21 | 최진혁 | 기본 도구에 experience_organize 추가 [FO-252] |
"""

from langgraph.checkpoint.memory import InMemorySaver

from features.experience_agent.assembly import build_agent_runtime, build_tool_registry
from features.experience_agent.tools import ToolRegistry
from features.experience_agent.tools.conversation_lookup.tool import ConversationLookupTool
from features.experience_agent.tools.experience_lookup.tool import ExperienceLookupTool
from features.experience_agent.tools.file_lookup.tool import FileLookupTool


class _Pool:
    """조립 단계에서는 DB에 연결하지 않으므로 연결 대역만 넘긴다."""


def test_default_tools_register_only_implemented_tools():
    registry = build_tool_registry(_Pool())

    names = (
        "experience_lookup",
        "conversation_lookup",
        "file_lookup",
        "experience_organize",
        "block_edit",
        "map_change_lookup",
    )
    assert registry.enabled_names == names
    assert [s["function"]["name"] for s in registry.sdk_schemas()] == list(names)


def test_runtime_uses_one_pool_and_default_tools():
    pool = _Pool()
    runtime = build_agent_runtime(pool, InMemorySaver())

    assert runtime.tools.enabled_names == (
        "experience_lookup",
        "conversation_lookup",
        "file_lookup",
        "experience_organize",
        "block_edit",
        "map_change_lookup",
    )
    assert isinstance(runtime.tools._handlers["file_lookup"], FileLookupTool)
    assert isinstance(runtime.tools._handlers["experience_lookup"], ExperienceLookupTool)
    assert runtime.tools._handlers["experience_lookup"]._repository._pool is pool
    assert isinstance(runtime.tools._handlers["conversation_lookup"], ConversationLookupTool)
    assert runtime.tools._handlers["conversation_lookup"]._repository._pool is pool
    # 활동 첨부 목록과 맵 조회가 같은 DB 연결을 쓴다.
    assert runtime._file_catalog._pool is pool
    assert runtime.map_reader._pool is pool


def test_injected_tools_replace_defaults():
    runtime = build_agent_runtime(_Pool(), InMemorySaver(), tools=ToolRegistry())

    assert runtime.tools.enabled_names == ()
