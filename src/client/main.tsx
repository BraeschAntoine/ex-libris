import '@fontsource-variable/atkinson-hyperlegible-next';
import './style.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Appli } from './Appli';

createRoot(document.getElementById('racine')!).render(<StrictMode><Appli /></StrictMode>);
