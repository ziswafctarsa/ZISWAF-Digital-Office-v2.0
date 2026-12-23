import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import { Stage02App } from './app/Stage02App'
import './styles/base.css'
import '@fontsource-variable/plus-jakarta-sans'
import './styles/redesign.css'
import './styles/stage02.css'

const root = document.getElementById('root')
if (!root) throw new Error('Elemen aplikasi tidak ditemukan')
const staging=import.meta.env.MODE==='staging'||['staging','production'].includes(import.meta.env.VITE_APP_MODE)||new URLSearchParams(location.search).get('mode')==='staging'
createRoot(root).render(<StrictMode>{staging?<Stage02App/>:<App/>}</StrictMode>)
