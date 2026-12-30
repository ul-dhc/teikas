// Start of the Network tab (dati/#network). Reads the data embedded in the page, creates
// the dashboard and keeps the address and the screen in step (also on Back and Forward).
import { createUrlHistory } from '../lib/url-history.js';
import { placeSelection, readSelection } from '../lib/selection.js';
import { findOrUnresolved } from '../lib/link-filter';
import { createDashboard } from './dashboard';
import type { types as collection, topics as topicData } from './data';
type Type = (typeof collection)[number];
type Topic = (typeof topicData)[number];
const payload = JSON.parse(document.getElementById('ml-data')!.textContent!) as {
  types: Type[];
  topics: Topic[];
  base: string;
  metadataLabels: Record<string, Record<string, string>>;
};
const { topics, base, metadataLabels } = payload;
const types = payload.types;
const lang = () => {
  const value = document.documentElement.dataset.uiLang;
  return value === 'de' ? 'de' : value === 'en' ? 'en' : 'lv';
};
let selectedTopic: Topic | undefined,
  selectedType: Type | undefined,
  currentRoute = location.href;
const key = (type: Type) => type.code.replace(/\s/g, '');
const urlHistory = createUrlHistory(window, () => {
  currentRoute = location.href;
  // data-page.ts keeps the links of the tabs up to date.
  window.dispatchEvent(new Event('data-state-change'));
});
const dashboard = createDashboard({
  types,
  topics,
  base,
  metadataLabels,
  lang,
  scopeChange: (topic, type) => {
    selectedTopic = topic;
    selectedType = type;
    // Draw first: the drawing sets the zoom that the address has to carry.
    render();
    sync(true);
  },
  stateChange: (push = true) => sync(push),
});
function read() {
  const params = new URLSearchParams(location.search);
  const selection = readSelection(location);
  if (selection !== null) params.set('selection', selection);
  const code = (params.get('type') || '').replace(/\s/g, '');
  selectedType = findOrUnresolved(
    types,
    code,
    (type) => key(type).toLowerCase() === code.toLowerCase(),
  );
  const volume = selectedType?.topic || params.get('topic');
  selectedTopic = findOrUnresolved(topics, volume, (topic) => topic.id === volume);
  dashboard.read(params);
}
function sync(push = false) {
  const params = new URLSearchParams();
  dashboard.write(params);
  if (selectedTopic) params.set('topic', selectedTopic.id);
  if (selectedType) params.set('type', key(selectedType));
  const selection = params.get('selection');
  params.delete('selection');
  urlHistory[push ? 'push' : 'replace'](
    placeSelection(location.pathname + (params.size ? '?' + params : '') + '#network', selection),
  );
}
function render() {
  dashboard.render({ topic: selectedTopic, type: selectedType });
}
function routeChanged() {
  if (location.href === currentRoute) return;
  urlHistory.cancel();
  currentRoute = location.href;
  read();
  render();
}
window.addEventListener('ui-language-change', render);
window.addEventListener('popstate', routeChanged);
window.addEventListener('hashchange', routeChanged);
read();
render();
if (!location.hash) {
  history.replaceState({}, '', location.pathname + location.search + '#network');
  currentRoute = location.href;
}
