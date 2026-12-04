import { createRoot } from 'react-dom/client';
import { acceptsOrigin, environmentForMode } from './environment';
import './style.css';

const environment = environmentForMode(import.meta.env.MODE);
const matchingOrigin = acceptsOrigin(environment.name, window.location.origin);
const container = document.getElementById('root');

if (!container) throw new Error('Missing application root');

createRoot(container).render(
  <main>
    <h1>Poker Licznik v5</h1>
    <p>Home Edition</p>
    <p role={matchingOrigin ? 'status' : 'alert'}>
      {matchingOrigin
        ? `Środowisko ${environment.name}`
        : 'Ten adres nie jest skonfigurowany dla środowiska tej kompilacji.'}
    </p>
  </main>,
);
