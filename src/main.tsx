import { render } from 'preact';
import { applyComfort, DEFAULT_COMFORT } from './gfx/comfort';
import { startPwa } from './pwa/register';
import { browserStore } from './store/browser';
import { readSettings } from './store/settings';
import { App } from './ui/App';
import './styles/global.css';

const root = document.getElementById('app');
if (!root) {
  throw new Error('#app 요소를 찾을 수 없습니다.');
}
const store = browserStore();
if (store) applyComfort(readSettings(store).comfort ?? DEFAULT_COMFORT);
render(<App />, root);
startPwa();
