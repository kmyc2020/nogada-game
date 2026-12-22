import { render } from 'preact';
import { startPwa } from './pwa/register';
import { App } from './ui/App';
import './styles/global.css';

const root = document.getElementById('app');
if (!root) {
  throw new Error('#app 요소를 찾을 수 없습니다.');
}
render(<App />, root);
startPwa();
