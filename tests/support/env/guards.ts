/**
 * Guardy przebiegu testów. Rzucają (przerywają przebieg), nie failują pojedynczego testu.
 * Wspólne dla wszystkich warstw; kolejne guardy (emulatory, demo-*, 127.0.0.1) dochodzą w 1.1c+.
 */
const REQUIRED_NODE_MAJOR = 22;

export function assertNodeVersion(version: string = process.versions.node): void {
  const major = Number(version.split(".")[0]);
  if (major !== REQUIRED_NODE_MAJOR) {
    throw new Error(
      `Testy wymagają Node ${REQUIRED_NODE_MAJOR} (wykryto ${version}). ` +
        `Uruchom: nvm use ${REQUIRED_NODE_MAJOR} (host domyślnie ma inny major, na którym firebase-admin i next build nie działają).`,
    );
  }
}
