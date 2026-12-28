/**
 * IconButton (BUD: @bud-design/ui)
 * `icon`과 `aria-label` 또는 `aria-labelledby`가 필수다. 기본 `type`은 `button`이다.
 * `size`: 's' | 'm'(기본) | 'hug'. `surface`: 'transparent'(기본) | 'filled' | 'outline'.
 * `tone`: 'strong' | 'muted' (`surface="transparent"` 전용. 기본 s='strong', m='muted').
 * `hoverTone`: S · Transparent · Muted에서 'strong'을 선택하면 Hover 아이콘이 강해진다.
 * 생략하면 기존 Hover 색(`color.icon.defaultHover`)을 사용한다.
 * `preset`: 'compactOutline' | 'send'. 지정하면 `size`와 `surface`를 대신한다.
 * `disabled`는 화면에서 결정한다. Hover·Focus visible·Press는 입력에 따라 적용한다.
 *
 * @example
 * ```tsx
 * <IconButton size="s" icon={<CloseIcon />} aria-label="닫기" onClick={close} />
 * <IconButton size="s" tone="muted" hoverTone="strong" icon={<CopyIcon />} aria-label="복사" onClick={copy} />
 * <IconButton size="s" surface="filled" icon={<CloseIcon />} aria-label="파일 삭제" onClick={requestRemove} />
 * <IconButton preset="compactOutline" icon={<UndoIcon />} aria-label="실행 취소" disabled={!canUndo} onClick={undo} />
 * <IconButton icon={<SidebarPanelIcon />} aria-label={sidebarLabel} aria-expanded={sidebarOpen} onClick={toggleSidebar} />
 * <IconButton icon={<ExperienceListIcon />} aria-label={listLabel} aria-expanded={listOpen} onClick={toggleList} />
 * {hasPrevious && <IconButton size="hug" icon={<CircularPreviousIcon />} aria-label="이전 활동" onClick={goPrevious} />}
 * <IconButton preset="send" type="submit" icon={<ChatSendArrowIcon />} aria-label="전송" disabled={!canSend} />
 * ```
 * 제거 확인과 노출 조건, 미리보기의 경계, 전송 조건은 사용 화면이 관리한다.
 */
export { IconButton } from '@bud-design/ui';
export type {
  IconButtonPreset,
  IconButtonProps,
  IconButtonSize,
  IconButtonSurface,
  IconButtonTone,
} from '@bud-design/ui';
