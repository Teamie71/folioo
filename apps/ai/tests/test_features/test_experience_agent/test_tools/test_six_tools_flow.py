"""프로그램 설명: 여섯 기본 도구와 공통 저장을 한 요청에서 검증

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.22

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.22 | 최진혁 | 말뜻 판단 대역 연결 [FO-256] |
"""

import json
import os
from collections.abc import AsyncIterator
from uuid import NAMESPACE_URL, uuid4, uuid5

import asyncpg
import httpx
import pytest
import pytest_asyncio
from fastapi import FastAPI
from langchain_core.messages import AIMessage

import features.experience_agent.assembly as assembly
import features.experience_agent.tools.experience_organize.handler as organize_module
from app.api.v1.experience_map import router
from app.middleware.experience_map_ticket import ExperienceMapTicketMiddleware
from features.experience_agent.api import service as service_module
from features.experience_agent.api.events import step_event
from features.experience_agent.api.service import ExperienceMapService
from features.experience_agent.integrations.backend import ExperienceMapMainClient
from features.experience_agent.tools.experience_organize.handler import build_experience_organize
from tests.test_features.test_experience_agent.fake_intent import FakeIntent, asked
from tests.test_features.test_experience_agent.test_agent.test_agent_runtime import (
    ScriptedModel,
    new_turn,
)
from tests.test_features.test_experience_agent.test_api.test_http_streams import (
    SECRET,
    chat,
    parse,
    ticket,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_experience_organize_entry import (
    Candidates,
)
from tests.test_features.test_experience_agent.test_tools.test_experience_organize.test_planning.test_experience_planner import (
    FakeCatalog,
    FakeModel,
)


@pytest.fixture(autouse=True)
def intent(monkeypatch):
    """저장 흐름만 보도록 말뜻 판단은 사용자가 시킨 편집으로 읽었다고 둔다."""
    fake = FakeIntent(
        asked("delete", "400"),
        asked("move", "400", destination_ids=["300"]),
        asked("create_category", new_name="협업 경험"),
        asked("rename_activity", new_name="결제 개선"),
        needs_map_check=False,
    )
    monkeypatch.setattr(assembly, "_intent_model", lambda settings: fake)
    return fake


@pytest.mark.parametrize("name", ["block_edit", "map_change_lookup"])
def test_new_tool_progress_is_valid_sse_event(name):
    assert step_event(name, "running").phrase
    assert step_event(name, "completed").phrase is None


@pytest_asyncio.fixture
async def integration_pool(clean_db, user_id) -> AsyncIterator[asyncpg.Pool]:
    schema = "fo254_tools_" + uuid4().hex
    await clean_db.execute(f'CREATE SCHEMA "{schema}"')
    pool = await asyncpg.create_pool(
        os.environ["EXPMAP_TEST_DATABASE_URL"],
        min_size=1,
        max_size=4,
        server_settings={"search_path": f"{schema},public"},
    )
    try:
        await pool.execute("""
            CREATE TABLE experience_map(user_id bigint PRIMARY KEY,map_version bigint);
            CREATE TABLE block_kind(kind text PRIMARY KEY,is_text_editable boolean,is_deletable boolean,placeholder text);
            CREATE TABLE block(id bigint PRIMARY KEY,user_id bigint,parent_id bigint,level int,
                               kind text,position int,content text,placeholder text);
            CREATE TABLE experience_meta(block_id bigint PRIMARY KEY,block_kind text,activity_version bigint);
            CREATE TABLE attachment(id uuid,user_id bigint,filename text,content_type text,size_bytes bigint,
                                    status text,generation bigint,expires_at timestamptz);
            CREATE TABLE experience_request_attachment(user_id bigint,request_id uuid,block_id bigint,
                                                       attachment_id uuid,position int,created_at timestamptz);
            CREATE TABLE ai_commit_request(user_id bigint,request_id uuid,block_id bigint,
                                           result jsonb,created_at timestamptz,PRIMARY KEY(user_id,request_id));
            INSERT INTO block_kind VALUES
                ('GROUP',true,true,NULL),('EXPERIENCE',true,true,NULL),
                ('SECTION_TASK',false,false,NULL),('SECTION_PROBLEM_SOLVING',false,false,NULL),
                ('CONTENT',true,true,NULL);
        """)
        await pool.execute("INSERT INTO experience_map VALUES($1,42)", int(user_id))
        await pool.execute(
            """INSERT INTO block VALUES
            (10,$1,NULL,1,'GROUP',0,'프로젝트',NULL),
            (200,$1,10,2,'EXPERIENCE',0,'인턴',NULL),
            (300,$1,200,3,'SECTION_TASK',0,NULL,NULL),
            (301,$1,200,3,'SECTION_PROBLEM_SOLVING',1,NULL,NULL),
            (400,$1,301,4,'CONTENT',0,'결제 오류 개선',NULL)""",
            int(user_id),
        )
        await pool.execute("INSERT INTO experience_meta VALUES(200,'EXPERIENCE',7)")
        previous_id = uuid4()
        previous = {
            "request_id": str(previous_id),
            "activity_id": "200",
            "previous_version": 41,
            "map_version": 42,
            "previous_activity_version": 6,
            "activity_version": 7,
            "applied": [
                {"item_id": "previous", "block_id": "400", "path": "인턴", "action": "add"}
            ],
        }
        await pool.execute(
            "INSERT INTO ai_commit_request VALUES($1,$2,200,$3::jsonb,now())",
            int(user_id),
            previous_id,
            json.dumps(previous),
        )
        yield pool
    finally:
        await pool.close()
        await clean_db.execute(f'DROP SCHEMA "{schema}" CASCADE')


@pytest.mark.parametrize("rejected", [False, True])
@pytest.mark.asyncio
async def test_six_registered_tools_share_one_atomic_commit(
    integration_pool,
    clean_db,
    repo,
    user_id,
    open_saver,
    seed_experience_message,
    monkeypatch,
    rejected,
):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    await seed_experience_message(
        user_id,
        str(session.session_id),
        str(uuid4()),
        user_message="전에 결제 오류를 분석했어",
        ai_responses=["확인했어요"],
    )
    text = "결제 오류 사례를 결제 오류 원인 분석으로 고쳐줘. 검수 업무를 자동화해서 하루 2시간을 줄였다."
    turn = await new_turn(repo, user_id, text)
    quote = "검수 업무를 자동화해서 하루 2시간을 줄였다."

    def assign(payload):
        experience = payload["experiences"][0]
        return {
            "status": "ok",
            "facts": [
                {
                    "fact_id": "f1",
                    "candidate_id": experience["candidate_id"],
                    "statement": "검수 업무 자동화로 하루 2시간 절감",
                    "source_refs": [experience["quotes"][0]["source_ref"]],
                }
            ],
            "unused": [
                {
                    "candidate_id": experience["candidate_id"],
                    "source_ref": item["source_ref"],
                    "reason": "관련 없는 문맥",
                }
                for item in experience["context"]
            ],
        }

    def write(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "slot_id": "TASK.BASIC.RESULT",
                    "episode": "검수",
                    "content": "검수 업무 자동화로 하루 2시간 절감",
                    "fact_ids": ["f1"],
                }
            ]
        }

    monkeypatch.setattr(organize_module, "get_template_catalog_client", lambda: FakeCatalog())
    monkeypatch.setattr(
        assembly,
        "build_experience_organize",
        lambda pool, **kwargs: build_experience_organize(
            pool, model=FakeModel(assign, write), candidate_model=Candidates(quote), **kwargs
        ),
    )
    registry = assembly.build_tool_registry(integration_pool)
    assert set(registry.enabled_names) == {
        "experience_lookup",
        "conversation_lookup",
        "file_lookup",
        "experience_organize",
        "block_edit",
        "map_change_lookup",
    }
    seen = []
    for name, handler in list(registry._handlers.items()):

        async def tracked(args, context, *, _name=name, _handler=handler):
            result = await _handler(args, context)
            seen.append(_name)
            return result

        registry._handlers[name] = tracked

    async def choose():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "map",
                    "name": "experience_lookup",
                    "args": {"action": "read_activity", "activity_id": "200"},
                },
                {
                    "id": "chat",
                    "name": "conversation_lookup",
                    "args": {"action": "search", "query": "결제"},
                },
                {"id": "files", "name": "file_lookup", "args": {"action": "search"}},
                {"id": "history", "name": "map_change_lookup", "args": {"action": "history"}},
                {
                    "id": "edit",
                    "name": "block_edit",
                    "args": {
                        "action": "update",
                        "target_id": "400",
                        "content": "결제 오류 원인 분석",
                    },
                },
                {
                    "id": "organize",
                    "name": "experience_organize",
                    "args": {
                        "instruction": "검수 경험 정리",
                        "source_refs": [f"message:{message.id}"],
                    },
                },
            ],
        )

    sent = []

    async def backend(method, path, **kwargs):
        assert method == "POST" and path.endswith("/commit")
        payload = kwargs["json"]
        sent.append(payload)
        request = httpx.Request("POST", "http://main.test" + path)
        if rejected:
            return httpx.Response(
                422,
                request=request,
                json={
                    "code": "INVALID",
                    "details": {
                        "item_id": payload["items"][0]["item_id"],
                        "code": "INVALID",
                        "reason": "거절",
                        "required_condition": "유효",
                        "recovery": "repair",
                    },
                },
            )
        stored = {
            "request_id": payload["request_id"],
            "previous_version": 42,
            "map_version": 43,
            "activity_id": "200",
            "previous_activity_version": 7,
            "activity_version": 8,
            "applied": [
                {
                    "item_id": item["item_id"],
                    "block_id": str(900 + i),
                    "path": "프로젝트 > 인턴",
                    "action": item["action"],
                }
                for i, item in enumerate(payload["items"])
            ],
        }
        await integration_pool.execute(
            "INSERT INTO ai_commit_request VALUES($1,$2,200,$3::jsonb,now())",
            int(user_id),
            turn.request_id,
            json.dumps(stored),
        )
        return httpx.Response(200, request=request, json={"isSuccess": True, "result": stored})

    committer = ExperienceMapMainClient(request=backend, catalog_client=FakeCatalog())
    model = ScriptedModel([choose, AIMessage(content="요청한 경험을 정리했어요.")])
    events = []

    async def emit(event):
        events.append(event)

    async with open_saver() as (_, saver):
        runtime = assembly.build_agent_runtime(
            integration_pool, saver, tools=registry, model=model, committer=committer
        )
        outcome = await ExperienceMapService(repo, runtime).run_chat(turn, emit)
        followup = await new_turn(repo, user_id, "방금 저장한 결과를 확인해줘")
        lookup = AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "lookup",
                    "name": "map_change_lookup",
                    "args": {"action": "read_result", "request_id": str(turn.request_id)},
                }
            ],
        )
        followup_runtime = assembly.build_agent_runtime(
            integration_pool,
            saver,
            tools=registry,
            model=ScriptedModel([lookup, AIMessage(content="저장 결과를 확인했어요.")]),
            committer=committer,
        )
        lookup_outcome = await followup_runtime.run(followup)
    assert len(sent) == 1
    assert sent[0]["activity_id"] == "200" and sent[0]["base_activity_version"] == 7
    assert [item["action"] for item in sent[0]["items"]] == ["update", "add", "add"]
    assert set(seen) == set(registry.enabled_names)
    progress = [(event.node, event.status) for event in events if event.type == "node_status"]
    assert ("block_edit", "running") in progress and ("block_edit", "completed") in progress
    assert ("map_change_lookup", "running") in progress and (
        "map_change_lookup",
        "completed",
    ) in progress
    assert ("commit", "failed" if rejected else "completed") in progress
    assert lookup_outcome.status == "completed"
    lookup_message = next(
        message
        for message in lookup_outcome.state.tool_messages
        if message["type"] == "tool" and message["data"]["name"] == "map_change_lookup"
    )
    lookup_data = json.loads(lookup_message["data"]["content"])["data"]
    if rejected:
        assert outcome.status == "failed" and outcome.code == "commit_rejected"
        assert outcome.request.committed_version is None
        assert outcome.message.ai_responses != ["요청한 경험을 정리했어요."]
        assert lookup_data["status"] == "not_found"
        assert not any(event.type == "commit_result" for event in events)
    else:
        assert outcome.status == "completed" and outcome.request.committed_version == 43
        assert outcome.message.ai_responses == ["요청한 경험을 정리했어요."]
        assert lookup_data["status"] == "ok" and len(lookup_data["applied"]) == 3
        assert any(event.type == "commit_result" for event in events)
        messages = [message for message in outcome.state.tool_messages if message["type"] == "tool"]
        assert {message["data"]["name"] for message in messages} == set(registry.enabled_names)
        assert all(message["data"].get("status") != "error" for message in messages)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "action,target,parent,content,text,expected",
    [
        ("rename_activity", "200", None, "결제 개선", "활동 이름을 결제 개선으로 바꿔줘", "update"),
        (
            "update",
            "400",
            None,
            "결제 오류 원인 분석",
            "결제 오류 사례를 결제 오류 원인 분석으로 바꿔줘",
            "update",
        ),
        ("delete", "400", None, None, "결제 오류 사례를 삭제해줘", "delete"),
        ("move", "400", "300", None, "결제 오류 사례를 담당업무 아래로 옮겨줘", "move"),
        ("create_category", None, "200", "협업 경험", "협업 경험 카테고리를 만들어줘", "add"),
    ],
)
async def test_default_runtime_dispatches_each_edit_to_one_commit(
    integration_pool, repo, user_id, open_saver, action, target, parent, content, text, expected
):
    turn = await new_turn(repo, user_id, text)
    sent = []

    async def choose():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        args = {"action": action, "target_id": target, "parent_id": parent, "content": content}
        if action != "update":
            args["explicit_request"] = {"message_id": str(message.id), "quote": text}
        return AIMessage(
            content="", tool_calls=[{"id": "edit", "name": "block_edit", "args": args}]
        )

    async def backend(method, path, **kwargs):
        payload = kwargs["json"]
        sent.append(payload)
        return httpx.Response(
            200,
            request=httpx.Request("POST", "http://main.test" + path),
            json={
                "isSuccess": True,
                "result": {
                    "request_id": payload["request_id"],
                    "previous_version": 42,
                    "map_version": 43,
                    "activity_id": "200",
                    "previous_activity_version": 7,
                    "activity_version": 8,
                    "applied": [
                        {
                            "item_id": item["item_id"],
                            "block_id": "400",
                            "path": "인턴",
                            "action": item["action"],
                        }
                        for item in payload["items"]
                    ],
                },
            },
        )

    async with open_saver() as (_, saver):
        runtime = assembly.build_agent_runtime(
            integration_pool,
            saver,
            model=ScriptedModel([choose, AIMessage(content="요청을 반영했어요.")]),
            committer=ExperienceMapMainClient(request=backend, catalog_client=FakeCatalog()),
        )
        outcome = await runtime.run(turn)
    assert outcome.status == "completed", outcome.code
    assert outcome.request.committed_version == 43 and len(sent) == 1
    assert len(sent[0]["items"]) == 1 and sent[0]["items"][0]["action"] == expected
    if action != "update":
        assert sent[0]["items"][0]["explicit_request"]["quote"] == text


@pytest.mark.asyncio
@pytest.mark.parametrize("rejected", [False, True])
async def test_real_chat_http_stream_connects_edit_and_save(
    integration_pool, repo, user_id, open_saver, monkeypatch, rejected
):
    session = await repo.sessions.get_or_create_session(user_id, "200")
    request_id = str(uuid4())
    text = "활동 이름을 결제 개선으로 바꿔줘"
    sent = []

    async def choose():
        message = await repo.messages.get_message(user_id, str(session.session_id), request_id)
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "rename",
                    "name": "block_edit",
                    "args": {
                        "action": "rename_activity",
                        "target_id": "200",
                        "content": "결제 개선",
                        "explicit_request": {"message_id": str(message.id), "quote": text},
                    },
                }
            ],
        )

    async def backend(method, path, **kwargs):
        payload = kwargs["json"]
        sent.append(payload)
        request = httpx.Request("POST", "http://main.test" + path)
        if rejected:
            return httpx.Response(
                422,
                request=request,
                json={
                    "code": "INVALID",
                    "details": {
                        "item_id": payload["items"][0]["item_id"],
                        "code": "INVALID",
                        "reason": "거절",
                        "required_condition": "유효",
                        "recovery": "repair",
                    },
                },
            )
        return httpx.Response(
            200,
            request=request,
            json={
                "isSuccess": True,
                "result": {
                    "request_id": request_id,
                    "previous_version": 42,
                    "map_version": 43,
                    "activity_id": "200",
                    "previous_activity_version": 7,
                    "activity_version": 8,
                    "applied": [
                        {
                            "item_id": payload["items"][0]["item_id"],
                            "block_id": "200",
                            "path": "프로젝트 > 결제 개선",
                            "action": "update",
                        }
                    ],
                },
            },
        )

    async with open_saver() as (_, saver):
        runtime = assembly.build_agent_runtime(
            integration_pool,
            saver,
            model=ScriptedModel([choose, AIMessage(content="활동 이름을 바꿨어요.")]),
            committer=ExperienceMapMainClient(request=backend, catalog_client=FakeCatalog()),
        )
        monkeypatch.setattr(service_module, "_service", ExperienceMapService(repo, runtime))
        app = FastAPI()
        app.include_router(router, prefix="/api/v1")
        app.add_middleware(ExperienceMapTicketMiddleware, secret_provider=lambda: SECRET)
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            response = await chat(
                client,
                session.session_id,
                ticket(user_id, session.session_id, rid=request_id),
                message=text,
            )
    assert response.status_code == 200 and len(sent) == 1
    events = parse(response.text)
    assert any(
        e["type"] == "node_status" and e["node"] == "block_edit" and e["status"] == "completed"
        for e in events
    )
    assert sent[0]["items"][0]["explicit_request"]["quote"] == text
    if rejected:
        assert not any(event["type"] == "commit_result" for event in events)
        assert events[-1]["type"] == "processing_complete" and events[-1]["status"] == "failed"
        assert not any(
            event["type"] == "message_complete"
            and event["message"].get("ai_response") == "활동 이름을 바꿨어요."
            for event in events
        )
    else:
        assert any(event["type"] == "commit_result" for event in events)
        assert any(
            event["type"] == "message_complete" and event["message"]["committed"]
            for event in events
        )
        assert events[-1]["type"] == "processing_complete" and events[-1]["status"] == "completed"


@pytest.mark.asyncio
@pytest.mark.parametrize("mode", ["planned", "unsupported", "removed", "repositioned"])
async def test_default_runtime_creates_category_and_grounded_child_atomically(
    integration_pool, repo, user_id, open_saver, monkeypatch, mode
):
    unsupported = mode == "unsupported"
    text = "협업 경험 카테고리를 만들고 그 아래에 정리해줘. 검수 업무를 자동화해서 하루 2시간을 줄였다."
    quote = "검수 업무를 자동화해서 하루 2시간을 줄였다."
    turn = await new_turn(repo, user_id, text)
    category_id = "be_" + uuid5(NAMESPACE_URL, f"{turn.request_id}:category").hex
    sent = []

    def assign(payload):
        experience = payload["experiences"][0]
        assert payload["target_category"]["item_id"] == category_id
        return {
            "status": "ok",
            "facts": [
                {
                    "fact_id": "f1",
                    "candidate_id": experience["candidate_id"],
                    "statement": "검수 업무 자동화로 하루 3시간 절감"
                    if unsupported
                    else "검수 업무 자동화로 하루 2시간 절감",
                    "source_refs": [experience["quotes"][0]["source_ref"]],
                }
            ],
            "unused": [
                {
                    "candidate_id": experience["candidate_id"],
                    "source_ref": item["source_ref"],
                    "reason": "관련 없는 문맥",
                }
                for item in experience["context"]
            ],
        }

    def write(payload):
        return {
            "items": [
                {
                    "action": "add",
                    "content": "검수 업무 자동화로 하루 2시간 절감",
                    "fact_ids": ["f1"],
                }
            ]
        }

    monkeypatch.setattr(organize_module, "get_template_catalog_client", lambda: FakeCatalog())
    monkeypatch.setattr(
        assembly,
        "build_experience_organize",
        lambda pool, **kwargs: build_experience_organize(
            pool, model=FakeModel(assign, write), candidate_model=Candidates(quote), **kwargs
        ),
    )

    async def choose():
        message = await repo.messages.get_message(
            user_id, str(turn.session_id), str(turn.request_id)
        )
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "category",
                    "name": "block_edit",
                    "args": {
                        "action": "create_category",
                        "parent_id": "200",
                        "content": "협업 경험",
                        "explicit_request": {"message_id": str(message.id), "quote": text},
                    },
                },
                {
                    "id": "organize",
                    "name": "experience_organize",
                    "args": {
                        "instruction": "협업 경험 아래에 정리",
                        "source_refs": [f"message:{message.id}"],
                        "target_category_item_id": category_id,
                    },
                },
            ],
        )

    async def backend(method, path, **kwargs):
        payload = kwargs["json"]
        sent.append(payload)
        return httpx.Response(
            200,
            request=httpx.Request("POST", "http://main.test" + path),
            json={
                "isSuccess": True,
                "result": {
                    "request_id": payload["request_id"],
                    "previous_version": 42,
                    "map_version": 43,
                    "activity_id": "200",
                    "previous_activity_version": 7,
                    "activity_version": 8,
                    "applied": [
                        {
                            "item_id": item["item_id"],
                            "block_id": str(900 + i),
                            "path": "인턴",
                            "action": item["action"],
                        }
                        for i, item in enumerate(payload["items"])
                    ],
                },
            },
        )

    async def remove_child():
        # 사용자가 정리된 하위 내용을 변경안 보정으로 직접 빼는 경우.
        result = next(
            json.loads(m.content)
            for m in model.calls[-1]
            if getattr(m, "name", None) == "experience_organize"
        )
        child_id = result["data"]["plan"]["items"][0]["change"]["item_id"]
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "revise",
                    "name": "block_edit",
                    "args": {
                        "action": "revise_draft",
                        "expected_draft_version": result["draft"]["version"],
                        "reason": "사용자가 하위 내용 제외",
                        "remove_item_ids": [child_id],
                    },
                }
            ],
        )

    async def create_only():
        call = (await choose()).tool_calls[0]
        return AIMessage(content="", tool_calls=[call])

    async def reposition():
        # 새 카테고리를 만든 뒤 같은 요청에서 위치만 보정한다.
        return AIMessage(
            content="",
            tool_calls=[
                {
                    "id": "reposition",
                    "name": "block_edit",
                    "args": {
                        "action": "revise_draft",
                        "expected_draft_version": 1,
                        "reason": "사용자가 카테고리를 맨 앞으로 요청",
                        "replace_item_ids": [category_id],
                        "replacement_items": [{"placement": "first"}],
                    },
                }
            ],
        )

    async def organize_into():
        call = (await choose()).tool_calls[1]
        return AIMessage(content="", tool_calls=[call])

    steps = {
        "removed": [choose, remove_child],
        "repositioned": [create_only, reposition, organize_into],
    }.get(mode, [choose])
    # 정리에 실패한 답은 한 번 돌려보낸다.
    answers = [AIMessage(content="경험을 정리했어요.")] * (2 if unsupported else 1)
    model = ScriptedModel([*steps, *answers])
    async with open_saver() as (_, saver):
        runtime = assembly.build_agent_runtime(
            integration_pool,
            saver,
            model=model,
            committer=ExperienceMapMainClient(request=backend, catalog_client=FakeCatalog()),
        )
        outcome = await runtime.run(turn)
    if mode == "repositioned":
        # 보정한 카테고리도 블록 편집으로 만든 같은 작업으로 인정해 그 아래에 정리한다.
        assert outcome.status == "completed", outcome.code
        category, child = sent[0]["items"]
        assert category["item_id"] == category_id and category["placement"] == "first"
        assert child["parent_item_id"] == category_id
        return
    if mode == "removed":
        # 직접 뺀 하위 내용은 정리 실패가 아니므로 빈 카테고리만 저장한다.
        assert outcome.status == "completed", outcome.code
        assert [item["item_id"] for item in sent[0]["items"]] == [category_id]
        return
    if unsupported:
        assert outcome.status == "failed" and outcome.code == "category_content_incomplete"
        assert not sent and outcome.request.committed_version is None
    else:
        assert outcome.status == "completed" and len(sent) == 1
        category, child = sent[0]["items"]
        assert category["item_id"] == category_id and category["content"] == "협업 경험"
        assert (
            child["parent_item_id"] == category_id
            and child["content"] == "검수 업무 자동화로 하루 2시간 절감"
        )
        assert outcome.request.committed_version == 43
