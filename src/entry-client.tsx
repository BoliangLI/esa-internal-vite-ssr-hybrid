import './app.css';
import { hydrateRoot } from 'react-dom/client';
import { App } from './App';
import type { InitialAppData } from './types';

const dataEl = document.getElementById('__ESA_INITIAL_DATA__');
const rootEl = document.getElementById('root');

if (dataEl && rootEl && dataEl.textContent) {
  const initialData = JSON.parse(dataEl.textContent) as InitialAppData;
  hydrateRoot(rootEl, <App initialData={initialData} />);
}
