/**
 * Resolves a public/ asset path against Vite's configured base URL so assets
 * load cleanly on root domains, Capacitor WebViews (./), and GitHub Pages subpaths.
 */
export function assetUrl(path: string): string {
  const clean = path.replace(/^\/+/, '');
  const metaEnv = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
  const base = metaEnv?.BASE_URL || './';
  return `${base.endsWith('/') ? base : `${base}/`}${clean}`;
}
