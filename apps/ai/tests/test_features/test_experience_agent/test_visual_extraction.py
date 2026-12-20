"""프로그램 설명: PDF·이미지의 페이지별 시각 추출 검증

작성자: 최진혁
최초 작성일: 2026.12.17
최근 수정일: 2026.12.19

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.17 | 최진혁 | 페이지별 처리·실패·격리와 실제 py-zerox 경로 검증 [FO-248] |
| 2026.12.18 | 최진혁 | 이미지 페이지 단일 호출과 결정적 출력 설정, 페이지 동시 처리 순서·중단 검증, poppler 없는 환경에서 실제 py-zerox 검증 건너뜀, 표 열 순서·쪽 번호 생략 허용과 지어낸 단어 차단 검증, 표 값 바뀜·한 글자 숫자 누락 차단과 글자 위치 기반 칸 나누기 검증, 숫자와 단위 사이 공백 차이 허용 검증 [FO-248] |
| 2026.12.19 | 최진혁 | 숫자 뒤 기호(%) 누락 차단(표 구분자로 나뉜 기호·마크다운 역슬래시 허용), 반복 항목 누락 차단(한 칸 띄운 단위 포함) 검증 [FO-248] |
"""

import asyncio
import io
import shutil
from types import SimpleNamespace

import pypdfium2 as pdfium
import pytest
from PIL import Image

from features.experience_agent.integrations.files.extraction.visual import (
    VisualExtractionError,
    _run_page,
    extract_visual_units,
)
from features.experience_agent.integrations.files.extraction.visual_worker import EMPTY_MARKER, main


def pdf_bytes(count=3):
    with pdfium.PdfDocument.new() as pdf:
        for _ in range(count):
            pdf.new_page(30, 30).close()
        out = io.BytesIO()
        pdf.save(out)
        return out.getvalue()


@pytest.mark.asyncio
async def test_pdf_preserves_each_page_even_on_failure(tmp_path):
    paths = []

    async def runner(path):
        paths.append(path)
        with pdfium.PdfDocument(path) as doc:
            assert len(doc) == 1
        if path.name == "page-1.pdf":
            return {"status": "completed", "text": "첫 페이지"}
        if path.name == "page-2.pdf":
            return {"status": "failed", "code": "visual_timeout"}
        return {"status": "empty", "text": ""}

    result = [
        x
        async for x in extract_visual_units(
            io.BytesIO(pdf_bytes()), content_type="application/pdf", runner=runner
        )
    ]
    assert [(x.unit_no, x.location_type, x.status, x.error_code) for x in result] == [
        (1, "original_page", "completed", None),
        (2, "original_page", "failed", "visual_timeout"),
        (3, "original_page", "empty", None),
    ]
    assert result[0].text == "첫 페이지" and all(not p.exists() for p in paths)


@pytest.mark.asyncio
async def test_image_converts_to_pdf_and_uses_segment_location():
    data = io.BytesIO()
    Image.new("RGBA", (20, 20), (10, 20, 30, 100)).save(data, format="PNG")
    data.seek(0)

    async def runner(path):
        with pdfium.PdfDocument(path) as pdf:
            assert len(pdf) == 1
        return {"status": "completed", "text": "이미지 원문"}

    units = [x async for x in extract_visual_units(data, content_type="image/png", runner=runner)]
    assert (
        len(units) == 1 and units[0].location_type == "segment" and units[0].text == "이미지 원문"
    )


@pytest.mark.asyncio
async def test_invalid_document_and_mismatched_image():
    with pytest.raises(VisualExtractionError, match="invalid_document"):
        _ = [
            x
            async for x in extract_visual_units(io.BytesIO(b"bad"), content_type="application/pdf")
        ]
    data = io.BytesIO()
    Image.new("RGB", (5, 5)).save(data, format="PNG")
    data.seek(0)
    with pytest.raises(VisualExtractionError, match="invalid_image"):
        _ = [x async for x in extract_visual_units(data, content_type="image/jpeg")]


@pytest.mark.parametrize(
    "response",
    [
        None,
        {},
        {"status": "completed", "text": ""},
        {"status": "empty"},
        {"status": "failed", "code": []},
    ],
)
@pytest.mark.asyncio
async def test_missing_or_invalid_output_is_failure(response):
    async def runner(path):
        return response

    units = [
        x
        async for x in extract_visual_units(
            io.BytesIO(pdf_bytes(1)), content_type="application/pdf", runner=runner
        )
    ]
    assert units[0].status == "failed" and units[0].error_code == "invalid_page_response"


@pytest.mark.asyncio
async def test_cancel_cleans_up_temporary_files():
    paths = []

    async def runner(path):
        paths.append(path)
        raise asyncio.CancelledError()

    with pytest.raises(asyncio.CancelledError):
        _ = [
            x
            async for x in extract_visual_units(
                io.BytesIO(pdf_bytes(1)), content_type="application/pdf", runner=runner
            )
        ]
    assert paths and not paths[0].exists() and not paths[0].parent.exists()


@pytest.mark.parametrize(
    "content,expected", [("", "failed"), (EMPTY_MARKER, "empty"), ("원문", "completed")]
)
@pytest.mark.skipif(not shutil.which("pdftoppm"), reason="poppler가 설치되지 않았습니다.")
@pytest.mark.asyncio
async def test_real_pyzerox_pipeline_with_fake_model(tmp_path, monkeypatch, content, expected):
    import importlib

    mod = importlib.import_module("pyzerox.core.zerox")

    class FakeModel:
        def validate_access(self):
            pass

        def __init__(self, **kwargs):
            pass

        async def completion(self, **kwargs):
            return SimpleNamespace(content=content, input_tokens=1, output_tokens=1)

    monkeypatch.setattr(mod, "litellmmodel", FakeModel)
    path = tmp_path / "page.pdf"
    path.write_bytes(pdf_bytes(1))
    result = await main(str(path))
    assert result["status"] == expected


@pytest.mark.asyncio
async def test_worker_without_api_key_reports_failure(tmp_path, monkeypatch):
    """모델 인증 오류를 외부 네트워크 호출 없이 대역으로 검증한다."""
    import litellm
    import pyzerox

    called = False

    async def auth_fail(*args, **kwargs):
        nonlocal called
        called = True
        raise litellm.AuthenticationError(
            message="invalid api key", llm_provider="openrouter", model="test"
        )

    async def fake_zerox(**kwargs):
        try:
            await litellm.acompletion()
        except Exception:
            # py-zerox가 모델 인증 실패를 빈 페이지 응답으로 감싸는 동작을 재현한다.
            return SimpleNamespace(pages=[SimpleNamespace(page=1, content="")])
        raise AssertionError("auth error must be raised")

    monkeypatch.setattr(litellm, "acompletion", auth_fail)
    monkeypatch.setattr(pyzerox, "zerox", fake_zerox)
    result = await main(str(tmp_path / "page.pdf"))
    assert called is True
    assert result["status"] == "failed"


@pytest.mark.asyncio
async def test_worker_rejects_truncated_model_output(tmp_path, monkeypatch):
    import litellm
    import pyzerox

    async def completion(*args, **kwargs):
        return {"choices": [{"finish_reason": "length"}]}

    async def zerox(**kwargs):
        await litellm.acompletion()
        raise AssertionError("truncated response must not be accepted")

    monkeypatch.setattr(litellm, "acompletion", completion)
    monkeypatch.setattr(pyzerox, "zerox", zerox)
    with pytest.raises(ValueError, match="incomplete_model_response"):
        await main(str(tmp_path / "ignored.pdf"))


@pytest.mark.asyncio
async def test_timeout_kills_descendant_holding_stdout(tmp_path, monkeypatch):
    import os
    import time

    from features.experience_agent.integrations.files.extraction import visual as visual_extraction

    worker = tmp_path / "fake_visual_worker.py"
    worker.write_text(
        "import subprocess, sys, time\n"
        "subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(30)'])\n"
        "time.sleep(30)\n"
    )
    monkeypatch.setattr(visual_extraction, "_WORKER", "fake_visual_worker")
    monkeypatch.setenv("PYTHONPATH", str(tmp_path) + os.pathsep + os.environ.get("PYTHONPATH", ""))
    start = time.monotonic()
    result = await _run_page(tmp_path / "page.pdf", timeout_seconds=1)
    assert result == {"status": "failed", "code": "visual_timeout"}
    assert time.monotonic() - start < 5


@pytest.mark.asyncio
async def test_only_timeout_is_retried():
    calls = []

    async def runner(path):
        calls.append(path.name)
        if len(calls) == 1:
            return {"status": "failed", "code": "visual_timeout"}
        return {"status": "completed", "text": "복구"}

    units = [
        u
        async for u in extract_visual_units(
            io.BytesIO(pdf_bytes(1)), content_type="application/pdf", runner=runner
        )
    ]
    assert calls == ["page-1.pdf", "page-1.pdf"]
    assert units[0].status == "completed"


@pytest.mark.asyncio
async def test_non_timeout_failure_is_not_retried():
    calls = []

    async def runner(path):
        calls.append(path)
        return {"status": "failed", "code": "visual_worker_failed"}

    units = [
        u
        async for u in extract_visual_units(
            io.BytesIO(pdf_bytes(1)), content_type="application/pdf", runner=runner
        )
    ]
    assert len(calls) == 1 and units[0].error_code == "visual_worker_failed"


@pytest.mark.asyncio
async def test_worker_stage_diagnostics_and_cancel_cleanup(tmp_path, monkeypatch, caplog):
    import logging
    import os

    from features.experience_agent.integrations.files.extraction import visual as visual_extraction

    worker = tmp_path / "fake_diagnostic_worker.py"
    worker.write_text(
        "import os, subprocess, sys, time\n"
        "tmp = sys.argv[2] + '.tmp'\n"
        "with open(tmp, 'w', encoding='utf-8') as f:\n"
        "    f.write('conversion ' + str(time.monotonic()) + '\\n')\n"
        "os.replace(tmp, sys.argv[2])\n"
        "subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(30)'])\n"
        "time.sleep(30)\n"
    )
    monkeypatch.setattr(visual_extraction, "_WORKER", "fake_diagnostic_worker")
    monkeypatch.setenv("PYTHONPATH", str(tmp_path) + os.pathsep + os.environ.get("PYTHONPATH", ""))
    caplog.set_level(logging.INFO, logger=visual_extraction.__name__)
    stage_file = tmp_path / "page.stage"
    task = asyncio.create_task(_run_page(tmp_path / "page.pdf", timeout_seconds=30))
    for _ in range(100):
        if stage_file.exists() and "conversion " in stage_file.read_text(encoding="utf-8"):
            break
        await asyncio.sleep(0.02)
    assert stage_file.exists() and "conversion " in stage_file.read_text(encoding="utf-8")
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await asyncio.wait_for(task, timeout=3)
    assert not (tmp_path / "page.stage").exists()
    assert "stage=conversion" in caplog.text
    assert str(tmp_path) not in caplog.text


def test_native_text_comparison_detects_omission_and_generated_links():
    from features.experience_agent.integrations.files.extraction.visual import _verify_visual_result

    source = "표지 제목\n대외비\n2026-12-05"
    assert (
        _verify_visual_result({"status": "completed", "text": "표지 제목\n2026-12-05"}, source)[
            "code"
        ]
        == "visual_text_mismatch"
    )
    assert (
        _verify_visual_result(
            {
                "status": "completed",
                "text": "표지 제목\n대외비\n2026-12-05\n![logo](https://example.com/a)",
            },
            source,
        )["code"]
        == "visual_generated_link"
    )
    assert (
        _verify_visual_result(
            {"status": "completed", "text": "표지 제목\n대외비\n2026-12-05\nhttps://example.com"},
            source,
        )["code"]
        == "visual_generated_link"
    )
    assert (
        _verify_visual_result(
            {"status": "completed", "text": "표지 제목\n대외비\n2026-12-05"}, source
        )["status"]
        == "completed"
    )
    assert (
        _verify_visual_result(
            {"status": "completed", "text": "표지 제목\n대외비\n2026-12-05\n추가된 허구"}, source
        )["code"]
        == "visual_text_mismatch"
    )


def test_native_text_comparison_allows_table_and_multicolumn_reading_order():
    """표 열 순서·쪽 번호 생략·제목 반복은 허용하되 누락·지어낸 단어·철자 오류는 차단한다."""
    from features.experience_agent.integrations.files.extraction.visual import _verify_visual_result

    column_table = "Item\nSales\nCosts\nAmount\n100\n50"
    row_table = "| Item | Amount |\n| Sales | 100 |\n| Costs | 50 |"
    assert (
        _verify_visual_result({"status": "completed", "text": row_table}, column_table)["status"]
        == "completed"
    )

    # 원문 끝의 한 자리 쪽 번호 생략 허용
    assert (
        _verify_visual_result(
            {"status": "completed", "text": "프로젝트 회고\n본문 내용"},
            "프로젝트 회고\n본문 내용\n3",
        )["status"]
        == "completed"
    )
    # 제목 반복 허용
    assert (
        _verify_visual_result(
            {"status": "completed", "text": "# 프로젝트 회고\n프로젝트 회고\n본문 내용"},
            "프로젝트 회고\n본문 내용",
        )["status"]
        == "completed"
    )

    two_col_native = "경력 사항   학력 사항\n인턴 2025   서울대 2024"
    two_col_output = "경력 사항\n인턴 2025\n학력 사항\n서울대 2024"
    assert (
        _verify_visual_result({"status": "completed", "text": two_col_output}, two_col_native)[
            "status"
        ]
        == "completed"
    )
    # 줄바꿈·띄어쓰기 차이도 원문 토큰과 맞으면 허용한다.
    assert (
        _verify_visual_result({"status": "completed", "text": "결제오류"}, "결제\n오류")["status"]
        == "completed"
    )

    # 지어낸 단어 추가 차단
    assert (
        _verify_visual_result({"status": "completed", "text": "매출 100 증가"}, "매출 100")["code"]
        == "visual_text_mismatch"
    )
    # 단어 누락 차단
    assert (
        _verify_visual_result(
            {"status": "completed", "text": "| Item | Amount |\n| Sales | 100 |"},
            column_table,
        )["code"]
        == "visual_text_mismatch"
    )
    # 철자 바뀜 차단 ("Sales" -> "Salse")
    assert (
        _verify_visual_result(
            {"status": "completed", "text": "| Item | Amount |\n| Salse | 100 |\n| Costs | 50 |"},
            column_table,
        )["code"]
        == "visual_text_mismatch"
    )
    # 숫자 변조 차단 (100/50 -> 150/00)
    assert (
        _verify_visual_result(
            {"status": "completed", "text": "| Item | Amount |\n| Sales | 150 |\n| Costs | 00 |"},
            column_table,
        )["code"]
        == "visual_text_mismatch"
    )


@pytest.mark.asyncio
async def test_worker_saves_provider_usage_including_failed_generation(tmp_path, monkeypatch):
    import json

    import litellm
    import pyzerox

    async def completion(*args, **kwargs):
        return {
            "usage": {"prompt_tokens": 100, "completion_tokens": 20, "cost": 0.000055},
            "choices": [{"finish_reason": "length"}],
        }

    async def zerox(**kwargs):
        assert kwargs["extra_body"] == {"usage": {"include": True}}
        await litellm.acompletion()

    monkeypatch.setattr(litellm, "acompletion", completion)
    monkeypatch.setattr(pyzerox, "zerox", zerox)
    stage = tmp_path / "page.stage"
    with pytest.raises(ValueError, match="incomplete_model_response"):
        await main(str(tmp_path / "page.pdf"), str(stage))
    assert json.loads((tmp_path / "page.usage").read_text()) == {
        "input_tokens": 100,
        "output_tokens": 20,
        "cost_usd": 0.000055,
    }


@pytest.mark.asyncio
async def test_worker_usage_logged_without_content(tmp_path, monkeypatch, caplog):
    import logging
    import os

    from features.experience_agent.integrations.files.extraction import visual as visual_extraction

    worker = tmp_path / "fake_usage_worker.py"
    worker.write_text(
        "import json, pathlib, sys\n"
        "pathlib.Path(sys.argv[2]).with_suffix('.usage').write_text(json.dumps({'input_tokens': 10, 'output_tokens': 2, 'cost_usd': 0.0001}))\n"
        "print(json.dumps({'status':'completed', 'text':'PRIVATE'}))\n"
    )
    monkeypatch.setattr(visual_extraction, "_WORKER", "fake_usage_worker")
    monkeypatch.setenv("PYTHONPATH", str(tmp_path) + os.pathsep + os.environ.get("PYTHONPATH", ""))
    caplog.set_level(logging.INFO, logger=visual_extraction.__name__)
    assert (await _run_page(tmp_path / "page-1.pdf"))["status"] == "completed"
    assert "input_tokens=10 output_tokens=2 cost_usd=0.0001" in caplog.text
    assert "PRIVATE" not in caplog.text
    assert not (tmp_path / "page-1.usage").exists()


def test_native_correction_requires_safe_page_and_high_similarity():
    from features.experience_agent.integrations.files.extraction.visual import _native_correction

    native = "Meeting agenda " + "important content " * 12 + "SUNG HANBIN TZUYU"
    model = native.replace("TZUYU", "TZUYUI")
    result = {"status": "completed", "text": model}
    assert _native_correction(result, native, text_only=True)["text"] == native
    assert _native_correction(result, native, text_only=False)["text"] == model
    assert _native_correction(result, native + "\ufffd", text_only=True)["text"] == model
    assert (
        _native_correction({"status": "completed", "text": "different"}, native, text_only=True)[
            "text"
        ]
        == "different"
    )


def png_bytes():
    data = io.BytesIO()
    Image.new("RGB", (20, 20)).save(data, format="PNG")
    data.seek(0)
    return data


@pytest.mark.asyncio
async def test_image_page_is_read_once_and_kept():
    calls = []

    async def runner(path):
        calls.append(path.name)
        return {"status": "completed", "text": "그림 속 글자 https://example.com"}

    units = [
        u async for u in extract_visual_units(png_bytes(), content_type="image/png", runner=runner)
    ]
    assert calls == ["page-1.pdf"]
    assert units[0].status == "completed"
    assert units[0].text == "그림 속 글자 https://example.com"


@pytest.mark.asyncio
async def test_image_page_still_rejects_generated_image_link():
    async def runner(path):
        return {"status": "completed", "text": "글자 ![logo](https://example.com/a.png)"}

    units = [
        u async for u in extract_visual_units(png_bytes(), content_type="image/png", runner=runner)
    ]
    assert units[0].error_code == "visual_generated_link"


@pytest.mark.asyncio
async def test_worker_requests_deterministic_bounded_output(tmp_path, monkeypatch):
    import pyzerox

    from features.experience_agent.integrations.files.extraction.visual_worker import (
        MAX_OUTPUT_TOKENS,
    )

    seen = {}

    async def zerox(**kwargs):
        seen.update(kwargs)
        return SimpleNamespace(pages=[SimpleNamespace(page=1, content="원문")])

    monkeypatch.setattr(pyzerox, "zerox", zerox)
    assert (await main(str(tmp_path / "page.pdf")))["status"] == "completed"
    assert seen["temperature"] == 0
    assert seen["max_tokens"] == MAX_OUTPUT_TOKENS


@pytest.mark.asyncio
async def test_pages_run_concurrently_but_return_in_order():
    running, peak = 0, 0

    async def runner(path):
        nonlocal running, peak
        running += 1
        peak = max(peak, running)
        # 앞 페이지가 더 늦게 끝나도 결과 순서는 페이지 순서다.
        await asyncio.sleep(0.05 * (6 - int(path.stem.split("-")[1])))
        running -= 1
        return {"status": "completed", "text": path.stem}

    units = [
        u
        async for u in extract_visual_units(
            io.BytesIO(pdf_bytes(5)), content_type="application/pdf", runner=runner, concurrency=3
        )
    ]
    assert [u.text for u in units] == [f"page-{n}" for n in range(1, 6)]
    assert peak == 3


@pytest.mark.asyncio
async def test_stopping_early_cancels_pending_pages():
    cancelled = []

    async def runner(path):
        try:
            await asyncio.sleep(0 if path.stem == "page-1" else 10)
        except asyncio.CancelledError:
            cancelled.append(path.stem)
            raise
        return {"status": "completed", "text": "첫 쪽"}

    pages = extract_visual_units(
        io.BytesIO(pdf_bytes(4)), content_type="application/pdf", runner=runner, concurrency=3
    )
    first = await anext(pages)
    await pages.aclose()
    assert first.text == "첫 쪽"
    assert sorted(cancelled) == ["page-2", "page-3"]


def test_native_text_comparison_detects_swapped_table_values_and_single_digit_loss():
    """숫자가 있는 원문 줄은 순서까지 대조해 값 바뀜·한 자리 숫자 누락을 막는다."""
    from features.experience_agent.integrations.files.extraction.visual import _verify_visual_result

    def status(text: str, native: str) -> str:
        result = _verify_visual_result({"status": "completed", "text": text}, native)
        return result.get("code") or result["status"]

    row_native = "Item Amount\nSales 100\nCosts 50"
    assert status("| Item | Amount |\n| Sales | 100 |\n| Costs | 50 |", row_native) == "completed"
    # 표 값이 서로 바뀜
    assert (
        status("| Item | Amount |\n| Sales | 50 |\n| Costs | 100 |", row_native)
        == "visual_text_mismatch"
    )
    # 이미 다른 곳에 있는 한 자리 숫자가 빠짐
    assert status("Sales 9\nCosts 9\nTax 9", "Sales 9\nCosts 9\nTax 9") == "completed"
    assert status("Sales 9\nCosts 9\nTax", "Sales 9\nCosts 9\nTax 9") == "visual_text_mismatch"
    # 10이 100의 일부로 통과하지 않음
    assert status("매출 100", "매출 10") == "visual_text_mismatch"
    # 천 단위 쉼표 유무는 같은 숫자로 본다.
    assert status("매출 1000원", "매출 1,000원") == "completed"
    assert status("매출 1,000원", "매출 1000원") == "completed"
    # 숫자와 단위 사이 공백 차이는 숫자 누락이 아니다.
    two_col = "경력 사항   학력 사항\n인턴 2025 년   서울대 2024 년"
    assert status("경력 사항\n인턴 2025년\n학력 사항\n서울대 2024년", two_col) == "completed"
    assert status("경력 사항\n인턴 년\n학력 사항\n서울대 2024년", two_col) == "visual_text_mismatch"
    # 글자 간격이 넓은 원문·줄 끝 하이픈 분리·쪽 번호 생략은 그대로 허용
    assert status("Sales 2026", "S a l e s 2026") == "completed"
    assert status("management in 2026 was", "manage-\nment in 2026 was") == "completed"
    assert status("회고 본문\n매출 30% 증가", "회고 본문\n매출 30% 증가\n3") == "completed"
    # 숫자 뒤 기호가 빠지면 값의 뜻이 바뀐다. 기호 앞 공백·전각 기호 차이는 허용한다.
    rows = "분기 매출 증가율\n1분기 매출 30% 증가\n2분기 매출 12% 감소"
    assert status("1분기 매출 30% 증가\n분기 매출 증가율\n2분기 매출 12% 감소", rows) == "completed"
    assert (
        status("분기 매출 증가율\n1분기 매출 30 % 증가\n2분기 매출 12％ 감소", rows) == "completed"
    )
    assert (
        status("분기 매출 증가율\n1분기 매출 30 증가\n2분기 매출 12% 감소", rows)
        == "visual_text_mismatch"
    )
    # 같은 숫자가 다른 곳에 남아도 반복 항목('지출 10원' 두 번)이 빠지면 실패한다.
    spend = "지출 10원\n지출 10원\n합계 20원"
    assert status("지출 10원\n지출 10원\n합계 20원", spend) == "completed"
    assert status("지출 10 원\n지출 10 원\n합계 20 원", spend) == "completed"
    assert status("지출 10원\n합계 20원\n10", spend) == "visual_text_mismatch"
    # 원문이 '10 원'처럼 한 칸 띄어 있어도 반복 항목으로 센다.
    spaced = "지출 10 원\n지출 10 원\n합계 20 원"
    assert status("지출 10원\n지출 10원\n합계 20원", spaced) == "completed"
    assert status("지출 10원\n합계 20원\n10", spaced) == "visual_text_mismatch"
    # 숫자와 기호가 다른 칸이면 표 구분자로 나뉘어도 같은 값이다.
    cells = "매출 30 %\n비용 12 %\n항목 증가율 단위"
    assert status("항목 | 증가율 | 단위\n매출 | 30 | %\n비용 | 12 | %", cells) == "completed"
    assert (
        status("항목 | 증가율 | 단위\n매출 | 30 |\n비용 | 12 | %", cells) == "visual_text_mismatch"
    )
    # 마크다운으로 답해 기호 앞에 역슬래시가 붙어도 같은 값이다.
    assert status("매출 30\\% 증가", "매출 30% 증가") == "completed"


class _FakeTextPage:
    """pdfium 글자 상자 대역. (글자, 왼쪽, 아래) 목록으로 한 글자 폭 6pt·높이 8pt 상자를 만든다."""

    def __init__(self, chars):
        self.chars = chars

    def count_chars(self):
        return len(self.chars)

    def get_text_range(self, index, count):
        return self.chars[index][0]

    def get_charbox(self, index):
        char, left, bottom = self.chars[index]
        if char in " \r\n":
            return (left, bottom, left, bottom)
        return (left, bottom, left + 6, bottom + 8)


def _line(cells, bottom):
    """[(시작 x, 글자)] 칸을 pdfium처럼 한 칸 공백으로 이은 한 줄로 만든다."""
    chars = []
    for index, (x, text) in enumerate(cells):
        if index:
            chars.append((" ", chars[-1][1] + 6, bottom))
        chars += [(c, x + i * 6.5, bottom) for i, c in enumerate(text)]
    return chars + [("\r", 0, bottom), ("\n", 0, bottom)]


def test_position_based_cells_allow_columns_and_reject_swapped_values():
    """pdfium이 한 줄로 이은 표 칸·두 단을 글자 위치로 나눠 행 단위·단 단위 읽기를 모두 허용한다."""
    from features.experience_agent.integrations.files.extraction.visual import (
        _native_rows,
        _verify_visual_result,
    )

    page = _FakeTextPage(
        _line([(72, "Sales"), (250, "100")], 700)
        + _line([(72, "Costs"), (250, "50")], 680)
        + _line([(72, "Intern 2025"), (320, "GPA 4.1")], 560)
        + _line([(72, "grew 30%"), (320, "Seoul")], 540)
    )
    native = "Sales 100\r\nCosts 50\r\nIntern 2025 GPA 4.1\r\ngrew 30% Seoul"
    rows = _native_rows(page)
    assert [[text.strip() for _, text in row] for row in rows] == [
        ["Sales", "100"],
        ["Costs", "50"],
        ["Intern 2025", "GPA 4.1"],
        ["grew 30%", "Seoul"],
    ]

    def status(text):
        result = _verify_visual_result({"status": "completed", "text": text}, native, rows)
        return result.get("code") or result["status"]

    table = "| Sales | 100 |\n| Costs | 50 |\n"
    assert status(table + "Intern 2025\ngrew 30%\n\nGPA 4.1\nSeoul") == "completed"
    assert status(table + "Intern 2025 GPA 4.1\ngrew 30% Seoul") == "completed"
    swapped = "| Sales | 50 |\n| Costs | 100 |\n"
    assert status(swapped + "Intern 2025\ngrew 30%\n\nGPA 4.1\nSeoul") == "visual_text_mismatch"
