/**
 * main.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the browser entry point. React takes over #root and renders <App />.
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

// StrictMode double-invokes some functions in development on purpose: it
// surfaces side effects that would otherwise hide until production.
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
