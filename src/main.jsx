// ==========================================
// ENTRY POINT
// ==========================================
// This is the first file that runs. It does two things:
// 1. Imports the CSS (global styles)
// 2. Renders your App component into the HTML page
//
// Think of this like the "main()" function — the starting gun.

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)