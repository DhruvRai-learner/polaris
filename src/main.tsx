import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './app/App';
import './styles/base.css';
import './styles/adaptive.css';
import './styles/hybrid.css';
import 'katex/dist/katex-swap.min.css';
import './styles/study-math.css';

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
