// Impostazioni degli strumenti gratuiti (/strumenti), modificabili senza toccare il codice.

// Cosa trova chi "gratta" alla fine del check-up.
// È lo stesso regalo per tutti: niente estrazione a sorte, così non è un
// concorso a premi (che in Italia richiederebbe autorizzazioni).
export const PRIZE = {
  emoji: '🎁',
  title: 'Check-up approfondito gratuito',
  subtitle: 'Analizzo il tuo sito a mano e ti mando un report con le 5 cose da fare per prime.',
  note: 'Gratis e senza impegno: ti scriviamo entro 24 ore lavorative.',
};

export const TOOLS = [
  {
    href: '/strumenti/check-up',
    emoji: '🩺',
    title: 'Check-up del sito',
    text: 'Velocità, sicurezza, Google e social in un’unica pagella. Scopri anche quanti anni ha il tuo sito, che animale è e quanta CO₂ produce.',
    tags: ['Pagella 0-100', 'Screenshot', 'Anteprima WhatsApp', 'SSL', 'Link rotti', 'CO₂', 'Età del sito'],
    cta: 'Fai il check-up',
  },
  {
    href: '/strumenti/gara',
    emoji: '🏁',
    title: 'Gara di velocità',
    text: 'Metti il tuo sito contro quello di un concorrente e guarda chi arriva prima su smartphone. Velocità reale, misurata da Google.',
    tags: ['Sfida un concorrente', 'Misura reale'],
    cta: 'Inizia la gara',
  },
  {
    href: '/strumenti/palette',
    emoji: '🎨',
    title: 'Palette dal logo',
    text: 'Carica il tuo logo: ricaviamo i colori del tuo brand e ti suggeriamo i caratteri giusti, con un’anteprima di come potrebbe essere il sito.',
    tags: ['Colori in HEX', 'Abbinamento font', 'Anteprima'],
    cta: 'Crea la palette',
  },
] as const;
