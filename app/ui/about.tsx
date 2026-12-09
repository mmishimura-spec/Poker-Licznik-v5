import { buildInfo, releaseLabel } from '../build-info';
import { Tile } from './forms';

// UI-02C: details of the running build. The commit is shown only when the build supplied a real SHA.
export function BuildTile() {
  const shell = new URL(import.meta.url).pathname;
  return <Tile title="Wersja aplikacji">
    <dl className="build">
      <div><dt>Publikacja</dt><dd>{releaseLabel()}</dd></div>
      <div><dt>Środowisko</dt><dd>{buildInfo.environment ?? 'nieznane'}</dd></div>
      <div><dt>Commit</dt><dd><code>{buildInfo.commit ?? 'nieznany — kompilacja bez identyfikatora'}</code>
        {buildInfo.dirty && ' (z lokalnymi zmianami)'}</dd></div>
      <div><dt>Data źródła kompilacji</dt><dd>{buildInfo.builtAt ? new Date(buildInfo.builtAt).toLocaleString('pl-PL') : 'nieznana'}</dd></div>
      <div><dt>Silnik</dt><dd>{buildInfo.engineVersion}</dd></div>
      <div><dt>Kontrakt poleceń</dt><dd>v{buildInfo.contractVersion}</dd></div>
      <div><dt>Schemat bazy</dt><dd>{buildInfo.schemaVersion}</dd></div>
      <div><dt>Pakiet techniczny</dt><dd>{buildInfo.packageVersion ?? 'nieznany'}</dd></div>
      <div><dt>Uruchomiona powłoka</dt><dd><code>{shell}</code></dd></div>
    </dl>
    <p>Numer publikacji opisuje wydanie aplikacji. Wersje silnika, kontraktu i schematu są technicznymi wersjami danych i nie zmieniają się z każdą publikacją.</p>
  </Tile>;
}
