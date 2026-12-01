import React from 'react';
import { createRoot } from 'react-dom/client';
import MobileCalendarApp from './MobileCalendarApp';
import './mobile.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <MobileCalendarApp />
  </React.StrictMode>
);
