import { createRoot } from 'react-dom/client'
import './styles.css'
import Auth from './Auth.jsx'
import App from './App.jsx'
import './pro.css'
createRoot(document.getElementById('root')).render(<Auth><App /></Auth>)
