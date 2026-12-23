type Node = {
  id: number;
  sectionKind?: string;
  children: readonly Node[];
};

type LocatedNode = {
  node: Node;
  depth: number;
  index: number;
  parent: LocatedNode | null;
};

export type DropKind = 'before' | 'after' | 'inside';
export type ActivityDropHint = { targetId: number; kind: DropKind };

export function isInBlock(block: Node, id: number | undefined): boolean {
  return (
    block.id === id || block.children.some((child) => isInBlock(child, id))
  );
}

export function blockHeight(block: Node): number {
  return Math.max(0, ...block.children.map((child) => 1 + blockHeight(child)));
}

function locate(
  blocks: readonly Node[],
  id: number,
  depth: number,
  parent: LocatedNode | null = null,
): LocatedNode | undefined {
  for (const [index, node] of blocks.entries()) {
    const location = { node, depth, index, parent };
    if (node.id === id) return location;
    const child = locate(node.children, id, depth + 1, location);
    if (child) return child;
  }
}

export function findActivityBlockLocation(blocks: readonly Node[], id: number) {
  const location = locate(blocks, id, 0);
  if (!location) return null;
  return { parentId: location.parent?.node.id ?? null, index: location.index };
}

function canDrop(source: LocatedNode, target: LocatedNode, kind: DropKind) {
  if (isInBlock(source.node, target.node.id)) return false;
  const depth = target.depth + (kind === 'inside' ? 1 : 0);
  if (source.depth === 0 && source.node.sectionKind !== 'free' && depth !== 0)
    return false;
  return depth + blockHeight(source.node) <= 2;
}

function insertion(target: LocatedNode, kind: DropKind) {
  return kind === 'inside'
    ? {
        parentId: target.node.id,
        index: target.node.children.length,
        depth: target.depth + 1,
      }
    : {
        parentId: target.parent?.node.id ?? null,
        index: target.index + (kind === 'after' ? 1 : 0),
        depth: target.depth,
      };
}

export function getActivityDropInsertion(
  blocks: readonly Node[],
  sourceId: number,
  baseDepth: number,
  hint: ActivityDropHint,
) {
  const source = locate(blocks, sourceId, baseDepth);
  const target = locate(blocks, hint.targetId, baseDepth);
  if (!source || !target || !canDrop(source, target, hint.kind)) return null;
  const position = insertion(target, hint.kind);
  if (
    (source.parent?.node.id ?? null) === position.parentId &&
    (position.index === source.index || position.index === source.index + 1)
  )
    return null;
  return position;
}

function siblingKind(y: number, rect: DOMRect, sticky?: DropKind): DropKind {
  const fraction = (y - rect.top) / Math.max(rect.height, 1);
  if (sticky === 'before' && fraction < 0.62) return 'before';
  if (sticky === 'after' && fraction > 0.38) return 'after';
  return fraction < 0.5 ? 'before' : 'after';
}

function blockKind(
  y: number,
  row: DOMRect,
  item: DOMRect,
  sticky?: DropKind,
): DropKind {
  const height = Math.max(row.height, 1);
  const hasChildren = item.height > row.height + 4;
  const start =
    row.top +
    (hasChildren
      ? Math.min(Math.max(6, height * 0.18), height * 0.28)
      : Math.min(Math.max(6, height * 0.22), height * 0.3));
  const end = hasChildren
    ? item.bottom - 14
    : row.bottom - Math.min(Math.max(6, height * 0.22), height * 0.3);
  if (sticky === 'before' && y < start + 4) return 'before';
  if (sticky === 'after' && y > end - 4) return 'after';
  if (sticky === 'inside' && y >= start - 4 && y <= end + 4) return 'inside';
  if (y < start) return 'before';
  return y > end ? 'after' : 'inside';
}

export function resolveActivityDropHint(
  blocks: readonly Node[],
  sourceId: number,
  baseDepth: number,
  hit: Element,
  root: HTMLElement,
  clientY: number,
  previous: ActivityDropHint | null,
): ActivityDropHint | null | undefined {
  let item = hit.closest<HTMLElement>('[data-activity-block]');
  if (!item || !root.contains(item)) return undefined;
  const source = locate(blocks, sourceId, baseDepth);
  let target = locate(blocks, Number(item.dataset.activityBlock), baseDepth);
  if (!source || !target || isInBlock(source.node, target.node.id)) return null;

  // A section that cannot change depth still targets the section under the pointer.
  if (
    source.depth === 0 &&
    target.depth > 0 &&
    !canDrop(source, target, 'before') &&
    !canDrop(source, target, 'inside')
  ) {
    item = item.closest<HTMLElement>('[data-activity-section]') ?? item;
    target = locate(blocks, Number(item.dataset.activityBlock), baseDepth);
  } else if (
    source.depth === 1 &&
    target.depth === 2 &&
    !canDrop(source, target, 'before')
  ) {
    // A parent with children cannot fit at leaf depth. Measure that leaf's parent.
    item =
      item.parentElement?.closest<HTMLElement>('[data-activity-block]') ?? item;
    target = locate(blocks, Number(item.dataset.activityBlock), baseDepth);
  }

  if (!target || isInBlock(source.node, target.node.id)) return null;
  const row = item.firstElementChild;
  if (!row) return null;
  const rowRect = row.getBoundingClientRect();
  const itemRect = item.getBoundingClientRect();
  const sectionBody =
    target.depth === 0
      ? item.querySelector(':scope > [data-activity-section-body]')
      : null;
  const sectionBodyRect = sectionBody?.contains(hit)
    ? sectionBody.getBoundingClientRect()
    : null;
  const insideAllowed = canDrop(source, target, 'inside');
  const sticky =
    previous?.targetId === target.node.id ? previous.kind : undefined;
  const rowMeasure = sectionBodyRect ?? rowRect;
  const fullMeasure = target.depth === 0 ? rowMeasure : itemRect;
  const siblingMeasure =
    target.depth === 0 && source.depth === 0 ? rowRect : fullMeasure;
  const kind = insideAllowed
    ? blockKind(clientY, rowMeasure, fullMeasure, sticky)
    : siblingKind(clientY, siblingMeasure, sticky);
  const hint = { targetId: target.node.id, kind };
  return getActivityDropInsertion(blocks, sourceId, baseDepth, hint)
    ? hint
    : null;
}

export function getActivityDropTarget(
  blocks: readonly Node[],
  sourceId: number,
  baseDepth: number,
  hit: Element,
  root: HTMLElement,
  hint: ActivityDropHint | null,
) {
  if (hint) return getActivityDropInsertion(blocks, sourceId, baseDepth, hint);
  const body = hit.closest('[data-activity-children]');
  if (!body || !root.contains(body)) return null;
  const item = hit.closest<HTMLElement>('[data-activity-block]');
  if (!item || item !== body.parentElement) return null;
  return getActivityDropInsertion(blocks, sourceId, baseDepth, {
    targetId: Number(item.dataset.activityBlock),
    kind: 'inside',
  });
}

export function resolveSectionTouchDropHint(
  blocks: readonly Node[],
  sourceId: number,
  target: HTMLElement | null,
  y: number,
  previous: ActivityDropHint | null,
): ActivityDropHint | null {
  if (!target) return null;
  const targetId = Number(target.dataset.activityBlock);
  const row = target.firstElementChild;
  if (!row || sourceId === targetId) return null;
  const kind = siblingKind(
    y,
    row.getBoundingClientRect(),
    previous?.targetId === targetId ? previous.kind : undefined,
  );
  const hint = { targetId, kind };
  return getActivityDropInsertion(blocks, sourceId, 0, hint) ? hint : null;
}
