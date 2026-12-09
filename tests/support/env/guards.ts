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

/** Hosty/domeny prawdziwych usług Google i Upstash: żadna zmienna środowiskowa warstwy int nie może na nie wskazywać. */
const REAL_ENDPOINT = /(googleapis\.com|upstash\.io|firebaseio\.com)/i;

/**
 * Guard warstwy `int`: emulatory (127.0.0.1), projekt `demo-*`, Redis lokalny, brak prawdziwych endpointów.
 * Rzuca zamiast failować test, bo dalszy przebieg mógłby dotknąć prawdziwych danych.
 */
export function assertIntEnv(env: NodeJS.ProcessEnv = process.env): void {
  const problems: string[] = [];
  for (const name of [
    "FIRESTORE_EMULATOR_HOST",
    "FIREBASE_AUTH_EMULATOR_HOST",
    "FIREBASE_STORAGE_EMULATOR_HOST",
  ]) {
    if (!env[name]?.startsWith("127.0.0.1:")) problems.push(`${name} musi wskazywać 127.0.0.1:<port> (jest: ${env[name] ?? "brak"})`);
  }
  if (!env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.startsWith("demo-")) {
    problems.push(`projectId musi zaczynać się od demo- (jest: ${env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "brak"})`);
  }
  if (env.FIRESTORE_DATABASE_ID) problems.push("FIRESTORE_DATABASE_ID nie może być ustawione w int");
  if (!env.UPSTASH_REDIS_URL?.startsWith("http://127.0.0.1:")) {
    problems.push(`UPSTASH_REDIS_URL musi być http://127.0.0.1:<port> (jest: ${env.UPSTASH_REDIS_URL ?? "brak"})`);
  }
  for (const [name, value] of Object.entries(env)) {
    if (value && REAL_ENDPOINT.test(value)) problems.push(`${name} wskazuje na prawdziwy endpoint (${REAL_ENDPOINT.exec(value)?.[0]})`);
  }
  if (problems.length > 0) {
    throw new Error(`Środowisko int odrzucone (ochrona przed prawdziwymi usługami):\n- ${problems.join("\n- ")}`);
  }
}
