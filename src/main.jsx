import { createRoot } from 'react-dom/client'
import './styles.css'
import { StoreProvider } from './store.jsx'
import App from './App.jsx'
import './pro.css'
createRoot(document.getElementById('root')).render(<StoreProvider><App /></StoreProvider>)
