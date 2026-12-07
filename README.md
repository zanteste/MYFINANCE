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

Senza credenziali Supabase i dati sono conservati nel localStorage del browser, su questo dispositivo e profilo. La modalità locale non sincronizza i dispositivi. L'archivio reale resta separato dalla demo, che chiede conferma per caricamento e rimozione. Con Supabase configurato, autenticazione e sessioni usano cookie SSR; al primo accesso occorre scegliere esplicitamente tra importare la copia locale e usare la cloud. L'import crea prima un backup JSON e mostra il riepilogo. La sincronizzazione controlla le revisioni e segnala i conflitti invece di sovrascriverli senza avviso. La modalità demo resta solo locale e non viene inviata alla cloud.

Nelle Impostazioni puoi esportare un backup completo JSON e un CSV dei movimenti. Conserva il JSON in un luogo sicuro e aggiornalo dopo le modifiche importanti. La perdita del profilo/browser senza backup non è recuperabile.

## Calendario stipendiale

La data accredito standard è il 27; weekend, festività nazionali italiane e Pasquetta anticipano l'accredito al precedente giorno lavorativo. Puoi aggiungere festività locali o aziendali. Gli override sono date `YYYY-MM-DD=YYYY-MM-DD`. Periodo corrente, prossimo accredito, storico e assegnazione dei movimenti usano la stessa funzione centrale; i periodi sono `[accredito, giorno precedente l'accredito successivo]`. Tutte le date operative sono interpretate come date locali, senza conversioni UTC nei calcoli di calendario.

## Supabase Auth e sincronizzazione

L'app conserva le credenziali reali fuori dal repository. In `.env.local` usa solo URL e chiave publishable/anon:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

La chiave legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` è accettata come fallback. Non usare mai `service_role` o secret key in variabili `NEXT_PUBLIC_*`.

La migrazione locale attuale è `supabase/migrations/202612070001_finance_state.sql`. Crea soltanto `public.finance_state`: un documento JSONB per utente, con RLS, lettura limitata al proprietario e scrittura esclusivamente tramite RPC con revisione ottimistica. Le precedenti migrazioni relazionali sono state rimosse dalla sequenza v1; una possibile evoluzione relazionale è documentata in `docs/schema-relazionale-futuro.md`. Non ho applicato migrazioni a un progetto Supabase reale.

`finance_state` è l'unica fonte cloud v1. La sincronizzazione è per singolo documento con polling e conflitto esplicito; non usa Realtime o notifiche push. L'RPC valida forma e importi e lega ogni lettura/scrittura a `auth.uid()`. La funzione di eliminazione richiede la password corrente verificata di nuovo e una conferma testuale; rimuove prima lo stato e poi l'identità Auth. Conserva backup JSON locali: il piano Free di Supabase non include backup automatici e può sospendere progetti inattivi. [Piano e limiti Supabase Free](https://supabase.com/pricing), [pausa per inattività](https://supabase.com/docs/guides/platform/free-project-pausing), [backup Free](https://supabase.com/kb/faqs/platform/free-plan-backups).

L'esportazione JSON è il backup portabile. Prima di importare viene chiesto un riepilogo e viene scaricata una copia dell'archivio corrente; l'importazione non cancella la copia locale. Procedura completa e limiti sono in [`docs/backup-ripristino.md`](docs/backup-ripristino.md). I test SQL pgTAP sono in `supabase/tests/database/finance_state_rls_test.sql`; richiedono un database locale Supabase e non creano utenti sul progetto remoto.

In Authentication abilita email/password, imposta Site URL e Redirect URLs per `http://localhost:3000/auth/callback` e per il dominio Vercel. Il link email usa il callback PKCE; verifica le impostazioni del template email e prova conferma e recupero password dopo aver configurato il progetto. La registrazione può rimanere limitata/disabilitata dal dashboard quando l'account personale è stato creato.

Da Impostazioni è disponibile la cancellazione account: richiede conferma esplicita e usa una funzione SQL che può eliminare soltanto l'utente restituito da `auth.uid()`. Le righe cloud collegate sono eliminate tramite FK `ON DELETE CASCADE`; i backup scaricati e la cache locale non vengono cancellati. La funzione è predisposta nella migrazione, ma va verificata sul progetto Supabase prima dell'uso quotidiano.

## GitHub e deploy gratuito

Il repository è privato: https://github.com/zanteste/MYFINANCE. GitHub Free supporta repository privati per account personali ([piani GitHub](https://docs.github.com/en/get-started/learning-about-github/githubs-plans)). Per l'hosting è previsto solo Vercel Hobby: è gratuito per uso personale/non commerciale, ha limiti di quota e non va convertito a Pro o trial ([Vercel Hobby](https://vercel.com/docs/plans/hobby)). Non ho creato un progetto Vercel né fatto deploy.

Procedura manuale, dopo aver verificato account, piano Hobby e RLS: importa il repository privato in Vercel, seleziona Next.js e la branch `main`, imposta `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `NEXT_PUBLIC_SITE_URL` sia per Preview sia per Production; registra i redirect URL Supabase per i domini di preview e produzione; controlla la build Preview e i flussi Auth prima di promuovere a Production. Non aggiungere service-role key. Non attivare upgrade, trial o componenti a pagamento. Vercel Hobby è limitato a progetti personali/non commerciali.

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
