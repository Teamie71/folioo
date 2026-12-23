"""프로그램 설명: 따옴표 없이 말한 수정 요청에서 바꿀 부분과 새 표현을 찾는지 검증

작성자: 최진혁
최초 작성일: 2026.12.22
"""

import pytest

from features.experience_agent.tools.spoken_change import spoken_change

SENTENCE = "YOLO로 알약 검출 모델 학습, 이미지 542장 추가로 mAP 90% 이상 달성, 팀원 3명"


@pytest.mark.parametrize(
    "message,old,new",
    [
        (
            "mAP 90% 이상을 알약 검출 mAP 90%이상으로 바꿔줘",
            "mAP 90% 이상",
            "알약 검출 mAP 90%이상",
        ),
        ("담당업무에 있는 mAP 90%이상을 mAP 92%로 고쳐줘", "mAP 90% 이상", "mAP 92%"),
        ("알약 검출 모델을 검출 모델로 바꿔줘", "알약 검출 모델", "검출 모델"),
        ("mAP 90% 이상을 mAP 92%로 바꿔 줄래?", "mAP 90% 이상", "mAP 92%"),
        ("알약 검출 mAP 90% 이상으로", "mAP 90% 이상", "알약 검출 mAP 90% 이상"),
    ],
)
def test_finds_part_and_new_text(message, old, new):
    assert spoken_change(message, SENTENCE) == (old, new, SENTENCE.replace(old, new))


@pytest.mark.parametrize(
    "message",
    [
        "‘mAP 90% 이상’을 ‘알약 검출 mAP 90% 이상’으로 바꿔줘",
        "mAP 90% 이상을 더 쉬운 mAP 표현으로 바꿔줘",
        "mAP 90% 이상을 mAP 92%로 바꾸고 팀원 3명을 팀원 4명으로 바꿔줘",
        "정확도 90%를 정확도 95%로 바꿔줘",
        "검출 모델을 알약 검출 모델로 바꿔줘",
        "배운 점으로 옮겨줘",
        "응 그걸로",
        # 의견을 묻거나 말린 말은 수정 요청이 아니다.
        "mAP 90% 이상을 mAP 92% 이상으로 바꾸면 어때?",
        "mAP 90% 이상을 mAP 92% 이상으로 바꿔도 돼?",
        "mAP 90% 이상을 mAP 92% 이상으로 바꾸지 마",
        "mAP 90% 이상을 mAP 92% 이상으로 바꿔야 할까요?",
        "mAP 90% 이상을 mAP 92% 이상으로 수정하려는데 괜찮아?",
        "mAP 90% 이상을 mAP 92% 이상으로 수정할 필요가 있어?",
        # 원래 숫자를 두고 새 숫자를 앞에 붙이지 않는다.
        "알약 검출 모델 95%로",
        "",
    ],
)
def test_unclear_requests_are_left_to_the_agent(message):
    assert spoken_change(message, SENTENCE) is None
