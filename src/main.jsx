import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { resetLocalBusinessData } from './services/localBusinessReset.js'

const rootElement = document.getElementById('root')
const mount = () => createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.DEV && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
  const reset = () => resetLocalBusinessData(localStorage, indexedDB, sessionStorage)
  const pending = navigator.locks ? navigator.locks.request('vritti-local-business-reset', reset) : reset()
  pending.then(mount, error => {
    rootElement.textContent = error.message
    console.error(error)
  })
} else {
  mount()
}
