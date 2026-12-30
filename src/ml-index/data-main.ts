// Start of the Overview tab (dati/#overview): creates the dashboard and keeps the
// address and the screen in step.
import { createUrlHistory } from '../lib/url-history.js';
import { placeSelection, readSelection } from '../lib/selection.js';
import { findOrUnresolved } from '../lib/link-filter';
import { createDashboard } from './dashboard';
import type { types as collection, topics as topicData } from './data';
type Type = (typeof collection)[number];
type Topic = (typeof topicData)[number];
const payload = JSON.parse(
  (document.getElementById('overview-data') || document.getElementById('ml-data'))!.textContent!,
) as {
  types: Type[];
  topics: Topic[];
  metadataLabels: Record<string, Record<string, string>>;
  base: string;
};
const { topics, metadataLabels, base } = payload;
const types = payload.types;
const lang = () => (document.documentElement.dataset.uiLang || 'lv') as 'lv' | 'de' | 'en';
let selectedTopic: Topic | undefined;
let selectedType: Type | undefined;
const codeKey = (type: Type) => type.id;
// data-page.ts keeps the links of the tabs up to date.
const urlHistory = createUrlHistory(window, () =>
  window.dispatchEvent(new Event('data-state-change')),
);
const dashboard = createDashboard({
  types,
  topics,
  metadataLabels,
  base,
  lang,
  scopeChange: (topic, type) => {
    selectedTopic = topic;
    selectedType = type;
    sync(true);
    render();
  },
  stateChange: () => sync(true),
});
function read() {
  const params = new URLSearchParams(location.search),
    selection = readSelection(location);
  if (selection !== null) params.set('selection', selection);
  const chapter = params.get('type');
  selectedType = findOrUnresolved(types, chapter, (type) => codeKey(type) === chapter);
  const volume = selectedType?.topic || params.get('topic');
  selectedTopic = findOrUnresolved(topics, volume, (topic) => topic.id === volume);
  dashboard.read(params);
}
function sync(push = false) {
  const params = new URLSearchParams();
  dashboard.write(params);
  if (selectedTopic) params.set('topic', selectedTopic.id);
  if (selectedType) params.set('type', codeKey(selectedType));
  const selection = params.get('selection');
  params.delete('selection');
  urlHistory[push ? 'push' : 'replace'](
    placeSelection(location.pathname + (params.size ? '?' + params : '') + '#overview', selection),
  );
}
function render() {
  dashboard.render({ topic: selectedTopic, type: selectedType });
}
window.addEventListener('ui-language-change', render);
window.addEventListener('popstate', () => {
  read();
  render();
});
read();
render();
