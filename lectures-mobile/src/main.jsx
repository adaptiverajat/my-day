import React from 'react';
import { createRoot } from 'react-dom/client';
import LecturesMobileApp from './LecturesMobileApp';
import './lectures.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <LecturesMobileApp />
  </React.StrictMode>
);
