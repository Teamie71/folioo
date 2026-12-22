"""프로그램 설명: Studio와 공통 Runtime의 실제 대화·활동·checkpoint 연결 검증

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.17

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 일회용 DB에서 최근 1턴·저장·소속·재전송·실행 관측·중단 정리·개발자 태그·입력 사용자/활동 선택 검증·실행권 만료·실패 저장 중 취소 및 ID 정규화 검증 [FO-247] |
"""

import asyncio
import json
import os
from contextlib import asynccontextmanager
from pathlib import Path
from uuid import NAMESPACE_URL, uuid4, uuid5

import asyncpg
import pytest
import pytest_asyncio
from langchain_core.callbacks import AsyncCallbackHandler
from langchain_core.messages import AIMessage, HumanMessage
from langgraph.checkpoint.memory import InMemorySaver
from pydantic import ValidationError

from features.experience_agent.agent.graph import build_agent_graph
from features.experience_agent.agent.runtime import AgentRuntime
from features.experience_agent.errors import SessionNotFoundError
from features.experience_agent.integrations.map.map_reader import ExperienceMapRepository
from features.experience_agent.storage import ExperienceRepository
from features.experience_agent.studio import (
    StudioInput,
    StudioRuntime,
    StudioSettings,
    build_studio_graph,
    open_studio_runtime,
)
from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import ScriptedModel


@pytest_asyncio.fixture
async def studio_factory(clean_db, user_id, open_saver):
    schema = "studio_map_" + uuid4().hex
    await clean_db.execute(f'CREATE SCHEMA "{schema}"')
    pool = await asyncpg.create_pool(
        os.environ["EXPMAP_TEST_DATABASE_URL"],
        min_size=1,
        max_size=3,
        server_settings={"search_path": f"{schema},public"},
    )
    try:
        await pool.execute("""
            CREATE TABLE experience_map(user_id bigint PRIMARY KEY,map_version bigint);
            CREATE TABLE block_kind(kind text PRIMARY KEY,placeholder text,is_text_editable boolean,is_deletable boolean);
            CREATE TABLE block(id bigint PRIMARY KEY,user_id bigint,parent_id bigint,level int,kind text,position int,content text,placeholder text);
            CREATE TABLE experience_meta(block_id bigint PRIMARY KEY,block_kind text,activity_version bigint);
            INSERT INTO block_kind VALUES('EXPERIENCE',NULL,true,false);
        """)
        await pool.execute("INSERT INTO experience_map VALUES($1,42)", int(user_id))
        await pool.execute(
            "INSERT INTO block VALUES(200,$1,1,2,'EXPERIENCE',0,'실제 인턴 활동',NULL)",
            int(user_id),
        )
        await pool.execute("INSERT INTO experience_meta VALUES(200,'EXPERIENCE',7)")
        repository = ExperienceRepository(pool)
        async with open_saver() as (_, saver):

            def create(model, *, activity_id="200", developer="tester", default_user=True):
                @asynccontextmanager
                async def provider():
                    yield StudioRuntime(
                        AgentRuntime(repository, ExperienceMapRepository(pool), saver, model=model),
                        user_id if default_user else None,
                        activity_id,
                    )

                return build_studio_graph(runtime_provider=provider, developer=developer)

            yield create, repository, pool
    finally:
        await pool.close()
        await clean_db.execute(f'DROP SCHEMA "{schema}" CASCADE')


def config(key=None):
    return {"configurable": {"langgraph_request_id": str(key or uuid4())}}


def test_studio_schema_has_message_and_optional_scope():
    settings = json.loads((Path(__file__).resolve().parents[3] / "langgraph.json").read_text())
    assert settings["graphs"] == {"experience_agent": "./features/experience_agent/studio.py:graph"}
    graph = build_studio_graph()
    schema = graph.get_input_jsonschema()
    assert set(schema["properties"]) == {"user_message", "user_id", "activity_id"}
    assert schema["required"] == ["user_message"]
    assert graph.checkpointer is None
    assert "agent_runtime" in graph.get_graph().draw_mermaid()


@pytest.mark.parametrize(
    "values",
    [
        {"user_message": " "},
        {"user_message": "안녕", "user_id": "０"},
        {"user_message": "안녕", "user_id": "0"},
        {"user_message": "안녕", "activity_id": "-3"},
        {"user_message": "안녕", "activity_id": "１２"},
        {"user_message": "안녕", "activity_id": True},
        {"user_message": "안녕", "activity_name": "가짜 활동"},
    ],
)
def test_studio_rejects_empty_input_bad_ids_and_unknown_fields(values):
    with pytest.raises(ValidationError):
        StudioInput(**values)


def test_studio_input_accepts_numeric_or_blank_ids():
    value = StudioInput(user_message="안녕", user_id=98, activity_id=" 3069 ")
    assert (value.user_id, value.activity_id) == ("98", "3069")
    blank = StudioInput(user_message="안녕", user_id="", activity_id=None)
    assert (blank.user_id, blank.activity_id) == (None, None)


@pytest.mark.asyncio
async def test_settings_require_explicit_scope_without_service_db_fallback(monkeypatch):
    for name in (
        "STUDIO_DATABASE_URL",
        "STUDIO_CHECKPOINT_DATABASE_URL",
        "STUDIO_USER_ID",
        "STUDIO_ACTIVITY_ID",
    ):
        monkeypatch.delenv(name, raising=False)
    with pytest.raises(ValueError, match="Studio 설정이 비어"):
        async with open_studio_runtime():
            pytest.fail("서비스 DB로 fallback하면 안 됩니다.")
    for name, value in {
        "STUDIO_DATABASE_URL": "postgresql://dev-db",
        "STUDIO_CHECKPOINT_DATABASE_URL": "postgresql://checkpoint",
        "STUDIO_USER_ID": "123",
        "STUDIO_ACTIVITY_ID": "200",
    }.items():
        monkeypatch.setenv(name, value)
    assert StudioSettings.from_env().user_id == "123"
    # 사용자·활동은 화면에서 넣을 수 있으므로 서버 설정에서는 선택이다.
    monkeypatch.delenv("STUDIO_USER_ID")
    monkeypatch.delenv("STUDIO_ACTIVITY_ID")
    assert StudioSettings.from_env().activity_id is None
    monkeypatch.setenv("STUDIO_USER_ID", "123")
    monkeypatch.delenv("STUDIO_DATABASE_URL")
    with pytest.raises(ValueError, match=r"비어 있습니다: STUDIO_DATABASE_URL\. ") as missing:
        StudioSettings.from_env()
    assert "STUDIO_USER_ID" not in str(missing.value)
    monkeypatch.setenv("STUDIO_DATABASE_URL", "postgresql://dev-db")
    monkeypatch.setenv("STUDIO_USER_ID", "１２３")
    with pytest.raises(ValueError, match="십진"):
        StudioSettings.from_env()


@pytest.mark.asyncio
async def test_recent_one_turn_actual_activity_and_same_row_update(studio_factory, user_id):
    create, repository, pool = studio_factory
    model = ScriptedModel(
        [
            AIMessage(content="첫 답변"),
            AIMessage(content="두 번째 답변"),
            AIMessage(content="세 번째 답변"),
        ]
    )
    graph = create(model)
    # 표시용 thread가 바뀌어도 같은 활동의 DB 세션에서 직전 한 턴만 읽는다.
    first = await graph.ainvoke({"user_message": "첫 요청"}, config())
    second = await graph.ainvoke({"user_message": "두 번째 요청"}, config())
    third = await create(model).ainvoke({"user_message": "세 번째 요청"}, config())
    assert first["status"] == "completed" and first["phase"] == "finished"
    assert first["activity"]["name"] == "실제 인턴 활동"
    assert first["activity"]["activity_version"] == 7 and first["activity"]["map_version"] == 42
    assert first["session_id"] == second["session_id"] == third["session_id"]
    assert first["request_id"] != second["request_id"]
    human_messages = [m.content for m in model.calls[2] if isinstance(m, HumanMessage)]
    assert "두 번째 요청" in str(human_messages) and "세 번째 요청" in str(human_messages)
    assert "첫 요청" not in str(human_messages)
    assert "두 번째 답변" in str([m.content for m in model.calls[2] if isinstance(m, AIMessage)])
    assert "첫 답변" not in str(model.calls[2])
    assert len(third["context_messages"]) == len(model.calls[2])
    for result in (first, second, third):
        message = await repository.messages.get_message(
            user_id, result["session_id"], result["request_id"]
        )
        assert message.status == "completed" and message.ai_responses == result["final_responses"]
        request = await repository.requests.get_request(user_id, result["request_id"])
        assert request.base_activity_version == 7 and request.base_map_version == 42
    assert (
        await pool.fetchval(
            "SELECT count(*) FROM ai_experience_message WHERE user_id=$1", int(user_id)
        )
        == 3
    )
    assert "owner_token" not in json.dumps(third)
    assert third["executed_nodes"] == ["reserve_model", "agent", "finalize"]


@pytest.mark.asyncio
async def test_same_server_request_replays_without_llm_or_duplicate_row(studio_factory):
    create, _, pool = studio_factory
    model = ScriptedModel([AIMessage(content="완료")])
    graph = create(model)
    cfg = config()
    result = await graph.ainvoke({"user_message": "안녕"}, cfg)
    replay = await graph.ainvoke({"user_message": "안녕"}, cfg)
    assert replay["status"] == "replay" and replay["final_responses"] == ["완료"]
    assert result["request_id"] == replay["request_id"] and len(model.calls) == 1
    assert replay["context_messages"] == [] and replay["executed_nodes"] == []


@pytest.mark.asyncio
async def test_invalid_activity_does_not_create_session_or_call_model(studio_factory, user_id):
    create, _, pool = studio_factory
    model = ScriptedModel([])
    with pytest.raises(SessionNotFoundError):
        await create(model, activity_id="999").ainvoke({"user_message": "안녕"}, config())
    assert not model.calls
    assert (
        await pool.fetchval(
            "SELECT count(*) FROM ai_experience_session WHERE user_id=$1", int(user_id)
        )
        == 0
    )


@pytest.mark.asyncio
async def test_nested_studio_checkpoint_and_custom_node_events(studio_factory):
    create, _, _ = studio_factory
    model = ScriptedModel([AIMessage(content="완료"), AIMessage(content="다음 완료")])
    graph = create(model)
    graph.checkpointer = InMemorySaver()
    cfg = config()
    cfg["configurable"]["thread_id"] = str(uuid4())
    events = [
        event async for event in graph.astream({"user_message": "확인"}, cfg, stream_mode="custom")
    ]
    assert [event["node"] for event in events] == ["reserve_model", "agent", "finalize"]
    cfg2 = {"configurable": {**cfg["configurable"], "langgraph_request_id": str(uuid4())}}
    result = await graph.ainvoke({"user_message": "다음"}, cfg2)
    assert result["status"] == "completed" and result["final_responses"] == ["다음 완료"]
    assert result["model_calls"] == 1


@pytest.mark.asyncio
async def test_unavailable_tool_uses_runtime_error_path(studio_factory):
    create, _, _ = studio_factory
    model = ScriptedModel(
        [
            AIMessage(
                content="",
                tool_calls=[{"name": "file_lookup", "args": {"action": "search"}, "id": "call_1"}],
            ),
            AIMessage(content="파일 도구는 아직 미연결입니다."),
        ]
    )
    result = await create(model).ainvoke({"user_message": "파일 찾아줘"}, config())
    assert result["status"] == "completed" and result["tool_calls"] == 1
    assert "tool_unavailable" in str(result["tool_messages"])


@pytest.mark.asyncio
async def test_cancelled_run_is_closed_so_next_request_runs(studio_factory, user_id):
    """Studio 취소·재시작으로 멈춘 요청이 running으로 남아 다음 요청을 막지 않는다."""
    create, repository, _ = studio_factory
    started = asyncio.Event()

    async def hang():
        started.set()
        await asyncio.Event().wait()

    model = ScriptedModel([hang, AIMessage(content="다음 답변")])
    graph = create(model)
    cancelled_cfg = config()
    task = asyncio.create_task(graph.ainvoke({"user_message": "멈출 요청"}, cancelled_cfg))
    await asyncio.wait_for(started.wait(), timeout=5)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task

    session = await repository.sessions.get_or_create_session(user_id, "200")
    server_id = cancelled_cfg["configurable"]["langgraph_request_id"]
    request_id = str(uuid5(NAMESPACE_URL, f"folioo-studio:{server_id}"))
    request = await repository.requests.get_request(user_id, request_id)
    assert request.status == "failed" and request.owner_token is None
    message = await repository.messages.get_message(user_id, session.session_id, request_id)
    assert message.status == "failed" and message.user_message == "멈출 요청"

    result = await graph.ainvoke({"user_message": "다음 요청"}, config())
    assert result["status"] == "completed" and result["final_responses"] == ["다음 답변"]


@pytest.mark.asyncio
async def test_cancelled_duplicate_does_not_close_active_owner(
    studio_factory, user_id, monkeypatch
):
    """동일 요청 재전송이 확보 도중 취소돼도 원래 실행권을 실패 처리하지 않는다."""
    create, repository, _ = studio_factory
    model_started, finish_model = asyncio.Event(), asyncio.Event()
    duplicate_started, finish_duplicate = asyncio.Event(), asyncio.Event()
    original_begin = repository.turns.begin_turn
    calls = 0

    async def respond():
        model_started.set()
        await finish_model.wait()
        return AIMessage(content="원래 요청 완료")

    async def controlled_begin(turn):
        nonlocal calls
        calls += 1
        if calls == 2:
            duplicate_started.set()
            await finish_duplicate.wait()
        return await original_begin(turn)

    monkeypatch.setattr(repository.turns, "begin_turn", controlled_begin)
    graph, cfg = create(ScriptedModel([respond])), config()
    first = asyncio.create_task(graph.ainvoke({"user_message": "같은 요청"}, cfg))
    duplicate = None
    try:
        await asyncio.wait_for(model_started.wait(), timeout=5)
        duplicate = asyncio.create_task(graph.ainvoke({"user_message": "같은 요청"}, cfg))
        await asyncio.wait_for(duplicate_started.wait(), timeout=5)
        duplicate.cancel()
        finish_duplicate.set()
        with pytest.raises(asyncio.CancelledError):
            await asyncio.wait_for(duplicate, timeout=5)
        request_id = str(
            uuid5(NAMESPACE_URL, f"folioo-studio:{cfg['configurable']['langgraph_request_id']}")
        )
        request = await repository.requests.get_request(user_id, request_id)
        assert request.status == "running" and request.owner_token is not None
        finish_model.set()
        result = await asyncio.wait_for(first, timeout=5)
        assert result["status"] == "completed"
        assert result["final_responses"] == ["원래 요청 완료"]
    finally:
        finish_model.set()
        finish_duplicate.set()
        for task in (first, duplicate):
            if task is not None and not task.done():
                task.cancel()
                await asyncio.gather(task, return_exceptions=True)


@pytest.mark.asyncio
async def test_cancel_during_claim_cleans_only_claimed_request(
    studio_factory, user_id, monkeypatch
):
    """요청 확보 트랜잭션이 끝나기 전 취소해도 확보 결과를 확인한 뒤 정리한다."""
    create, repository, _ = studio_factory
    committed, return_claim = asyncio.Event(), asyncio.Event()
    original_begin = repository.turns.begin_turn

    async def delayed_begin(turn):
        result = await original_begin(turn)
        committed.set()
        await return_claim.wait()
        return result

    monkeypatch.setattr(repository.turns, "begin_turn", delayed_begin)
    cfg = config()
    task = asyncio.create_task(create(ScriptedModel([])).ainvoke({"user_message": "취소"}, cfg))
    try:
        await asyncio.wait_for(committed.wait(), timeout=5)
        task.cancel()
        await asyncio.sleep(0)
        task.cancel()  # 정리 중 중복 취소도 확보 트랜잭션을 취소하지 않는다.
        return_claim.set()
        with pytest.raises(asyncio.CancelledError):
            await asyncio.wait_for(task, timeout=5)
        request_id = str(
            uuid5(NAMESPACE_URL, f"folioo-studio:{cfg['configurable']['langgraph_request_id']}")
        )
        request = await repository.requests.get_request(user_id, request_id)
        assert request.status == "failed" and request.owner_token is None
    finally:
        return_claim.set()
        if not task.done():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)


@pytest.mark.asyncio
async def test_missing_server_request_id_is_rejected_before_db(studio_factory, user_id):
    """실행 식별값이 없으면 무작위 요청으로 바꾸지 않고 세션을 만들기 전에 거절한다."""
    create, _, pool = studio_factory
    model = ScriptedModel([])
    with pytest.raises(ValueError, match="langgraph_request_id"):
        await create(model).ainvoke({"user_message": "안녕"}, {"configurable": {}})
    assert not model.calls
    assert (
        await pool.fetchval(
            "SELECT count(*) FROM ai_experience_session WHERE user_id=$1", int(user_id)
        )
        == 0
    )


def test_agent_graph_requires_checkpointer():
    """상위 그래프의 임시 저장소를 물려받지 않도록 checkpoint 저장소를 필수로 받는다."""
    with pytest.raises(ValueError, match="checkpoint"):
        build_agent_graph(None)


@pytest.mark.asyncio
@pytest.mark.parametrize("developer", ["", "  ", "Jinhyeok", "1st-dev", "jin hyeok", "a" * 41])
async def test_missing_or_invalid_developer_is_rejected_before_db(
    studio_factory, user_id, developer
):
    """누가 실행했는지 구분할 수 없으면 LangSmith에 섞이지 않도록 실행 전에 거절한다."""
    create, _, pool = studio_factory
    model = ScriptedModel([])
    with pytest.raises(ValueError, match="STUDIO_DEVELOPER"):
        await create(model, developer=developer).ainvoke({"user_message": "안녕"}, config())
    assert not model.calls
    assert (
        await pool.fetchval(
            "SELECT count(*) FROM ai_experience_session WHERE user_id=$1", int(user_id)
        )
        == 0
    )


class _RunCapture(AsyncCallbackHandler):
    def __init__(self):
        self.runs = {}

    async def on_chain_start(self, serialized, inputs, *, run_id, tags=None, metadata=None, **kw):
        self.runs.setdefault(kw.get("name"), (tags or [], metadata or {}))


@pytest.mark.asyncio
async def test_developer_tag_reaches_outer_and_inner_runs(studio_factory):
    """팀 공용 folioo-dev에서 개발자별로 거를 수 있게 바깥·내부 실행 모두에 이름표를 붙인다."""
    create, _, _ = studio_factory
    graph = create(ScriptedModel([AIMessage(content="완료")]), developer="jin-01")
    capture = _RunCapture()
    cfg = config()
    cfg["callbacks"] = [capture]
    result = await graph.ainvoke({"user_message": "확인"}, cfg)

    assert result["status"] == "completed"
    for name in ("agent_runtime", "agent"):
        tags, metadata = capture.runs[name]
        assert "developer:jin-01" in tags and "local-test" in tags
        assert metadata["developer"] == "jin-01"


def test_developer_is_read_from_env(monkeypatch):
    monkeypatch.setenv("STUDIO_DEVELOPER", "jinhyeok")
    assert "developer:jinhyeok" in build_studio_graph().config["tags"]
    monkeypatch.delenv("STUDIO_DEVELOPER")
    assert build_studio_graph().config["tags"] == ["local-test"]


@pytest.mark.asyncio
async def test_input_scope_overrides_server_defaults(studio_factory, user_id):
    """화면에서 넣은 사용자·활동이 서버 기본값보다 우선하며 결과·추적에 남는다."""
    create, repository, _ = studio_factory
    graph = create(ScriptedModel([AIMessage(content="완료")]), activity_id=None, default_user=False)
    capture = _RunCapture()
    cfg = config()
    cfg["callbacks"] = [capture]
    result = await graph.ainvoke(
        {"user_message": "확인", "user_id": int(user_id), "activity_id": "200"}, cfg
    )

    assert result["status"] == "completed"
    assert (result["user_id"], result["activity_id"]) == (user_id, "200")
    assert result["activity"]["name"] == "실제 인턴 활동"
    message = await repository.messages.get_message(
        user_id, result["session_id"], result["request_id"]
    )
    assert message.status == "completed"
    _, metadata = capture.runs["agent"]
    assert metadata["studio_user_id"] == user_id and metadata["studio_activity_id"] == "200"


@pytest.mark.asyncio
async def test_activity_of_another_user_is_rejected_before_session(studio_factory, user_id):
    """번호를 잘못 넣어 다른 사용자의 활동과 짝지으면 대화를 만들지 않는다."""
    create, _, pool = studio_factory
    other = str(int(user_id) + 1)
    await pool.execute(
        "INSERT INTO block VALUES(201,$1,1,2,'EXPERIENCE',0,'남의 활동',NULL)", int(other)
    )
    await pool.execute("INSERT INTO experience_meta VALUES(201,'EXPERIENCE',1)")
    model = ScriptedModel([])
    graph = create(model)
    for scope in ({"activity_id": "201"}, {"user_id": other}):
        with pytest.raises(SessionNotFoundError):
            await graph.ainvoke({"user_message": "안녕", **scope}, config())
    assert not model.calls
    assert (
        await pool.fetchval(
            "SELECT count(*) FROM ai_experience_session WHERE user_id = ANY($1::bigint[])",
            [int(user_id), int(other)],
        )
        == 0
    )


@pytest.mark.asyncio
async def test_missing_scope_everywhere_is_rejected_before_session(studio_factory, user_id):
    create, _, pool = studio_factory
    model = ScriptedModel([])
    graph = create(model, activity_id=None, default_user=False)
    with pytest.raises(ValueError, match="user_id·activity_id"):
        await graph.ainvoke({"user_message": "안녕", "activity_id": "200"}, config())
    assert not model.calls
    assert (
        await pool.fetchval(
            "SELECT count(*) FROM ai_experience_session WHERE user_id=$1", int(user_id)
        )
        == 0
    )


@pytest.mark.asyncio
@pytest.mark.parametrize("replace_owner", [False, True])
async def test_cancel_after_expired_lease_only_cleans_original_owner(
    studio_factory, user_id, replace_owner
):
    """만료된 취소는 같은 토큰만 정리하고 교체된 실행권은 보호한다."""
    create, repository, pool = studio_factory
    started = asyncio.Event()

    async def hang():
        started.set()
        await asyncio.Event().wait()

    cfg = config()
    task = asyncio.create_task(create(ScriptedModel([hang])).ainvoke({"user_message": "취소"}, cfg))
    try:
        await asyncio.wait_for(started.wait(), 5)
        request_id = uuid5(
            NAMESPACE_URL, f"folioo-studio:{cfg['configurable']['langgraph_request_id']}"
        )
        new_owner = uuid4()
        await pool.execute(
            "UPDATE ai_experience_request SET lease_expires_at=clock_timestamp()-interval '1 second', "
            "owner_token=CASE WHEN $3 THEN $4 ELSE owner_token END WHERE user_id=$1 AND request_id=$2",
            int(user_id),
            request_id,
            replace_owner,
            new_owner,
        )
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await asyncio.wait_for(task, 5)
        row = await repository.requests.get_request(user_id, str(request_id))
        if replace_owner:
            assert row.status == "running" and row.owner_token == str(new_owner)
        else:
            assert row.status == "failed" and row.owner_token is None
    finally:
        if not task.done():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)


@pytest.mark.asyncio
async def test_cancel_during_failure_persistence_cleans_claim(studio_factory, user_id, monkeypatch):
    """실패 저장을 기다리는 중 취소해도 확보한 요청을 정리한다."""
    create, repository, _ = studio_factory
    saving = asyncio.Event()
    original = repository.turns.fail_turn

    async def slow_failure(*args, **kwargs):
        saving.set()
        await asyncio.Event().wait()
        return await original(*args, **kwargs)

    monkeypatch.setattr(repository.turns, "fail_turn", slow_failure)
    cfg = config()
    task = asyncio.create_task(
        create(ScriptedModel([RuntimeError("모델 오류")])).ainvoke(
            {"user_message": "실패할 요청"}, cfg
        )
    )
    try:
        await asyncio.wait_for(saving.wait(), 5)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await asyncio.wait_for(task, 5)
        request_id = uuid5(
            NAMESPACE_URL, f"folioo-studio:{cfg['configurable']['langgraph_request_id']}"
        )
        row = await repository.requests.get_request(user_id, str(request_id))
        assert row.status == "failed" and row.error["code"] == "cancelled"
    finally:
        if not task.done():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)


@pytest.mark.asyncio
async def test_studio_normalizes_ids_before_session_write(studio_factory, user_id):
    """앞에 0이 있는 사용자·활동 ID를 같은 십진 ID로 처리한다."""
    create, repository, _ = studio_factory
    result = await create(ScriptedModel([AIMessage(content="완료")]), default_user=False).ainvoke(
        {"user_message": "테스트", "user_id": "000" + user_id, "activity_id": "000200"}, config()
    )
    assert result["status"] == "completed"
    assert result["user_id"] == user_id and result["activity_id"] == "200"
    assert await repository.sessions.get_session(user_id, result["session_id"])
