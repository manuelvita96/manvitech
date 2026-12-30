---
title: "Perché un sito rallenta col tempo (e come accorgersene)"
seoTitle: "Perché un sito rallenta col tempo"
description: "Foto pesanti, plugin accumulati, servizi esterni, database mai pulito, hosting rimasto indietro: le cause più comuni e cosa fare."
pubDate: 2027-01-13
category: "Tecnologia"
tags: ["velocità", "performance", "wordpress", "manutenzione"]
featured: false
---

Quando il sito è stato pubblicato si apriva in un attimo. Oggi, dal telefono, ci mette parecchio. Nessuno ha "rotto" niente: di solito il rallentamento arriva piano piano, con tante piccole aggiunte che da sole non sembrano un problema.

Ecco le cause più comuni, in ordine di frequenza secondo la nostra esperienza.

## 1. Foto troppo pesanti

È la causa che vediamo più spesso. Una foto scattata col telefono pesa spesso qualche megabyte, mentre per una pagina web ne bastano poche centinaia di kilobyte. Moltiplicato per tutte le foto di una pagina, fa una bella differenza, soprattutto con la rete del telefono.

**Cosa fare**: prima di caricarle, ridimensiona le foto (raramente serve più di 2.000 pixel di larghezza) e comprimile. Su WordPress esistono plugin che lo fanno in automatico, anche per le foto già caricate.

## 2. Plugin aggiunti e mai tolti

Uno per il modulo contatti, uno per la mappa, uno per un'offerta di tre anni fa, uno provato e lasciato lì. Ogni plugin attivo può caricare codice in più su ogni pagina, e va anche tenuto aggiornato.

**Cosa fare**: fai la lista dei plugin e, per ognuno, chiediti se lo usi ancora. Disattiva quelli inutili (dopo un <a href="/blog/backup-del-sito-come-funziona">backup</a>) e, dopo qualche settimana senza problemi, eliminali.

## 3. Servizi esterni

Chat, mappe, video incorporati, recensioni, pixel pubblicitari, caratteri presi da altri siti: ognuno carica qualcosa da un server esterno, a ogni visita. Se uno di questi servizi è lento, rallenta anche il tuo sito.

**Cosa fare**: tieni solo quello che serve davvero. Per i video, spesso basta un'anteprima che carica il video solo quando qualcuno preme "play".

## 4. Database mai pulito

Nei siti con WordPress il database si riempie col tempo: revisioni di ogni pagina, bozze, commenti spam, dati lasciati da plugin già tolti. Non è quasi mai la causa principale, ma contribuisce.

**Cosa fare**: una pulizia periodica, sempre dopo un backup.

## 5. Hosting rimasto indietro

Il sito è cresciuto, il traffico anche, ma il piano dell'hosting è quello scelto anni fa. A volte anche la versione di PHP (il "motore" su cui gira WordPress) è vecchia: oltre a essere più lenta, non riceve più aggiornamenti di sicurezza.

**Cosa fare**: controlla con il tuo fornitore la versione di PHP e il piano. Se serve cambiare, la <a href="/servizi/migrazione-hosting">migrazione dell'hosting</a> si può fare senza fermare il sito.

## Come accorgersene

Il modo più semplice è provarlo dal telefono, con la rete mobile e non col wifi di casa. Per una misura vera c'è Google PageSpeed, e sul nostro sito trovi la <a href="/strumenti/gara">gara di velocità</a>: metti il tuo sito contro quello di un concorrente e vedi chi si apre prima su smartphone.

Perché conta così tanto lo spieghiamo nell'articolo <a href="/blog/perche-un-sito-veloce-conta-piu-del-design">perché un sito veloce conta più del design</a>.

Se vuoi sistemarlo senza perderci le serate, c'è la <a href="/servizi/velocita-sito-a-pacchetto">velocità del sito a pacchetto</a>: misuriamo, interveniamo e ti mostriamo il prima e il dopo.
