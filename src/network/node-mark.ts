// The mark of one node: a circle, or a shape that tells the kind of the node apart when shapes are on.
export function nodeMark(shape: string, field: string, r: number) {
  if (shape === 'circle' || ['collector', 'narrator'].includes(field))
    return `<circle class="node-mark" r="${r}"/>`;
  if (field === 'typeId')
    return `<rect class="node-mark" x="${-r}" y="${-r}" width="${r * 2}" height="${r * 2}" rx="${Math.max(2, r * 0.2)}"/>`;
  if (field === 'topic')
    return `<polygon class="node-mark" points="0,${-r} ${r * 0.92},${r * 0.82} ${-r * 0.92},${r * 0.82}"/>`;
  if (['county', 'place'].includes(field))
    return `<path class="node-mark" d="M${-r * 0.88} ${-r * 0.5} L0 ${-r} L${r * 0.88} ${-r * 0.5} L${r * 0.88} ${r * 0.5} L0 ${r} L${-r * 0.88} ${r * 0.5} Z"/>`;
  return `<path class="node-mark" d="M0 ${-r * 1.3} L${r * 1.3} 0 L0 ${r * 1.3} L${-r * 1.3} 0 Z"/>`;
}
