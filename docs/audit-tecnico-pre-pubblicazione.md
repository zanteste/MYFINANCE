# MYFINANCE — Audit tecnico pre-pubblicazione

**Data:** 7 dicembre 2026  
**Ambito:** analisi del codice locale e dei controlli locali. Nessuna connessione o modifica al progetto Supabase remoto.

## Esito

La sincronizzazione Supabase è implementata nel codice, ma non risulta verificata contro il progetto remoto. Con le migrazioni non applicate, l’app non può ancora usare `finance_state` in modo operativo. L’archivio locale continua inoltre a essere scritto anche quando la cloud è attiva.

## Funzionalità operative nel codice

### Caricamento e salvataggio dei dati

All’avvio l’app carica prima `localStorage` e lo aggiorna a ogni modifica. Con Supabase configurato, la pagina richiede l’accesso; poi legge `finance_state` e mostra una schermata di scelta. Solo dopo la scelta esplicita usa la copia cloud o importa quella locale. Una volta attivata, la cloud viene aggiornata tramite RPC, mentre `localStorage` resta una copia sul dispositivo.

Riferimenti: [page.tsx](../src/app/page.tsx), [finance-app.tsx](../src/app/finance-app.tsx), [use-finance-sync.ts](../src/app/use-finance-sync.ts).

### RPC e revisioni

La lettura usa `SELECT payload, revision, updated_at`; il salvataggio passa solo da `save_finance_state`, con revisione attesa. La RPC crea la prima riga per `auth.uid()` alla revisione 1 e rifiuta una revisione obsoleta. L’app segnala il conflitto invece di applicare una strategia “vince l’ultima scrittura”.

Riferimenti: [finance-sync.ts](../src/lib/finance-sync.ts), [migrazione finance_state](../supabase/migrations/202612070001_finance_state.sql).

### Associazione dell’account

La registrazione Auth crea l’utente, ma non crea automaticamente una riga `finance_state`. La riga viene creata al primo salvataggio o importazione cloud autenticata; la RPC ricava il proprietario da `auth.uid()`, senza fidarsi di un ID fornito dal client. Questa è l’associazione prevista dal codice, non una verifica del tuo utente remoto.

### Autenticazione e sessioni

Sono implementati login, registrazione, recupero password, callback e logout con client SSR/browser distinti e cookie gestiti da middleware.

Riferimenti: [auth/actions.ts](../src/app/auth/actions.ts), [middleware.ts](../middleware.ts), [client.ts](../src/lib/supabase/client.ts), [server.ts](../src/lib/supabase/server.ts).

### Modalità demo

La demo usa chiavi `localStorage` distinte, chiede conferma e sospende letture e scritture cloud mentre è attiva. La rimozione elimina la chiave demo e ricarica l’archivio reale.

Riferimenti: [store.ts](../src/lib/store.ts), [finance-app.tsx](../src/app/finance-app.tsx).

### Chiavi e file locali

La configurazione usa soltanto URL e chiave publishable/anon; nel codice controllato non sono state trovate chiavi `service_role` o secret. `.env.local` è escluso da Git e non è tracciato. I valori del file non sono stati letti né riportati.

## Implementato ma non verificato sul progetto remoto

- Che il tuo account appena registrato riesca davvero a leggere e creare la propria riga `finance_state`.
- Login, callback email, logout e persistenza effettiva dei cookie sul progetto appena creato.
- Salvataggi, revisioni e conflitti tra due dispositivi contro il database remoto.
- Configurazione degli URL di redirect Auth e comportamento dell’app su Vercel.

Queste verifiche richiedono schema e RPC presenti sul progetto remoto e una sessione autenticata reale. Durante l’audit il database remoto non è stato contattato né modificato.

## Problemi da risolvere prima della pubblicazione cloud

1. **Migrazione non applicata.** Finché `finance_state` e le RPC non esistono sul progetto remoto, il caricamento cloud fallirà. Il primo accesso non crea da solo la riga; occorre poi inizializzare o importare l’archivio dalla schermata di configurazione.
2. **Archivio locale non associato all’utente.** La chiave reale è unica per browser, non per account Supabase. L’app passa a `FinanceApp` l’email, non l’UUID; quindi un secondo account usato sullo stesso browser potrebbe vedere la copia locale precedente e scegliere di importarla nel proprio cloud. Prima di pubblicare per uso multi-account o su dispositivi condivisi, la cache locale va associata all’ID utente e va impedita l’importazione di una copia appartenente a un altro account.
3. **URL di produzione.** `NEXT_PUBLIC_SITE_URL` ricade su `http://localhost:3000` se non impostato. Su Vercel va configurato per Preview e Production insieme agli URL consentiti in Supabase Auth; altrimenti i link di conferma e recupero password possono puntare all’indirizzo sbagliato.
4. **Indicatore cloud potenzialmente fuorviante.** Gli errori temporanei del controllo cloud ogni 30 secondi vengono ignorati e lo stato può restare “Cloud sincronizzato”. Le scritture successive rilevano gli errori, ma nel frattempo l’indicatore non comunica l’interruzione.
5. **Verifica Vercel incompleta.** In questo audit non è stata eseguita una build di produzione né un deploy Preview; la compatibilità runtime e i redirect vanno verificati prima di promuovere la versione.

Riferimento alla configurazione URL: [config.ts](../src/lib/supabase/config.ts).

## Controlli locali eseguiti

- `npm test`: **27 test superati**, inclusi mock per RPC/revisioni, isolamento demo, dati JSON e conflitti.
- `npm run typecheck`: superato.
- `npm run lint`: superato.
- I test SQL pgTAP erano risultati **35/35 superati sullo stack locale** nel controllo precedente; non sono test sul database remoto.
- Nessuna modifica, migrazione, operazione su dati personali, commit o push durante questo audit.
- La working tree conteneva modifiche preesistenti, non toccate durante l’audit.
