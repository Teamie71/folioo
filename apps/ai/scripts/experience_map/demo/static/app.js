/* global document */
/*
 * 프로그램 설명: 경험정리 에이전트 로컬 Dev 데모 화면 동작(활동 트리·변경안 Diff·채팅·선택)
 *
 * 작성자: 최진혁
 * 최초 작성일: 2026.12.22
 * 최근 수정일: 2026.12.22
 *
 * ## 수정 이력
 *
 * | 날짜 | 수정자 | 수정 내용 |
 * | --- | --- | --- |
 * | 2026.12.22 | 최진혁 | 2단 데모 화면·SSE 채팅·경험 선택·변경안 Diff 구현 [FO-253] |
 * | 2026.12.22 | 최진혁 | 기본 카테고리는 빈 칸 안내 대신 분류 이름으로 표시 [FO-253] |
 * | 2026.12.22 | 최진혁 | 저장된 변경안 중복 표시 방지와 이동 위치 미리보기 [FO-253] |
 */

const SECTION_LABELS = {
  DETAIL: "상세정보",
  ACHIEVEMENT: "주요성과",
  TASK: "담당업무",
  PROBLEM_SOLVING: "문제해결",
  LEARNING: "배운 점",
};

const state = {
  userId: "",
  activityId: "",
  bundle: null,
  latestDraft: null,
  showDiff: true,
  activityLoadSeq: 0,
  running: false,
  activeRequestId: null,
  pendingSelection: null,
  abortController: null,
  selectedFiles: [],
  uploadAvailable: false,
  createAvailable: false,
};

const el = {
  devBadge: document.getElementById("dev-badge"),
  userId: document.getElementById("user-id"),
  activitySelect: document.getElementById("activity-select"),
  activityId: document.getElementById("activity-id"),
  allowCommit: document.getElementById("allow-commit"),
  commitLabel: document.getElementById("commit-label"),
  btnLoadActivities: document.getElementById("btn-load-activities"),
  newActivityName: document.getElementById("new-activity-name"),
  btnCreateActivity: document.getElementById("btn-create-activity"),
  btnLoad: document.getElementById("btn-load"),
  btnRefresh: document.getElementById("btn-refresh"),
  btnToggleDiff: document.getElementById("btn-toggle-diff"),
  activityTitle: document.getElementById("activity-title"),
  activityMeta: document.getElementById("activity-meta"),
  draftBanner: document.getElementById("draft-banner"),
  mapTree: document.getElementById("map-tree"),
  attachmentCount: document.getElementById("attachment-count"),
  attachmentList: document.getElementById("attachment-list"),
  sessionMeta: document.getElementById("session-meta"),
  runStatus: document.getElementById("run-status"),
  chatLog: document.getElementById("chat-log"),
  progressBar: document.getElementById("progress-bar"),
  selectionBox: document.getElementById("selection-box"),
  chatForm: document.getElementById("chat-form"),
  chatInput: document.getElementById("chat-input"),
  chatFiles: document.getElementById("chat-files"),
  selectedFiles: document.getElementById("selected-files"),
  fileHelp: document.getElementById("file-help"),
  btnSend: document.getElementById("btn-send"),
  btnCancel: document.getElementById("btn-cancel"),
};

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function setStatus(text, tone = "muted") {
  el.runStatus.textContent = text;
  el.runStatus.className = `chip chip-${tone}`;
}

function setRunning(running) {
  state.running = running;
  el.chatInput.disabled = running || !state.bundle;
  el.btnSend.disabled = running || !state.bundle;
  el.chatFiles.disabled = running || !state.bundle || !state.uploadAvailable;
  el.userId.disabled = running;
  el.activityId.disabled = running;
  el.activitySelect.disabled = running;
  el.btnLoad.disabled = running;
  el.btnRefresh.disabled = running;
  el.btnLoadActivities.disabled = running;
  el.btnCreateActivity.disabled = running || !state.createAvailable;
  el.btnCancel.classList.toggle("hidden", !running && !state.pendingSelection);
}

async function init() {
  try {
    const res = await fetch("/api/config");
    const cfg = await res.json();
    state.uploadAvailable = Boolean(cfg.upload_available);
    if (!state.uploadAvailable) el.fileHelp.textContent = "파일 첨부에 로그인 토큰과 메인 서버 설정이 필요합니다.";
    state.createAvailable = Boolean(cfg.create_available);
    el.btnCreateActivity.disabled = !state.createAvailable;
    if (!cfg.create_available) el.btnCreateActivity.title = "활동 생성용 로그인 토큰 설정이 필요합니다.";
    if (cfg.developer) {
      el.devBadge.textContent = `dev:${cfg.developer}`;
      el.devBadge.classList.remove("hidden");
    }
    if (!cfg.commit_available) {
      el.allowCommit.disabled = true;
      el.commitLabel.textContent = "드라이런 (메인서버 미설정)";
    }
    if (cfg.default_user_id) {
      el.userId.value = cfg.default_user_id;
      await loadActivityList();
    }
    if (cfg.default_activity_id) {
      el.activityId.value = cfg.default_activity_id;
      el.activitySelect.value = cfg.default_activity_id;
    }
    if (cfg.default_user_id && cfg.default_activity_id) {
      await loadActivity();
    }
  } catch (err) {
    appendSystemMessage(`초기 설정 조회 실패: ${err.message}`);
  }
}

async function loadActivityList() {
  const uid = el.userId.value.trim();
  if (!uid) return;
  const res = await fetch(`/api/activities?user_id=${encodeURIComponent(uid)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    appendSystemMessage(`활동 목록 조회 실패: ${err.detail}`);
    return;
  }
  const { activities } = await res.json();
  el.activitySelect.innerHTML = '<option value="">활동 선택</option>';
  for (const act of activities) {
    const opt = document.createElement("option");
    opt.value = act.activity_id;
    opt.textContent = `[${act.activity_id}] ${act.name} (v${act.activity_version})`;
    el.activitySelect.appendChild(opt);
  }
  if (el.activityId.value.trim()) {
    el.activitySelect.value = el.activityId.value.trim();
  }
}

async function createActivity() {
  const uid = el.userId.value.trim();
  const name = el.newActivityName.value.trim();
  if (!uid || !name) {
    appendSystemMessage("User ID와 새 활동 이름을 입력해주세요.");
    return;
  }
  el.btnCreateActivity.disabled = true;
  try {
    const res = await fetch("/api/activities", {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({user_id: uid, name}),
    });
    const data = await res.json();
    if (!res.ok) {
      appendSystemMessage(`활동 생성 실패: ${data.detail || res.statusText}`);
      return;
    }
    el.newActivityName.value = "";
    el.activityId.value = data.activity_id;
    await loadActivityList();
    await loadActivity();
    appendSystemMessage(`활동 '${name}'을 만들었습니다.`);
  } catch {
    appendSystemMessage("생성 결과를 확인하지 못했습니다. 다시 만들기 전에 활동 목록을 확인해주세요.");
  } finally {
    el.btnCreateActivity.disabled = false;
  }
}

async function loadActivity() {
  const uid = el.userId.value.trim();
  const aid = el.activityId.value.trim() || el.activitySelect.value.trim();
  if (!uid || !aid) {
    appendSystemMessage("User ID와 Activity ID를 모두 입력해주세요.");
    return;
  }
  const loadSeq = ++state.activityLoadSeq;
  el.activityId.value = aid;
  setStatus("불러오는 중...", "warn");
  const res = await fetch(
    `/api/activity?user_id=${encodeURIComponent(uid)}&activity_id=${encodeURIComponent(aid)}`
  );
  if (loadSeq !== state.activityLoadSeq) return;
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    if (loadSeq !== state.activityLoadSeq) return;
    setStatus("오류", "err");
    appendSystemMessage(`활동 조회 실패: ${err.detail}`);
    return;
  }
  const bundle = await res.json();
  if (loadSeq !== state.activityLoadSeq) return;
  if (state.userId !== uid || state.activityId !== aid) {
    state.selectedFiles = [];
    renderSelectedFiles();
  }
  state.userId = uid;
  state.activityId = aid;
  state.bundle = bundle;
  state.latestDraft = null;
  state.pendingSelection = bundle.pending_selection || null;

  renderBundle();
  renderChatHistory(bundle.messages || []);
  renderSelectionBox();
  setRunning(false);
  setStatus(state.pendingSelection ? "선택 대기" : "준비됨", state.pendingSelection ? "warn" : "ok");
}

function indexDraft(draft) {
  const items = draft?.items || [];
  const byTarget = new Map();
  for (const item of items) {
    if (item.target_id) {
      const list = byTarget.get(item.target_id) || [];
      list.push(item);
      byTarget.set(item.target_id, list);
    }
  }
  return { items, byTarget };
}

// 저장된 트리의 복사본에 변경안의 추가·이동을 순서대로 적용한다.
function previewChildren(blocks, draftInfo) {
  const children = new Map();
  const nodes = new Map();
  const parentOf = new Map();
  const idKey = (id) => `id:${id}`;
  const itemKey = (id) => `item:${id}`;
  const list = (key) => {
    if (!children.has(key)) children.set(key, []);
    return children.get(key);
  };
  for (const block of blocks) {
    const key = idKey(block.block_id);
    const parent = idKey(block.parent_id);
    nodes.set(key, block);
    parentOf.set(key, parent);
    list(parent).push(key);
  }
  for (const item of draftInfo?.items || []) {
    if (item.action !== "add" && item.action !== "move") continue;
    const key = item.action === "add" ? itemKey(item.item_id) : idKey(item.target_id);
    const parent = item.parent_id ? idKey(item.parent_id) : itemKey(item.parent_item_id);
    if (item.action === "add") nodes.set(key, { ...item, _draftItem: true });
    if (!nodes.has(key)) continue;
    const oldParent = parentOf.get(key);
    if (oldParent) {
      const old = list(oldParent);
      const index = old.indexOf(key);
      if (index >= 0) old.splice(index, 1);
    }
    const siblings = list(parent);
    const after = item.after_id ? siblings.indexOf(idKey(item.after_id)) : -1;
    const index = item.placement === "first" ? 0 : after >= 0 ? after + 1 : siblings.length;
    siblings.splice(index, 0, key);
    parentOf.set(key, parent);
  }
  return { children, nodes, idKey, itemKey };
}

function renderChildren(tree, parentKey, draftInfo, level) {
  return (tree.children.get(parentKey) || []).map((key) => {
    const node = tree.nodes.get(key);
    if (node._draftItem) {
      return level === 3 ? renderAddedCategory(node, tree, draftInfo) : renderAddedBlock(node, tree, draftInfo, level);
    }
    return level === 3 ? renderCategory(node, tree, draftInfo) : renderBlock(node, tree, draftInfo, level);
  }).join("");
}

function renderBundle() {
  const b = state.bundle;
  if (!b) return;
  const act = b.activity;
  const draftInfo = state.showDiff && state.latestDraft ? indexDraft(state.latestDraft) : null;

  // 활동명 수정 Diff 확인
  const actEdits = draftInfo ? draftInfo.byTarget.get(act.activity_id) || [] : [];
  const renameEdit = actEdits.find((i) => i.action === "update" && i.content);
  if (renameEdit) {
    el.activityTitle.innerHTML = `<span class="diff-old">${esc(act.name)}</span><span class="diff-new">→ ${esc(renameEdit.content)}</span>`;
  } else {
    el.activityTitle.textContent = act.name || "(이름 없음)";
  }

  el.activityMeta.innerHTML = `
    <span class="chip chip-muted">activity_id: ${esc(act.activity_id)}</span>
    <span class="chip chip-muted">activity_v${esc(act.activity_version)}</span>
    <span class="chip chip-muted">map_v${esc(act.map_version)}</span>
  `;
  el.sessionMeta.innerHTML = b.session_id
    ? `<span class="chip chip-muted">session: ${esc(b.session_id.slice(0, 8))}…</span>`
    : `<span class="chip chip-muted">새 세션</span>`;

  // Draft 배너
  if (state.latestDraft && state.latestDraft.items?.length) {
    const errs = state.latestDraft.validation_errors?.length || 0;
    el.draftBanner.innerHTML = `
      <span><strong>변경안(Draft v${esc(state.latestDraft.version)})</strong>: ${state.latestDraft.items.length}건${errs ? ` · 검증 오류 ${errs}건` : ""}</span>
      <span>+ 추가(초록) · ~ 수정(노랑) · - 삭제(빨강) · ⇄ 이동(파랑)</span>
    `;
    el.draftBanner.classList.remove("hidden");
    el.btnToggleDiff.classList.remove("hidden");
    el.btnToggleDiff.textContent = state.showDiff ? "Diff 숨기기" : "Diff 보기";
  } else {
    el.draftBanner.classList.add("hidden");
    el.btnToggleDiff.classList.add("hidden");
  }

  // 변경안이 보일 때는 변경 후 부모와 형제 순서로 미리 보여준다.
  const tree = previewChildren(b.blocks || [], draftInfo);
  const html = renderChildren(tree, tree.idKey(act.activity_id), draftInfo, 3);
  el.mapTree.innerHTML = html || '<div class="empty-state">등록된 카테고리가 없습니다.</div>';

  // 첨부파일 목록
  const files = b.attachments || [];
  el.attachmentCount.textContent = String(files.length);
  el.attachmentList.innerHTML = files.length
    ? files
        .map(
          (f) => `
        <li>
          <span>${esc(f.filename)} <small style="color:var(--muted)">(${esc(f.content_type)})</small></span>
          <span class="chip ${f.readable ? "chip-ok" : "chip-err"}">${f.readable ? "읽기 가능" : esc(f.status)}</span>
        </li>`
        )
        .join("")
    : '<li style="color:var(--muted)">첨부된 파일이 없습니다.</li>';
}

// 기본 카테고리는 내용이 비어 있어 placeholder가 빈 칸 안내 문구이므로 분류 이름을 쓴다.
function categoryName(cat) {
  const section = cat.kind.startsWith("SECTION_") ? SECTION_LABELS[cat.kind.slice(8)] : null;
  return section || cat.content || cat.placeholder || cat.kind;
}

function renderCategory(cat, tree, draftInfo) {
  const edits = draftInfo ? draftInfo.byTarget.get(cat.block_id) || [] : [];
  const isDeleted = edits.some((i) => i.action === "delete");
  const updateItem = edits.find((i) => i.action === "update");
  const moveItem = edits.find((i) => i.action === "move");
  const cls = isDeleted ? "diff-delete" : updateItem ? "diff-update" : moveItem ? "diff-move" : "";
  const titleHtml = updateItem
    ? `<span class="diff-old">${esc(cat.content)}</span> <span class="diff-new">${esc(updateItem.content)}</span>`
    : esc(categoryName(cat));
  const tag = isDeleted
    ? '<span class="diff-tag diff-tag-delete">- 삭제</span>'
    : updateItem
      ? '<span class="diff-tag diff-tag-update">~ 수정</span>'
      : moveItem ? '<span class="diff-tag diff-tag-move">⇄ 이동</span>' : "";

  const bodyHtml = renderChildren(tree, tree.idKey(cat.block_id), draftInfo, 4);

  return `
    <div class="category-card ${cls}">
      <div class="category-head">
        <span>${titleHtml} ${tag}</span>
        <span class="block-id">#${esc(cat.block_id)} · ${esc(cat.kind)}</span>
      </div>
      <div class="category-body">
        ${bodyHtml || '<div class="block-placeholder">내용 없음</div>'}
      </div>
    </div>
  `;
}

function renderAddedCategory(item, tree, draftInfo) {
  const label = item.content || SECTION_LABELS[item.section_kind] || item.section_kind || "새 카테고리";
  const childHtml = renderChildren(tree, tree.itemKey(item.item_id), draftInfo, 4);
  return `
    <div class="category-card diff-add">
      <div class="category-head">
        <span>${esc(label)} <span class="diff-tag diff-tag-add">+ 새 카테고리</span></span>
        <span class="block-id">${esc(item.item_id)}</span>
      </div>
      <div class="category-body">
        ${childHtml || '<div class="block-placeholder">빈 카테고리</div>'}
      </div>
    </div>
  `;
}

function renderBlock(block, tree, draftInfo, level) {
  const edits = draftInfo ? draftInfo.byTarget.get(block.block_id) || [] : [];
  const delItem = edits.find((i) => i.action === "delete");
  const updItem = edits.find((i) => i.action === "update");
  const movItem = edits.find((i) => i.action === "move");

  let diffClass = "";
  let tags = "";
  if (delItem) {
    diffClass = "diff-delete";
    tags += '<span class="diff-tag diff-tag-delete">- 삭제</span>';
  }
  if (updItem) {
    diffClass = diffClass || "diff-update";
    tags += '<span class="diff-tag diff-tag-update">~ 수정</span>';
  }
  if (movItem) {
    diffClass = diffClass || "diff-move";
    const dest = movItem.parent_id ? `#${movItem.parent_id}` : movItem.parent_item_id;
    tags += `<span class="diff-tag diff-tag-move">⇄ 이동 → ${esc(dest)}</span>`;
  }

  let contentHtml;
  if (updItem) {
    contentHtml = `
      <span class="diff-old">${esc(block.content || "(비어 있음)")}</span>
      <span class="diff-new">${esc(updItem.content || "(비어 있음)")}</span>
    `;
  } else if (block.content) {
    contentHtml = `<div class="block-text">${esc(block.content)}</div>`;
  } else {
    contentHtml = `<div class="block-placeholder">${esc(block.placeholder || "(비어 있음)")}</div>`;
  }

  const childHtml = renderChildren(tree, tree.idKey(block.block_id), draftInfo, level + 1);
  const childrenHtml = childHtml ? `<div class="block-children">${childHtml}</div>` : "";

  return `
    <div class="block-node ${diffClass}">
      <div class="block-head">
        <span class="block-id">#${esc(block.block_id)}</span>
        <span>L${esc(level)} · ${esc(block.kind)}</span>
        ${tags}
      </div>
      ${contentHtml}
      ${childrenHtml}
    </div>
  `;
}

function renderAddedBlock(item, tree, draftInfo, level) {
  const childHtml = renderChildren(tree, tree.itemKey(item.item_id), draftInfo, level + 1);
  const childrenHtml = childHtml ? `<div class="block-children">${childHtml}</div>` : "";
  return `
    <div class="block-node diff-add">
      <div class="block-head">
        <span class="block-id">${esc(item.item_id)}</span>
        <span class="diff-tag diff-tag-add">+ 추가</span>
        ${item.slot_id ? `<span>slot: ${esc(item.slot_id)}</span>` : ""}
      </div>
      <div>${esc(item.content || "(빈 슬롯)")}</div>
      ${childrenHtml}
    </div>
  `;
}

function renderChatHistory(messages) {
  el.chatLog.innerHTML = "";
  if (!messages.length) {
    el.chatLog.innerHTML = '<div class="empty-state">아직 대화 기록이 없습니다. 아래에서 메시지를 보내보세요.</div>';
    return;
  }
  for (const m of messages) {
    if (m.user_message) {
      appendMessage("user", m.user_message);
    }
    const aiText = (m.ai_responses || []).join("\n\n");
    if (aiText) {
      const meta = m.selection_result
        ? { selection_result: m.selection_result, status: m.status }
        : null;
      appendMessage("ai", aiText, meta);
    } else if (m.status === "failed") {
      appendSystemMessage(`이전 요청 실패 (request: ${m.request_id})`);
    }
  }
  el.chatLog.scrollTop = el.chatLog.scrollHeight;
}

function appendMessage(role, text, debugObj = null) {
  const empty = el.chatLog.querySelector(".empty-state");
  if (empty) empty.remove();

  const div = document.createElement("div");
  div.className = `msg msg-${role}`;
  const content = document.createElement("div");
  content.textContent = text;
  div.appendChild(content);

  if (debugObj) {
    const details = document.createElement("details");
    details.className = "debug-panel";
    const summary = document.createElement("summary");
    const toolCount = debugObj.tool_calls ?? debugObj.tool_messages?.length ?? 0;
    const draftCount = debugObj.draft?.items?.length ?? 0;
    const statusLabel = debugObj.status ? `status=${debugObj.status}` : "상세";
    const codeLabel = debugObj.code ? ` · code=${debugObj.code}` : "";
    summary.textContent = `디버그 (${statusLabel}${codeLabel} · 도구 ${toolCount}회 · 변경안 ${draftCount}건)`;
    details.appendChild(summary);

    const pre = document.createElement("pre");
    pre.className = "debug-pre";
    pre.textContent = JSON.stringify(debugObj, null, 2);
    details.appendChild(pre);
    div.appendChild(details);
  }

  el.chatLog.appendChild(div);
  el.chatLog.scrollTop = el.chatLog.scrollHeight;
}

function appendSystemMessage(text) {
  const div = document.createElement("div");
  div.className = "msg msg-system";
  div.textContent = text;
  el.chatLog.appendChild(div);
  el.chatLog.scrollTop = el.chatLog.scrollHeight;
}

function renderSelectionBox() {
  const ev = state.pendingSelection;
  if (!ev) {
    el.selectionBox.classList.add("hidden");
    el.selectionBox.innerHTML = "";
    return;
  }
  const noticesHtml = (ev.notices || [])
    .map((n) => `<div style="font-size:12px;color:var(--upd-text);margin-bottom:6px">${esc(n)}</div>`)
    .join("");
  const optionsHtml = (ev.candidates || [])
    .map(
      (c) => `
      <label class="selection-item">
        <input type="checkbox" name="sel-candidate" value="${esc(c.candidate_id)}" checked />
        <div>
          <strong>${esc(c.candidate_id)}</strong>
          <div>${esc(c.summary)}</div>
        </div>
      </label>`
    )
    .join("");
  el.selectionBox.innerHTML = `
    <h3>정리할 경험을 선택해 주세요 (${esc(ev.activity_name)})</h3>
    ${noticesHtml}
    ${optionsHtml}
    <div class="selection-actions">
      <button id="btn-submit-selection" type="button" class="btn btn-primary">선택 제출</button>
      <button id="btn-toggle-selection" type="button" class="btn btn-secondary">전체 해제</button>
      <button id="btn-cancel-selection" type="button" class="btn btn-secondary">선택 취소</button>
    </div>
  `;
  el.selectionBox.classList.remove("hidden");
  document.getElementById("btn-submit-selection").onclick = submitSelection;
  const toggleBtn = document.getElementById("btn-toggle-selection");
  if (toggleBtn) {
    toggleBtn.onclick = () => {
      const boxes = Array.from(el.selectionBox.querySelectorAll('input[name="sel-candidate"]'));
      const allChecked = boxes.length > 0 && boxes.every((box) => box.checked);
      boxes.forEach((box) => {
        box.checked = !allChecked;
      });
      toggleBtn.textContent = allChecked ? "전체 선택" : "전체 해제";
    };
  }
  document.getElementById("btn-cancel-selection").onclick = () => cancelActive(ev.request_id);
}

async function consumeSSE(url, body, controller = null) {
  state.abortController = controller || new AbortController();
  const steps = new Map();
  let accepted = false;
  el.progressBar.innerHTML = "";
  el.progressBar.classList.remove("hidden");

  const renderProgress = () => {
    el.progressBar.innerHTML = Array.from(steps.values())
      .map((info) => {
        const icon = info.status === "completed" ? "✓" : info.status === "failed" ? "✕" : "…";
        return `<span class="chip chip-muted">${icon} ${esc(info.phrase)}</span>`;
      })
      .join("");
  };

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: state.abortController.signal,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      appendSystemMessage(`요청 실패: ${err.detail}`);
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop() || "";
      for (const part of parts) {
        const line = part.trim();
        if (!line.startsWith("data:")) continue;
        const payload = JSON.parse(line.slice(5).trim());
        if (payload.event === "started") {
          accepted = true;
          state.activeRequestId = payload.request_id;
        } else if (payload.event === "progress") {
          steps.set(payload.step, { status: payload.status, phrase: payload.phrase });
          renderProgress();
        } else if (payload.event === "error") {
          appendSystemMessage(payload.message || "오류가 발생했습니다.");
        } else if (payload.event === "result") {
          handleTurnResult(payload);
        }
      }
    }
  } catch (err) {
    if (err.name !== "AbortError") {
      appendSystemMessage(`통신 오류: ${err.message}`);
    }
  } finally {
    state.abortController = null;
    state.activeRequestId = null;
    el.progressBar.classList.add("hidden");
  }
  return accepted;
}

function renderSelectedFiles() {
  el.selectedFiles.innerHTML = state.selectedFiles.map((item, index) =>
    `<li>${esc(item.file.name)} <button type="button" data-remove-file="${index}">제거</button></li>`
  ).join("");
  for (const button of el.selectedFiles.querySelectorAll("[data-remove-file]")) {
    button.onclick = () => {
      if (state.running) return;
      state.selectedFiles.splice(Number(button.dataset.removeFile), 1);
      renderSelectedFiles();
    };
  }
}

function selectFiles() {
  const files = Array.from(el.chatFiles.files || []);
  el.chatFiles.value = "";
  if (state.selectedFiles.length + files.length > 5) {
    appendSystemMessage("파일은 최대 5개까지 선택할 수 있습니다.");
    return;
  }
  const allowed = /\.(pdf|png|jpe?g|docx|pptx|txt|md)$/i;
  if (files.some((file) => !allowed.test(file.name) || file.size < 1 || file.size > 100 * 1024 * 1024)) {
    appendSystemMessage("지원 형식의 빈 파일이 아닌 100MB 이하 파일만 선택할 수 있습니다.");
    return;
  }
  state.selectedFiles.push(...files.map((file) => ({file, uploaded: null})));
  renderSelectedFiles();
}

async function uploadSelectedFiles(signal = undefined) {
  for (const item of state.selectedFiles) {
    if (item.uploaded) continue;
    const form = new FormData();
    form.append("user_id", state.userId);
    form.append("file", item.file);
    const response = await fetch("/api/attachments", {
      method: "POST",
      body: form,
      ...(signal ? { signal } : {}),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "파일 업로드에 실패했습니다.");
    item.uploaded = data;
  }
  return state.selectedFiles.map((item) => item.uploaded.attachment_id);
}

function handleTurnResult(payload) {
  if (payload.bundle) {
    state.bundle = payload.bundle;
  }
  // 저장 성공 후에는 이미 반영된 트리 위에 같은 변경안을 다시 그리지 않는다.
  state.latestDraft = payload.commit_result ? null : (payload.draft || null);
  if (payload.commit_result && !payload.bundle) {
    appendSystemMessage("저장 결과는 확인했지만 최신 맵을 불러오지 못했습니다. 새로고침해 주세요.");
  }
  state.pendingSelection = payload.selection_event ?? payload.bundle?.pending_selection ?? null;

  const responses = payload.final_responses || [];
  let text = responses.join("\n\n");
  if (!text) {
    if (payload.code === "commit_not_connected" && payload.draft?.items?.length) {
      text = `[드라이런] 변경안 ${payload.draft.items.length}건을 생성했습니다. 왼쪽 경험맵 트리에서 Diff를 확인하세요.`;
    } else if (payload.status === "awaiting_input") {
      text = "정리할 경험을 아래 카드에서 선택해 주세요.";
    } else {
      text = `상태: ${payload.status}${payload.code ? ` (${payload.code})` : ""}`;
    }
  }

  const debugInfo = {
    status: payload.status,
    phase: payload.phase,
    code: payload.code,
    detail: payload.detail,
    model_calls: payload.model_calls,
    tool_calls: payload.tool_calls,
    draft: payload.draft,
    commit_result: payload.commit_result,
    sources: payload.sources,
    tool_messages: payload.tool_messages,
  };
  appendMessage("ai", text, debugInfo);
  renderBundle();
  renderSelectionBox();

  if (payload.status === "completed") {
    setStatus("완료", "ok");
  } else if (payload.status === "awaiting_input") {
    setStatus("선택 대기", "warn");
  } else if (payload.code === "commit_not_connected") {
    setStatus("드라이런 완료", "warn");
  } else {
    setStatus(payload.code || payload.status, "err");
  }
}

async function sendChat(evt) {
  evt.preventDefault();
  if (state.running || !state.bundle) return;
  const text = el.chatInput.value.trim();
  if (!text && !state.selectedFiles.length) return;

  const controller = new AbortController();
  state.abortController = controller;
  setRunning(true);
  try {
    setStatus(state.selectedFiles.length ? "파일 업로드 중..." : "실행 중...", "warn");
    const attachmentIds = await uploadSelectedFiles(controller.signal);
    if (controller.signal.aborted) return;
    const label = state.selectedFiles.map((item) => item.file.name).join(", ");
    appendMessage("user", [text, label ? `[첨부: ${label}]` : ""].filter(Boolean).join("\n"));
    setStatus("실행 중...", "warn");
    const accepted = await consumeSSE(
      "/api/chat",
      {
        user_id: state.userId,
        activity_id: state.activityId,
        user_message: text || null,
        attachment_ids: attachmentIds,
        allow_commit: el.allowCommit.checked,
      },
      controller
    );
    if (accepted) {
      el.chatInput.value = "";
      state.selectedFiles = [];
      renderSelectedFiles();
    }
  } catch (err) {
    if (err?.name === "AbortError" || controller.signal.aborted) {
      setStatus("중단됨", "muted");
      appendSystemMessage("전송을 중단했습니다.");
      return;
    }
    setStatus("첨부 실패", "err");
    appendSystemMessage(`파일을 보내지 못했습니다: ${err.message}`);
  } finally {
    if (state.abortController === controller) {
      state.abortController = null;
    }
    setRunning(false);
  }
}

async function submitSelection() {
  const ev = state.pendingSelection;
  if (!ev || state.running) return;
  const checked = Array.from(
    el.selectionBox.querySelectorAll('input[name="sel-candidate"]:checked')
  ).map((input) => input.value);
  if (!checked.length) {
    appendSystemMessage("최소 1개 이상의 경험을 선택해 주세요.");
    return;
  }
  setRunning(true);
  setStatus("선택 반영 중...", "warn");
  await consumeSSE("/api/selection", {
    user_id: state.userId,
    activity_id: state.activityId,
    request_id: ev.request_id,
    selection_id: ev.selection_id,
    candidate_ids: checked,
    allow_commit: el.allowCommit.checked,
  });
  setRunning(false);
}

async function cancelActive(explicitRequestId = null) {
  if (!state.userId) return;
  const reqId = explicitRequestId || state.activeRequestId || state.pendingSelection?.request_id;
  if (state.abortController) {
    state.abortController.abort();
  }
  if (!reqId) {
    setRunning(false);
    setStatus("중단됨", "muted");
    appendSystemMessage("전송을 중단했습니다.");
    return;
  }
  const response = await fetch("/api/cancel", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: state.userId, request_id: reqId }),
  });
  if (!response.ok) {
    setStatus("중단 요청 실패", "err");
    appendSystemMessage("중단 요청을 확인하지 못했습니다. 활동을 새로고침해 상태를 확인해 주세요.");
    return;
  }
  const result = await response.json();
  state.pendingSelection = null;
  renderSelectionBox();
  setRunning(false);
  if (result.stop_requested || result.closed_waiting) {
    setStatus("중단 요청됨", "muted");
    appendSystemMessage("중단을 요청했습니다. 저장 중이었다면 잠시 후 저장 결과를 확인해 주세요.");
  } else {
    setStatus("상태 확인 필요", "warn");
    appendSystemMessage("이미 끝났거나 중단 요청을 확인하지 못했습니다. 활동을 새로고침해 주세요.");
  }
}

el.btnLoadActivities.addEventListener("click", loadActivityList);
el.chatFiles.addEventListener("change", selectFiles);
el.btnCreateActivity.addEventListener("click", createActivity);
el.btnLoad.addEventListener("click", loadActivity);
el.btnRefresh.addEventListener("click", loadActivity);
el.activitySelect.addEventListener("change", () => {
  if (el.activitySelect.value) {
    el.activityId.value = el.activitySelect.value;
    loadActivity();
  }
});
el.btnToggleDiff.addEventListener("click", () => {
  state.showDiff = !state.showDiff;
  renderBundle();
});
el.allowCommit.addEventListener("change", () => {
  const on = el.allowCommit.checked;
  el.commitLabel.textContent = on ? "실제 저장 (commit ON)" : "드라이런 (미저장)";
  el.allowCommit.parentElement.classList.toggle("commit-on", on);
});
el.chatForm.addEventListener("submit", sendChat);
el.btnCancel.addEventListener("click", () => cancelActive());
el.chatInput.addEventListener("keydown", (evt) => {
  if (evt.key === "Enter" && !evt.shiftKey && !evt.isComposing) {
    evt.preventDefault();
    el.chatForm.requestSubmit();
  }
});

init();
