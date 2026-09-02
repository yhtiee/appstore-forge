import '@fontsource-variable/inter'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/space-grotesk'
import '@fontsource-variable/playfair-display'
import '@fontsource/poppins/400.css'
import '@fontsource/poppins/700.css'
import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { desktop } from './lib/export'
import { preloadFonts } from './presets/fonts'

// `is-mac` is what the traffic-light clearance hangs off — every other platform keeps its
// native title bar, so the rail head must not reserve room for controls that aren't there.
const bridge = desktop()
if (bridge) {
  document.body.classList.add('is-desktop')
  if (bridge.platform === 'darwin') document.body.classList.add('is-mac')
}

// Canvas measures text against whatever is actually loaded, and the preview must match the
// export exactly — so every family is fetched before the first paint.
preloadFonts().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
