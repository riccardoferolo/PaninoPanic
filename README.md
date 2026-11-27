# 🍔 Panino Panic 🍟

Fast food co-op **in prima persona** per 1-4 giocatori, nel browser. Tu e i tuoi amici dovete preparare il locale, prendere le ordinazioni, cucinare, servire e tenere tutto pulito... senza far bruciare la cucina.

## Come si gioca

| Tasto | Azione |
|---|---|
| WASD / frecce | Muoviti |
| Mouse | Guarda |
| Shift | Corri |
| Spazio | Salta |
| E / click sinistro | Prendi, posa, usa. **Tieni premuto** per tagliare, lavare, pulire, spegnere incendi |
| Q / click destro | Lancia l'oggetto (ai compagni, sulla piastra, direttamente sul vassoio...) |
| M | Musica on/off |
| Esc | Pausa |

**Ogni giornata ha 3 fasi:**

1. **Preparazione** (75 s): luci, quadro elettrico della cucina, sedie giù dai tavoli, sporco col mocio, scatoloni nelle dispense, vassoi sporchi da lavare. Poi si gira il cartello **APERTO** sulla porta (se non lo fate voi, allo scadere apre il capo... e quello che non avete fatto resta da fare).
2. **Servizio** (2:30): i clienti fanno la fila in **CASSA**. Prendi l'ordine, prepara il vassoio (panino + hamburger cotto + extra, patatine, bibita) e posalo al **RITIRO**: il cliente giusto viene a prenderlo, paga e lascia la mancia (più è veloce, più alta: consegne di fila fanno **COMBO**). Poi mangia e lascia vassoio e tavolo sporchi.
3. **Resoconto**: stelle, recensioni dei clienti e negozio di potenziamenti.

Se l'incasso del giorno non raggiunge l'obiettivo arriva un avvertimento: **due giornate disastrose e siete licenziati**. Una giornata da 2+ stelle cancella l'avvertimento.

**Cose che rendono ogni giorno diverso:** menu che si allarga (patatine e formaggio dal giorno 2, insalata dal 3, pomodoro dal 4), clienti diversi (bambini, manager impazienti, nonne lente ma generose, VIP con corona), eventi del giorno (ora di punta, pioggia con pozzanghere, ispettore sanitario, giornata torrida, festa dei bambini), incendi se lasciate bruciare la carne, pozzanghere su cui si scivola (e ti cade quello che hai in mano), consegne a sorpresa, 10 potenziamenti da comprare.

## Multiplayer online (Supabase)

Chi crea la stanza fa da **host**: simula clienti e cucina, gli altri inviano solo le proprie azioni. Non servono tabelle, solo un canale Realtime.

1. Crea un progetto gratuito su [supabase.com](https://supabase.com) (o usa quello di un altro tuo gioco).
2. *Project Settings → API*: copia **Project URL** e **anon public key**.
3. Mettile in `js/config.js`:
   ```js
   export const CONFIG = {
     SUPABASE_URL: 'https://xxxx.supabase.co',
     SUPABASE_ANON_KEY: 'eyJhbGciOi...',
   };
   ```
   oppure incollale nel gioco in *⚙️ Impostazioni online* (restano salvate nel browser).
4. Uno preme **Crea stanza**, gli altri inseriscono il codice di 4 lettere e premono **Entra**.

La anon key è pensata per stare nel codice client: con il solo Realtime broadcast non dà accesso a nessun dato.

**Test senza Supabase:** spunta *"Modalità test: stanza tra schede"* e apri il gioco in due schede dello stesso browser.

## Pubblicare su GitHub Pages

```bash
git init
git add .
git commit -m "feat: panino panic"
git branch -M main
git remote add origin https://github.com/<tuo-utente>/PaninoPanic.git
git push -u origin main
```

Poi nel repository: *Settings → Pages → Source: Deploy from a branch → main / (root)*. Il gioco sarà su `https://<tuo-utente>.github.io/PaninoPanic/`.

Non c'è nessun build: è tutto HTML + ES modules. Three.js e supabase-js sono già inclusi in `lib/`.

## Sviluppo locale

```bash
python3 -m http.server 8000   # poi apri http://localhost:8000
npm test                      # test della simulazione (Node 20+)
```

## Struttura

| File | Contenuto |
|---|---|
| `js/data.js` | Layout del locale, ricette, tempi, clienti, eventi, potenziamenti |
| `js/sim.js` | Simulazione di gioco (gira sull'host, senza DOM) |
| `js/net.js` | Trasporti: Supabase Realtime, schede del browser, solo |
| `js/world.js` | Locale 3D statico |
| `js/models.js` | Modelli cartoon (cibo, personaggi, attrezzi) |
| `js/render.js` | Sincronizza lo stato con la scena 3D, particelle, fumetti |
| `js/player.js` | Controlli in prima persona, collisioni, mira |
| `js/hud.js` | Interfaccia, ticket, resoconto, negozio |
| `js/audio.js` | Effetti e musica generati con WebAudio |
| `js/main.js` | Avvio, lobby, rete, loop di gioco |
