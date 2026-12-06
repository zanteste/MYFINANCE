# MYFINANCE

Applicazione personale per finanze, movimenti e calendario stipendiale italiano. Interfaccia italiana, EUR, tema scuro e layout responsive.

## Avvio locale

Richiede Node.js 22.13 o successivo (il runner dei test usa il supporto nativo TypeScript di Node).

```bash
npm install
npm run dev
```

Apri http://localhost:3000. Per una compilazione di rilascio usa `npm run build`, poi `npm start`. `npm run lint` esegue il controllo TypeScript; `npm test` esegue i test unitari del calendario e delle formule.

## Dati e privacy

Senza credenziali Supabase i dati sono conservati nel localStorage del browser, su questo dispositivo e profilo. La modalità locale è operativa ma non fornisce autenticazione o sincronizzazione fra dispositivi. L'archivio reale resta invariato quando attivi la modalità demo: demo e dati reali usano chiavi localStorage separate. Da Impostazioni puoi caricare o rimuovere i dati sintetici; entrambe le operazioni chiedono conferma. La modalità demo mostra un contrassegno nell'interfaccia. L'app non usa API bancarie o prezzi di mercato.

Nelle Impostazioni puoi esportare un backup completo JSON e un CSV dei movimenti. Conserva il JSON in un luogo sicuro e aggiornalo dopo le modifiche importanti. La perdita del profilo/browser senza backup non è recuperabile.

## Calendario stipendiale

La data accredito standard è il 27; weekend, festività nazionali italiane e Pasquetta anticipano l'accredito al precedente giorno lavorativo. Puoi aggiungere festività locali o aziendali. Gli override sono date `YYYY-MM-DD=YYYY-MM-DD`. Periodo corrente, prossimo accredito, storico e assegnazione dei movimenti usano la stessa funzione centrale; i periodi sono `[accredito, giorno precedente l'accredito successivo]`. Tutte le date operative sono interpretate come date locali, senza conversioni UTC nei calcoli di calendario.

## Supabase (predisposto)

1. Crea un progetto Supabase privato.
2. Copia `.env.example` in `.env.local` e configura `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable/anon, mai service-role).
3. Applica `supabase/migrations/202612060001_initial_schema.sql` tramite Supabase CLI o SQL Editor.
4. Abilita provider email/password in Authentication e limita signup secondo le tue esigenze.
5. Riavvia Next.js.

Lo schema PostgreSQL usa `numeric` per importi, relazioni esplicite e RLS sulle tabelle utente. Le chiavi pubbliche non sostituiscono le policy RLS. L'app attuale usa ancora localStorage: l'adattatore Supabase e lo schema sono predisposti, ma login/sincronizzazione remota non sono attivi finché non viene implementato e verificato il passaggio completo di autenticazione e repository. Non inserire dati personali su hosting pubblico prima di abilitare autenticazione e sincronizzazione protetta.

## Deploy

Su Vercel o altro host compatibile Next.js: collega repository privato, configura variabili solo dopo aver verificato la modalità remota, build `npm run build`, avvio `npm start`. HTTPS richiesto per accesso sicuro. La build locale non richiede Supabase.

## Funzioni

- Dashboard patrimoniale, periodo stipendiale, grafici e categorie.
- Movimenti CRUD, ricerca, filtro tipologia, paginazione, note e ricorrenza descrittiva.
- Entrate, uscite condivise, giroconti e registrazioni per investimenti/risparmio/rate.
- Conti, riconciliazione saldi e conti di destinazione.
- Budget generale e limiti per categoria.
- Fondo emergenza e fondi pianificati.
- PAC MSCI World / Global Aggregate Bond / FTSE India e monitoraggio portafoglio manuale.
- Debiti, pagamenti, interessi e simulazione indicativa.
- Storico e report CSV.
