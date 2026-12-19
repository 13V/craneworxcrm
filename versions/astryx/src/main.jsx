import { createRoot } from 'react-dom/client'
import '@astryxdesign/core/reset.css'
import '@astryxdesign/core/astryx.css'
import '@astryxdesign/theme-neutral/fonts.css'
import '@astryxdesign/theme-neutral/theme.css'
import { Theme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'
import './styles.css'
import './astryx-skin.css'
import { StoreProvider } from './store.jsx'
import App from './App.jsx'
createRoot(document.getElementById('root')).render(
  <Theme theme={neutralTheme} mode="light"><StoreProvider><App /></StoreProvider></Theme>
)
