// Percorso "pulito" della pagina corrente: senza ".html" finale, senza "/index"
// e senza slash finale (tranne la home). Serve perché con build.format 'file'
// Astro.url.pathname può includere ".html" durante la build.
export function cleanPath(pathname: string): string {
  let p = pathname.replace(/\.html$/, '').replace(/\/index$/, '');
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p || '/';
}
