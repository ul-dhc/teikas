// Map page: dims the circles that do not belong to the chosen tale or place.
// Only the opacity changes. No record is removed and nothing moves.
/**
 * @param {unknown} base
 * @param {{legendId?:string|null,centerKey?:string|null,legendCenterKey?:string|null}} focus
 * @param {number} dimmed
 */
export function legendFocusOpacity(
  base,
  { legendId = null, centerKey = null, legendCenterKey = null } = {},
  dimmed = 0.3,
) {
  if (legendId)
    return [
      'case',
      ['any', ['==', ['get', 'id'], legendId], ['boolean', ['feature-state', 'hovered'], false]],
      base,
      ...(legendCenterKey ? [['==', ['get', 'centerKey'], legendCenterKey], base] : []),
      ['*', base, dimmed],
    ];
  if (centerKey)
    return [
      'case',
      [
        'any',
        ['boolean', ['feature-state', 'hovered'], false],
        ['boolean', ['feature-state', 'selected'], false],
      ],
      base,
      ['==', ['get', 'centerKey'], centerKey],
      base,
      ['*', base, dimmed],
    ];
  return base;
}
