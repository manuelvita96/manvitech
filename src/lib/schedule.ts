// Articoli programmati: si caricano tutti insieme (un solo deploy al mese),
// ma ognuno diventa visibile solo dalla sua data di pubblicazione.
//
// Come funziona:
//  - in fase di build ogni articolo (e ogni sua "card" negli elenchi) viene
//    racchiuso tra due commenti HTML con la data: <!--pub:2026-12-16T00:00:00.000Z--> … <!--/pub-->
//  - online, la Edge Function netlify/edge-functions/scheduled-posts.ts toglie
//    al volo i blocchi con data futura e risponde 404 agli articoli non ancora usciti.
//  - in locale (npm run dev / preview) la funzione non gira: si vedono anche gli
//    articoli futuri, comodo per rileggerli prima che escano.

/** Commento di apertura. `group` + `limit` servono agli elenchi corti (es. "ultimi 3" in home). */
export function pubOpen(date: Date, group?: string, limit?: number) {
  const extra = group ? `|${group}|${limit ?? 0}` : '';
  return `<!--pub:${date.toISOString()}${extra}-->`;
}
export const pubClose = '<!--/pub-->';

/** Segnaposto per l'intera pagina di un articolo. */
export function pubPage(date: Date) {
  return `<!--pubpage:${date.toISOString()}-->`;
}

export const isFuture = (date: Date) => date.valueOf() > Date.now();
