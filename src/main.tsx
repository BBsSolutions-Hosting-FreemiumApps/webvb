/**
 * Entrypoint van de evenementenkalender.
 *
 * Mount de React-boom op `#root` uit `index.html`. De stijl wordt hier één
 * keer binnengehaald (`styles/index.css`); componenten importeren daarnaast
 * hun eigen CSS-bestand.
 *
 * Ontbreekt `#root`, dan faalt het opstarten luid in plaats van stil: een
 * lege pagina zonder melding is bij een verkeerd gekopieerde `index.html` het
 * lastigste om te debuggen.
 */

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles/index.css'

const container = document.getElementById('root')

if (container === null) {
  throw new Error(
    'Opstarten mislukt: het element met id "root" ontbreekt in index.html. ' +
      'Voeg <div id="root"></div> toe aan de <body>.',
  )
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
