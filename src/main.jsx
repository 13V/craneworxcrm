import { createRoot } from 'react-dom/client'
import './styles.css'
import Auth from './Auth.jsx'
import App from './App.jsx'
import './pro.css'
import './mobile.css'
createRoot(document.getElementById('root')).render(<Auth><App /></Auth>)
