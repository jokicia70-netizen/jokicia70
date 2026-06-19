import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Initialize and wrap fetch for Tauri / desktop app support
if (typeof window !== "undefined") {
  const currentOrigin = window.location.origin;
  // If we are in the browser, auto-initialize the Backend URL if not preset
  const isWebBrowser = window.location.protocol.startsWith("http") && 
    !window.location.hostname.includes("tauri") && 
    window.location.hostname !== "localhost" && 
    window.location.hostname !== "127.0.0.1";
    
  if (!window.localStorage.getItem("SETTINGS_BACKEND_URL") && isWebBrowser) {
    window.localStorage.setItem("SETTINGS_BACKEND_URL", currentOrigin);
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
