import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import './styles/base.css'
import '@fontsource-variable/plus-jakarta-sans'
import './styles/redesign.css'

const root = document.getElementById('root')
if (!root) throw new Error('Elemen aplikasi tidak ditemukan')
createRoot(root).render(<StrictMode><App /></StrictMode>)
