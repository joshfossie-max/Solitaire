import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const root = createRoot(document.getElementById('root')!)
if (import.meta.env.DEV && new URLSearchParams(location.search).has('session')) {
  import('./SessionTable').then(({ default: SessionTable }) => {
    root.render(<StrictMode><SessionTable /></StrictMode>)
  })
} else if (import.meta.env.DEV && new URLSearchParams(location.search).has('sale')) {
  import('./PracticeTable').then(({ default: PracticeTable }) => {
    root.render(<StrictMode><PracticeTable /></StrictMode>)
  })
} else {
  root.render(<StrictMode><App /></StrictMode>)
}
