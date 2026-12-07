# Revisione sicurezza Supabase · cloud v1

## Stato e decisioni

La prima versione cloud ha `public.finance_state` come unica fonte di dati finanziari. `profiles` e le tabelle relazionali non sono create: Auth è già la fonte dell'identità e il client persiste l'intero modello tramite archivio JSON. L'eventuale schema relazionale futuro è descritto separatamente in [`schema-relazionale-futuro.md`](schema-relazionale-futuro.md).

La sola migrazione attiva è [`202612070001_finance_state.sql`](../supabase/migrations/202612070001_finance_state.sql). La precedente coppia di migrazioni relazionali è stata rimossa dalla sequenza locale. Non è stato applicato SQL remoto né creato alcun utente remoto.

## Schema e relazioni

| Tabella | Campi | Relazione |
| --- | --- | --- |
| `public.finance_state` | `user_id uuid` PK, `revision bigint`, `payload jsonb`, `updated_at timestamptz` | `user_id → auth.users(id) ON DELETE CASCADE` |

Vincoli: una riga per identità, revisione intera nell'intervallo sicuro JS, payload JSON di tipo object. La PK indicizza `user_id`; la FK usa l'indice della chiave primaria Auth. Non esistono tabelle profilo o FK con `RESTRICT` nella v1. La cancellazione account rimuove prima la riga finanziaria, poi l'identità Auth.

## RLS e privilegi

RLS è attiva. L'unica policy è `finance state owner read`, `FOR SELECT TO authenticated USING ((select auth.uid()) = user_id)`. Non ci sono policy client per `INSERT`, `UPDATE` o `DELETE`.

I privilegi tabella vengono revocati a `PUBLIC`, `anon` e `authenticated`, quindi viene concesso solo `SELECT` ad `authenticated`. In pratica:

| Ruolo | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| `authenticated` via tabella | Sì, sola riga proprietaria | No | No | No |
| `anon` via tabella | No | No | No | No |
| `authenticated` via RPC | `save_finance_state` salva il documento utente corrente | — | — | `delete_my_account` elimina solo la propria identità, con riautenticazione |

`save_finance_state` e `delete_my_account` sono funzioni `SECURITY DEFINER` con `search_path = ''`, privilegi espliciti e `auth.uid()`; l'esecuzione è revocata a `PUBLIC`/`anon` e concessa solo ad `authenticated`. Nessun parametro RPC può scegliere il proprietario. La validazione rifiuta i campi owner nel JSON.

## RPC e concorrenza

- `save_finance_state(p_expected_revision, p_payload)`: con revisione `0` crea soltanto se la riga non esiste; con revisione positiva aggiorna soltanto se coincide con quella corrente. Ogni scrittura riuscita incrementa la revisione. Gara o copia obsoleta restituisce SQLSTATE `40001`, tradotto dal client in conflitto esplicito, senza last-write-wins.
- `delete_my_account(p_confirmation)`: richiede `auth.uid()`, frase esatta `ELIMINA MYFINANCE` e `auth_time` entro cinque minuti. L'action server verifica la sessione con `getUser()`, ripete `signInWithPassword` usando la password appena inserita e controlla che l'ID Auth sia rimasto identico prima di invocare la RPC. Dopo la cancellazione chiude la sessione locale e reindirizza alla pagina di accesso; le pagine protette ricontrollano l'identità con `getUser()`.

La cancellazione Auth può lasciare JWT di accesso già emessi validi fino alla loro scadenza; la riga dati viene però cancellata immediatamente e le policy richiedono l'identità dell'utente. La sessione locale del browser viene rimossa. L'invalidazione immediata di ogni JWT su tutti i dispositivi non è garantita da questo client; resta una limitazione da verificare nel progetto dopo l'applicazione approvata.

## Validazione del payload

La RPC limita il documento a 5 MiB e controlla le strutture principali, gli array e i campi numerici usati dall'app, tipi, intervalli di importi, date e campi proprietario vietati. `parseFinanceData` applica controlli paralleli a import JSON e dati letti dal cloud: date reali, numeri finiti, ID duplicati, relazioni dei pagamenti ricorrenti e dimensione massima. Lo schema è compatibile con il modello locale attuale e conserva i default per alcuni campi aggiunti successivamente.

## Dati Auth e profili

Non viene mantenuta una tabella `profiles`: non serve alle schermate né alla persistenza v1 e una seconda tabella creerebbe una relazione inutile. Non c'è trigger di profilo da proteggere. Auth signup e gestione password restano Supabase Auth; nessun dato finanziario è inserito nei metadata del profilo.

## Segreti e frontend

Il browser usa soltanto URL Supabase e chiave publishable/anon. Client SSR/browser separati leggono le variabili pubbliche richieste. Non è definita né importata una service-role o secret key nel codice frontend; `.env.local` è escluso da Git tramite `.gitignore`. La verifica finale include scansione dei sorgenti e controllo che il file locale sia ignorato senza stampare i valori.

## Test preparati e limiti

Il file [`finance_state_rls_test.sql`](../supabase/tests/database/finance_state_rls_test.sql) contiene 34 asserzioni pgTAP: due utenti Auth sintetici e ruolo anonimo, lettura isolata, CRUD negato/ammesso, owner tampering, validazione, RPC e revisioni, autenticazione recente e cancellazione. Le fixture sono dentro una transazione che termina con rollback. È un test per database locale, non per il progetto remoto.

I test TypeScript coprono parsing, import/export, RPC client, conflitto tra due dispositivi e controlli statici sulla migrazione. Finché non c'è PostgreSQL locale/Supabase CLI, le asserzioni SQL non possono essere eseguite qui: un test statico non equivale a verifica runtime di PostgreSQL o RLS. Nessun test automatico deve essere eseguito sul progetto remoto.

## Backup e ripristino

La v1 non configura backup database automatici. L'utente deve conservare l'esportazione JSON fuori dal browser. Import e ripristino con riepilogo, validazione e backup dello stato corrente sono descritti in [`backup-ripristino.md`](backup-ripristino.md). I backup contengono dati finanziari in chiaro e vanno custoditi privatamente.

## Prima di approvare l'applicazione remota

1. Eseguire la migrazione e i test in una istanza locale pulita con Supabase CLI/Docker.
2. Controllare i privilegi effettivi e i risultati pgTAP; testare la registrazione Auth, la conferma email e la cancellazione con una sessione appena riautenticata.
3. Solo dopo l'approvazione esplicita, applicare la stessa migrazione al progetto remoto; non eseguire test distruttivi o creare utenti di test nel progetto dell'utente.

Per il modello RLS, il test DB e la semantica delle sessioni: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [test database/pgTAP](https://supabase.com/docs/guides/database/testing), [test RLS](https://supabase.com/docs/guides/database/postgres/testing-row-level-security), [signOut e scope](https://supabase.com/docs/reference/javascript/auth-signout).
