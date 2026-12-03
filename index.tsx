import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/theme.css';

// In the desktop app, confirm()/alert() go through native dialogs: the
// Chromium ones leave text fields unable to take typing afterwards.
const amaIpc = (window as any).amaIpc;
if (amaIpc?.confirm) window.confirm = (message?: string) => !!amaIpc.confirm(String(message ?? ''));
if (amaIpc?.alert) window.alert = (message?: string) => { amaIpc.alert(String(message ?? '')); };

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);