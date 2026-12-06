import { createRoot } from 'react-dom/client';
import { acceptsOrigin, environmentForMode } from './environment';
import { Home } from './ui/home';
import './style.css';

const environment = environmentForMode(import.meta.env.MODE);
const matchingOrigin = acceptsOrigin(environment.name, window.location.origin);
const container = document.getElementById('root');
if (!container) throw new Error('Missing application root');
createRoot(container).render(matchingOrigin ? <Home environment={environment.name} /> : (
  <main><h1>Poker Licznik v5</h1><p role="alert">Ten adres nie jest skonfigurowany dla środowiska tej kompilacji.</p></main>
));
