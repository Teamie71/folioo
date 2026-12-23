"""프로그램 설명: 따옴표 없이 말한 "A를 B로 바꿔줘"에서 바꿀 부분과 새 표현 찾기

바꿀 부분이 저장된 문장에 그대로 있고 새 표현과 낱말이 겹칠 때만 찾는다. 그 밖의 말은 메인 에이전트가 판단한다.

작성자: 최진혁
최초 작성일: 2026.12.22
최근 수정일: 2026.12.23

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.23 | 최진혁 | 의견을 묻거나 말린 말과 어느 숫자를 바꿀지 모르는 말 제외 [FO-256] |
"""

import re

_VERB = re.compile(r"바꿔|바꾸|변경해|변경하|수정해|수정하|고쳐|고치")
# "바꾸면 어떨까"·"바꾸지 마"처럼 시킨 말이 아닌 것은 뺀다.
_NOT_ASKED = r"(?!\s*(?:면|도|는|기|지|야|려))"
# 물음표가 있으면 "바꿔 줄래?"처럼 부탁한 말만 수정 요청으로 본다.
_POLITE = re.compile(r"\s*(?:줘|주|줄)")
_NUMBER = re.compile(r"\d+(?:\.\d+)?")
_CHANGE = re.compile(
    rf"^(?P<old>.+?)(?:을|를)\s+(?P<new>.+?)(?:으로|로)\s*(?:{_VERB.pattern}){_NOT_ASKED}",
    re.DOTALL,
)
# 앞의 요청을 바로잡으며 새 표현만 말한 경우. 예: "알약 검출 mAP 90% 이상으로"
_NEW_ONLY = re.compile(
    rf"^(?P<new>.+?)(?:으로|로)(?:\s*(?:{_VERB.pattern})\s*(?:줘|주세요)?)?[\s.!~]*$", re.DOTALL
)
# "더 쉬운 말로"처럼 새 표현이 아니라 바꾸는 방법을 설명하는 말.
_DESCRIPTION = re.compile(r"(?:말|표현|문장|느낌|문체|말투|방식|내용)$")
_QUOTES = re.compile(r"[\"'“”‘’]")


def compact(text: str) -> str:
    """띄어쓰기 차이를 무시하고 비교하도록 공백을 뺀다."""
    return "".join(text.split())


def _once(part: str, sentence: str) -> tuple[int, int] | None:
    """띄어쓰기만 다른 것까지 찾아, 한 번만 나올 때 위치를 돌려준다."""
    pattern = r"\s*".join(re.escape(char) for char in compact(part))
    found = [match.span() for match in re.finditer(pattern, sentence)] if pattern else []
    return found[0] if len(found) == 1 else None


def misses_change(old: str, new: str, content: str) -> bool:
    """보낸 문장에 새 표현이 없거나, 줄여 달라는 원래 표현이 그대로 남았는지 확인한다."""
    old, new, content = compact(old), compact(new), compact(content)
    return new not in content or (new in old and new != old and old in content)


def spoken_change(message: str, sentence: str) -> tuple[str, str, str] | None:
    """(문장에서 바꿀 부분, 새 표현, 바꾼 뒤 문장)을 찾는다. 분명하지 않으면 None이다."""
    message = message.strip()
    # 따옴표로 정해 준 표현은 메인 에이전트가 그대로 옮기고, 요청이 둘 이상이면 섞일 수 있어 다루지 않는다.
    if _QUOTES.search(message) or len(_VERB.findall(message)) > 1:
        return None
    new_only = False
    if match := _CHANGE.search(message):
        after = message[match.end() :]
        if re.search(r"[?？]", after) and not _POLITE.match(after):
            return None
        new, words = match["new"].strip(), match["old"].split()
        # "담당업무에 있는 A를"처럼 앞에 붙은 설명은 빼고 문장에 있는 가장 긴 뒷부분을 쓴다.
        parts = [" ".join(words[index:]) for index in range(len(words))]
        new_words = set(new.split())
        parts = [
            part
            for part in parts
            if compact(part) in compact(new) or new_words.intersection(part.split())
        ]
    elif match := _NEW_ONLY.search(message):
        new_only = True
        new = match["new"].strip()
        words = new.split()
        # 새 표현 가운데 저장된 문장에 이미 있는 두 낱말 이상을 바꿀 부분으로 본다.
        parts = [
            " ".join(words[start : start + size])
            for size in range(len(words) - 1, 1, -1)
            for start in range(len(words) - size + 1)
        ]
    else:
        return None
    if not new or _DESCRIPTION.search(new):
        return None
    applied = compact(new) in compact(sentence)
    for part in parts:
        # 이미 바뀐 문장에 한 번 더 넣지 않는다. 긴 표현을 줄이는 요청은 새 표현이 원래부터 들어 있다.
        if applied and compact(new) not in compact(part):
            continue
        if span := _once(part, sentence):
            start, end = span
            rest = sentence[:start] + " " + sentence[end:]
            added = set(_NUMBER.findall(new)) - set(_NUMBER.findall(part))
            if new_only and added and _NUMBER.search(rest):
                # 어느 숫자를 바꾸라는 말인지 알 수 없다. 그대로 넣으면 두 숫자가 나란히 남는다.
                return None
            return sentence[start:end], new, sentence[:start] + new + sentence[end:]
    return None
