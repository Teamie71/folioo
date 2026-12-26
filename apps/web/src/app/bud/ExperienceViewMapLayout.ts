import type { ActivitySectionKind } from './ExperienceListTemplates';

export type MapPreviewNode = {
  id: string;
  label: string;
  value?: string;
  placeholder?: string;
  blockId?: number;
  activityId?: number;
  section?: boolean;
  sectionKind?: ActivitySectionKind;
  parentKind?: ActivitySectionKind;
  rightAngleConnections?: boolean;
  alignWithFirstChild?: boolean;
  children?: MapPreviewNode[];
};

type Place = MapPreviewNode & {
  depth: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

type Connection = { id: string; path: string };

export function zoomForPercent(percent: number) {
  if (percent <= 50) return percent / 100;
  if (percent <= 100) return 0.5 + ((percent - 50) / 50) * 0.2;
  return 0.7 + ((percent - 100) / 100) * 1.3;
}

export function percentForZoom(scale: number) {
  if (scale <= 0.5) return scale * 100;
  if (scale <= 0.7) return 50 + ((scale - 0.5) / 0.2) * 50;
  return 100 + ((scale - 0.7) / 1.3) * 100;
}

export function easeMapZoom(progress: number) {
  return progress < 0.5 ? 4 * progress ** 3 : 1 - 4 * (1 - progress) ** 3;
}

export function interpolateZoomPercent(
  from: number,
  to: number,
  progress: number,
) {
  const start = zoomForPercent(from);
  const end = zoomForPercent(to);
  return percentForZoom(start * (end / start) ** progress);
}

export function layoutExperiencePreview(
  roots: MapPreviewNode[],
  zoom: number,
  textWidth: (value: string) => number,
) {
  const maxDepth = zoom >= 100 ? 4 : zoom >= 50 ? 2 : 1;
  const subtreeGap = maxDepth === 4 ? 96 : 64;
  const nodes: Place[] = [];
  const widths: number[] = [];
  const connections: [Place, Place][] = [];

  function size(node: MapPreviewNode, depth: number) {
    const lines = (node.value || node.placeholder || node.label).split('\n');
    const longest = Math.max(...lines.map(textWidth));
    const minWidth = depth >= 3 ? 200 : 0;
    const contentWidth = Math.min(620, Math.max(minWidth, Math.ceil(longest)));
    const linesCount = lines.reduce(
      (count, line) =>
        count +
        Math.max(1, Math.ceil(textWidth(line) / Math.max(contentWidth, 1))),
      0,
    );
    return {
      width: contentWidth + 27,
      height: linesCount * 21 + (node.section ? 18 : 14),
    };
  }

  function place(
    item: MapPreviewNode,
    depth: number,
    top: number,
  ): { node: Place; bottom: number } {
    const node: Place = { ...item, depth, x: 0, y: top, ...size(item, depth) };
    nodes.push(node);
    widths[depth] = Math.max(widths[depth] ?? 0, node.width);
    const gap = depth === 0 ? subtreeGap : depth === 1 ? 40 : 16;
    const children = depth < maxDepth ? (item.children ?? []) : [];
    if (children.length === 0) return { node, bottom: top + node.height };

    const first = place(children[0], depth + 1, top);
    connections.push([node, first.node]);
    let bottom = first.bottom;
    for (const child of children.slice(1)) {
      const placed = place(child, depth + 1, bottom + gap);
      connections.push([node, placed.node]);
      bottom = placed.bottom;
    }

    node.y = item.alignWithFirstChild
      ? first.node.y + (first.node.height - node.height) / 2
      : (top + bottom - node.height) / 2;
    bottom = Math.max(bottom, node.y + node.height);
    return { node, bottom };
  }

  let top = 0;
  for (const root of roots) top = place(root, 0, top).bottom + subtreeGap;

  const columns = [0];
  widths.forEach((width, depth) => {
    columns[depth + 1] = columns[depth] + width + (depth === 0 ? 120 : 60);
  });
  nodes.forEach((node) => {
    node.x = columns[node.depth];
  });

  const edges: Connection[] = connections.map(([source, target]) => {
    const x = source.x + source.width;
    const y = source.y + source.height / 2;
    const endY = target.y + target.height / 2;
    const branchX = (x + target.x) / 2;
    const middle = source.rightAngleConnections
      ? ` H ${branchX} V ${endY} H`
      : ' L';
    const end = source.rightAngleConnections
      ? `${target.x}`
      : `${target.x} ${endY}`;
    return {
      id: target.id,
      path: `M ${x} ${y}${middle} ${end}`,
    };
  });

  const areas =
    zoom < 100
      ? []
      : nodes
          .filter(({ depth }) => depth === 1)
          .map((activity) => {
            const subtree = nodes.filter(
              ({ activityId }) => activityId === activity.activityId,
            );
            const top = Math.min(...subtree.map(({ y }) => y));
            const bottom = Math.max(
              ...subtree.map(({ y, height }) => y + height),
            );
            const right = Math.max(...subtree.map(({ x, width }) => x + width));
            return {
              id: activity.id,
              x: activity.x - 24,
              y: top - 54,
              width: right - activity.x + 48,
              height: bottom - top + 78,
            };
          });

  return { nodes, edges, areas };
}
