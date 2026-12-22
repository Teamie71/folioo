/* 프로그램 설명: 로컬 데모 화면의 저장·이동 변경안 표시 검증
 * 작성자: 최진혁
 * 최초 작성일: 2026.12.22
 * 최근 수정일: 2026.12.22
 * 수정 이력: 2026.12.22 최진혁 - 저장 후 중복과 이동 위치 회귀 검증 [FO-253]
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function environment() {
  const elements = {};
  const document = {
    getElementById(id) {
      return elements[id] ||= {innerHTML: '', textContent: '', classList: {add() {}, remove() {}, toggle() {}}, appendChild() {}, querySelectorAll() {return []}, parentElement: {classList: {toggle() {}}}};
    },
  };
  const filename = path.join(__dirname, '../../../../scripts/experience_map/demo/static/app.js');
  const source = fs.readFileSync(filename, 'utf8').split('el.btnLoadActivities.addEventListener')[0];
  const ctx = vm.createContext({document, console, AbortController});
  vm.runInContext(source + '\nappendMessage=()=>{}; appendSystemMessage=()=>{}; renderSelectionBox=()=>{};', ctx);
  return {ctx, elements};
}

const bundle = {
  activity: {activity_id: '1', name: '활동'}, attachments: [],
  blocks: [
    {block_id: '10', parent_id: '1', content: '카테고리 A', kind: 'CONTENT', level: 3},
    {block_id: '11', parent_id: '1', content: '카테고리 B', kind: 'CONTENT', level: 3},
    {block_id: '20', parent_id: '10', content: '첫 블록', kind: 'CONTENT', level: 4},
    {block_id: '21', parent_id: '10', content: '둘째 블록', kind: 'CONTENT', level: 4},
  ],
};

test('저장 성공 후 저장된 내용에 기존 변경안을 중복 표시하지 않는다', () => {
  const {ctx, elements} = environment();
  const savedBundle = {...bundle, blocks: [...bundle.blocks, {block_id: '22', parent_id: '10', content: '추가됨', kind: 'CONTENT', level: 4}]};
  ctx.payload = {status: 'completed', bundle: savedBundle, commit_result: {applied: []}, draft: {version: 1, items: [{item_id: 'i1', action: 'add', parent_id: '10', content: '추가됨'}]}};
  vm.runInContext('handleTurnResult(payload)', ctx);
  assert.equal((elements['map-tree'].innerHTML.match(/추가됨/g) || []).length, 1);
  assert.equal(vm.runInContext('state.latestDraft', ctx), null);
});

function assertOrder(html, first, second) {
  const firstIndex = html.indexOf(first);
  const secondIndex = html.indexOf(second);
  assert.ok(firstIndex >= 0, `'${first}'가 렌더링되지 않았습니다.`);
  assert.ok(secondIndex >= 0, `'${second}'가 렌더링되지 않았습니다.`);
  assert.ok(firstIndex < secondIndex, `'${first}'가 '${second}'보다 앞에 있어야 합니다.`);
}

test('드라이런은 카테고리와 블록 이동을 요청한 위치에 표시한다', () => {
  const {ctx, elements} = environment();
  ctx.payload = {status: 'failed', code: 'commit_not_connected', bundle, draft: {version: 1, items: [
    {item_id: 'm1', action: 'move', target_id: '11', parent_id: '1', placement: 'first'},
    {item_id: 'm2', action: 'move', target_id: '21', parent_id: '11', placement: 'last'},
    {item_id: 'a1', action: 'add', parent_id: '11', placement: 'first', content: '새 블록'},
  ]}};
  vm.runInContext('handleTurnResult(payload)', ctx);
  const html = elements['map-tree'].innerHTML;
  assertOrder(html, '카테고리 B', '카테고리 A');
  assertOrder(html, '새 블록', '둘째 블록');
  assertOrder(html, '둘째 블록', '카테고리 A');
  assert.match(html, /diff-tag-move/);
});

test('임시 카테고리와 그 아래 이동한 블록도 미리보기 순서에 반영한다', () => {
  const {ctx, elements} = environment();
  ctx.payload = {status: 'failed', bundle, draft: {version: 1, items: [
    {item_id: 'newcat', action: 'add', parent_id: '1', placement: 'first', content: '새 카테고리'},
    {item_id: 'm1', action: 'move', target_id: '20', parent_item_id: 'newcat', placement: 'last'},
    {item_id: 'a1', action: 'add', parent_item_id: 'newcat', placement: 'first', content: '새 자식'},
  ]}};
  vm.runInContext('handleTurnResult(payload)', ctx);
  const html = elements['map-tree'].innerHTML;
  assertOrder(html, '새 카테고리', '새 자식');
  assertOrder(html, '새 자식', '첫 블록');
  assertOrder(html, '첫 블록', '카테고리 A');
});

test('기준 블록 바로 뒤로 이동하면 형제 순서가 바뀐다', () => {
  const {ctx, elements} = environment();
  ctx.payload = {status: 'failed', bundle, draft: {items: [{item_id: 'm1', action: 'move', target_id: '20', parent_id: '10', placement: 'after', after_id: '21'}]}};
  vm.runInContext('handleTurnResult(payload)', ctx);
  const html = elements['map-tree'].innerHTML;
  assertOrder(html, '둘째 블록', '첫 블록');
});

test('파일 선택은 지원 형식과 다섯 개 제한을 적용한다', () => {
  const {ctx, elements} = environment();
  vm.runInContext('globalThis.messages=[]; appendSystemMessage=(text)=>messages.push(text)', ctx);
  elements['chat-files'].files = [{name: '하나.txt', size: 5}, {name: '둘.md', size: 3}];
  vm.runInContext('selectFiles()', ctx);
  assert.equal(vm.runInContext('state.selectedFiles.length', ctx), 2);
  assert.match(elements['selected-files'].innerHTML, /하나\.txt/);
  elements['chat-files'].files = [{name: '문제.exe', size: 2}];
  vm.runInContext('selectFiles()', ctx);
  assert.equal(vm.runInContext('state.selectedFiles.length', ctx), 2);
  assert.match(ctx.messages.at(-1), /지원 형식/);
  elements['chat-files'].files = Array.from({length: 4}, (_, i) => ({name: `${i}.txt`, size: 2}));
  vm.runInContext('selectFiles()', ctx);
  assert.equal(vm.runInContext('state.selectedFiles.length', ctx), 2);
  assert.match(ctx.messages.at(-1), /최대 5개/);
});

test('일부 업로드 실패 후 재시도하면 성공한 파일은 다시 올리지 않는다', async () => {
  const {ctx} = environment();
  const calls = [];
  ctx.FormData = class { constructor() {this.values={};} append(key, value) {this.values[key]=value;} };
  let failSecond = true;
  ctx.fetch = async (_url, options) => {
    const name = options.body.values.file.name;
    calls.push(name);
    if (name === '두번째.txt' && failSecond) return {ok: false, json: async () => ({detail: '실패'})};
    return {ok: true, json: async () => ({attachment_id: name})};
  };
  vm.runInContext(`state.userId='98'; state.selectedFiles=[{file:{name:'첫번째.txt'}},{file:{name:'두번째.txt'}}];`, ctx);
  await assert.rejects(vm.runInContext('uploadSelectedFiles()', ctx), /실패/);
  failSecond = false;
  const ids = await vm.runInContext('uploadSelectedFiles()', ctx);
  assert.deepEqual(Array.from(ids), ['첫번째.txt', '두번째.txt']);
  assert.deepEqual(calls, ['첫번째.txt', '두번째.txt', '두번째.txt']);
});

test('메시지 없이 파일만 보내도 첨부 ID가 채팅 요청에 들어간다', async () => {
  const {ctx, elements} = environment();
  vm.runInContext(`
    state.bundle={}; state.userId='98'; state.activityId='3222';
    state.selectedFiles=[{file:{name:'test.txt'}, uploaded:{attachment_id:'file-id'}}];
    globalThis.sent=null;
    uploadSelectedFiles=async()=>['file-id'];
    consumeSSE=async (_url, body)=>{sent=body;return true;};
  `, ctx);
  elements['chat-input'].value = '';
  elements['allow-commit'].checked = false;
  await vm.runInContext('sendChat({preventDefault(){}})', ctx);
  assert.equal(ctx.sent.user_message, null);
  assert.deepEqual(Array.from(ctx.sent.attachment_ids), ['file-id']);
  assert.equal(vm.runInContext('state.selectedFiles.length', ctx), 0);
});
