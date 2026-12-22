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
  const filename = path.join(__dirname, '../../../scripts/experience_map/demo/static/app.js');
  const source = fs.readFileSync(filename, 'utf8').split('el.btnLoadActivities.addEventListener')[0];
  const ctx = vm.createContext({document, console});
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

test('드라이런은 카테고리와 블록 이동을 요청한 위치에 표시한다', () => {
  const {ctx, elements} = environment();
  ctx.payload = {status: 'failed', code: 'commit_not_connected', bundle, draft: {version: 1, items: [
    {item_id: 'm1', action: 'move', target_id: '11', parent_id: '1', placement: 'first'},
    {item_id: 'm2', action: 'move', target_id: '21', parent_id: '11', placement: 'last'},
    {item_id: 'a1', action: 'add', parent_id: '11', placement: 'first', content: '새 블록'},
  ]}};
  vm.runInContext('handleTurnResult(payload)', ctx);
  const html = elements['map-tree'].innerHTML;
  assert.ok(html.indexOf('카테고리 B') < html.indexOf('카테고리 A'));
  assert.ok(html.indexOf('새 블록') < html.indexOf('둘째 블록'));
  assert.ok(html.indexOf('둘째 블록') < html.indexOf('카테고리 A'));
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
  assert.ok(html.indexOf('새 카테고리') < html.indexOf('새 자식'));
  assert.ok(html.indexOf('새 자식') < html.indexOf('첫 블록'));
  assert.ok(html.indexOf('첫 블록') < html.indexOf('카테고리 A'));
});

test('기준 블록 바로 뒤로 이동하면 형제 순서가 바뀐다', () => {
  const {ctx, elements} = environment();
  ctx.payload = {status: 'failed', bundle, draft: {items: [{item_id: 'm1', action: 'move', target_id: '20', parent_id: '10', placement: 'after', after_id: '21'}]}};
  vm.runInContext('handleTurnResult(payload)', ctx);
  const html = elements['map-tree'].innerHTML;
  assert.ok(html.indexOf('둘째 블록') < html.indexOf('첫 블록'));
});
