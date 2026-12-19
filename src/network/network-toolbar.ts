// Network tab: small pieces of the toolbar and the node-limit controls that do not depend on
// the state of the network. They take what they show as arguments and return HTML or a value.

// Node names. 'auto' shows every name while the graph is small enough to keep them apart and
// otherwise only the names of active nodes; the other three are chosen with the toolbar button.
export type LabelChoice = 'auto' | 'active' | 'all' | 'off';
export type ShownLabels = Exclude<LabelChoice, 'auto'>;
// Up to this many nodes, 'auto' shows all names.
export const autoLabelsMax = 60;

// The choice kept in the address: `labels=0` (none), `labels=all`, `labels=active`; no value is 'auto'.
export function labelChoiceFromParam(param: string | null): LabelChoice {
  if (param === '0') return 'off';
  return param === 'all' || param === 'active' ? param : 'auto';
}

// The mode that is drawn: the chosen one, or the automatic pick for this many nodes.
export function shownLabels(choice: LabelChoice, nodeCount: number): ShownLabels {
  if (choice !== 'auto') return choice;
  return nodeCount <= autoLabelsMax ? 'all' : 'active';
}

// The toolbar button cycles: names of active nodes only -> all names -> none -> active only.
const nextAfter: Record<ShownLabels, ShownLabels> = { active: 'all', all: 'off', off: 'active' };
export const nextLabels = (shown: ShownLabels): ShownLabels => nextAfter[shown];

// A toolbar button: an icon and a visible text, so that no function is shown by an icon alone.
export function toolButton(attributes: string, icon: string, text: string) {
  return `<button type="button" ${attributes}><i data-lucide="${icon}"></i><span class="ml-tool-label">${text}</span></button>`;
}

// The menu "nodes per category" for the filter panel. `all` is the limit that shows everything.
export function limitMenu(
  title: string,
  limits: readonly number[],
  current: number,
  all: { limit: number; text: string },
) {
  const options = limits
    .map(
      (count) =>
        `<option value="${count}" ${count === current ? 'selected' : ''}>${count === all.limit ? all.text : count}</option>`,
    )
    .join('');
  return `<label class="ml-network-filter-field"><span class="platform-filter-label">${title}</span><select aria-label="${title}" data-network-setting="limit" data-select-caption>${options}</select></label>`;
}

// The button below the network that raises the node limit by one step.
export function moreNodesButton(text: string) {
  return `<button type="button" class="ml-network-more" data-network-action="more-nodes"><i data-lucide="circle-plus"></i>${text}</button>`;
}
