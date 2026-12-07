# Preparazione migrazione Supabase remota

## Stato

Questa è una revisione preparatoria. Non sono stati eseguiti collegamenti al progetto Supabase remoto, backup remoti, dry-run remoti o applicazioni SQL.

La migrazione locale [`202612070001_finance_state.sql`](../supabase/migrations/202612070001_finance_state.sql) è l'unica migrazione presente. Lo stato Git al momento della revisione mostrava una modifica locale precedente:

```text
 M supabase/tests/database/finance_state_rls_test.sql
```

## Compatibilità e dipendenze

La migrazione è predisposta per un nuovo database Supabase PostgreSQL. Dipende da oggetti standard Supabase Auth:

- schema `auth` e tabella `auth.users`;
- funzioni `auth.uid()` e `auth.jwt()`;
- ruoli `anon` e `authenticated`.

Usa inoltre `jsonb`, `plpgsql` e funzioni `pg_catalog`, senza richiedere estensioni o ruoli personalizzati. Il ruolo che applica la migrazione deve avere i privilegi necessari per creare oggetti in `public` e `private`, configurare privilegi e policy e riferirsi ad `auth.users`.

## Oggetti creati o modificati

| Oggetto | Operazione ed effetto |
| --- | --- |
| `public.finance_state` | Creata vuota con colonne `user_id`, `revision`, `payload`, `updated_at`; `user_id` è PK e FK verso `auth.users(id) ON DELETE CASCADE`. Include vincoli su revisione e tipo JSON. |
| PK e FK della tabella | PostgreSQL crea l'indice della chiave primaria e il vincolo `finance_state_user_id_fkey`. Non è aggiunto un indice separato perché la FK coincide con la PK. |
| RLS su `public.finance_state` | Attivata. |
| Policy `finance state owner read` | Consente `SELECT` solo quando `user_id = auth.uid()`. Non ci sono policy client per `INSERT`, `UPDATE` o `DELETE`. |
| Privilegi di `public.finance_state` | Revoca dei privilegi a `PUBLIC`, `anon` e `authenticated`; concessione del solo `SELECT` ad `authenticated`. |
| Schema `private` | Creato se non esiste. Se fosse già presente, la migrazione ne revoca i privilegi a `PUBLIC`, `anon` e `authenticated`. |
| `private.valid_iso_date(text)` | Funzione di validazione delle date; accesso client revocato. |
| `private.valid_finance_payload(jsonb)` | Funzione di validazione della struttura e dei valori del documento; accesso client revocato. |
| `public.save_finance_state(bigint, jsonb)` | RPC `SECURITY DEFINER` con `search_path` vuoto; salva solo per `auth.uid()` e applica il controllo di revisione. Esecuzione concessa solo ad `authenticated`. |
| `public.delete_my_account(text)` | RPC `SECURITY DEFINER` con `search_path` vuoto; elimina solo l'identità di `auth.uid()` dopo autenticazione recente e conferma esplicita. Esecuzione concessa solo ad `authenticated`. |

La migrazione SQL non inserisce dati finanziari o demo. Le istruzioni `INSERT` sono nel corpo della RPC di salvataggio e vengono eseguite solo quando l'app effettua una scrittura. Non vengono create tabelle `profiles` o tabelle relazionali. Al primo `db push`, Supabase CLI può creare anche la propria tabella di cronologia `supabase_migrations.schema_migrations`.

Le funzioni sono dichiarate `CREATE OR REPLACE`: in un database davvero nuovo non dovrebbero sostituire funzioni preesistenti. La migrazione non è idempotente per la tabella e la policy: non va eseguita manualmente e poi di nuovo tramite CLI.

## Separazione locale e remota

[`supabase/config.toml`](../supabase/config.toml) configura lo stack locale: porta PostgreSQL `54322` e URL di Auth `localhost`. `project_id = "myfinance"` è un identificatore dello stack locale, non un collegamento al progetto remoto.

`.env.local` configura l'app locale con URL e chiavi pubbliche Supabase, ma è escluso da Git e non è tracciato. Il Project Ref remoto va preso dal dashboard; non va dedotto dal nome `myfinance`. I test pgTAP eseguiti in precedenza hanno indicato come target `127.0.0.1:54322`.

## Procedura proposta: comandi non ancora eseguiti

Sostituire `<PROJECT_REF>` con il Project Ref mostrato nel dashboard Supabase. L'autenticazione CLI richiede un Personal Access Token; alcune operazioni possono anche richiedere la password database. Inserire le credenziali solo nel prompt CLI, mai in chat o nei file versionati.

```bash
npx --yes --package supabase@3.5.0 supabase login
npx --yes --package supabase@3.5.0 supabase migration list --remote=<PROJECT_REF>
```

Prima del push, predisporre un dump di schema e uno dei dati:

```bash
mkdir -p backups
npx --yes --package supabase@3.5.0 supabase db dump --remote=<PROJECT_REF> --file backups/myfinance-pre-migration-schema.sql
npx --yes --package supabase@3.5.0 supabase db dump --remote=<PROJECT_REF> --data-only --file backups/myfinance-pre-migration-data.sql
```

I file di backup possono contenere dati finanziari: custodirli privatamente, preferibilmente su supporto cifrato, e non aggiungerli a Git. La CLI esclude dal dump standard gli schemi Supabase gestiti, tra cui `auth`; questi dump non sono quindi un backup completo delle identità o delle impostazioni Auth.

Anteprima delle migrazioni che verrebbero applicate:

```bash
npx --yes --package supabase@3.5.0 supabase db push --dry-run --remote=<PROJECT_REF>
```

Dopo aver controllato cronologia, backup e anteprima, e soltanto dopo autorizzazione esplicita, il comando di applicazione sarebbe:

```bash
npx --yes --package supabase@3.5.0 supabase db push --remote=<PROJECT_REF>
```

Non applicare manualmente lo stesso SQL prima del `db push`, altrimenti la cronologia Supabase potrebbe non corrispondere allo schema remoto.

## Verifiche successive proposte

Dopo l'applicazione autorizzata, controllare:

1. La cronologia con `supabase migration list --remote=<PROJECT_REF>`.
2. Esistenza di `public.finance_state`, PK/FK, RLS, policy e RPC.
3. Privilegi effettivi: `authenticated` può leggere tramite RLS, ma non scrivere direttamente; `anon` non può accedere.
4. I 35 test pgTAP sullo stack locale pulito e un test funzionale autenticato dopo l'approvazione.

I test con utenti sintetici vanno eseguiti solo sul database locale, non sul progetto remoto.

## Autorizzazioni richieste

Prima di qualunque collegamento remoto o comando che lo contatta, serve autorizzazione per:

- autenticare Supabase CLI;
- leggere cronologia migrazioni remota;
- creare e scaricare i dump di backup;
- eseguire il `dry-run` remoto.

L'applicazione effettiva con `db push` è un'operazione distinta che modifica lo schema remoto e richiede una tua approvazione esplicita separata. In questa fase non è stata eseguita nessuna di queste operazioni.

## Note aperte

- `docs/revisione-sicurezza-migrazioni-supabase.md` riporta ancora 34 asserzioni; il file SQL di test attuale ne contiene 35.
- La CLI ha segnalato che `auth.email.enable_signup` in `supabase/config.toml` è deprecato. Non è un blocco della migrazione, ma la configurazione locale andrà aggiornata separatamente.

## Riferimenti Supabase

- [Deploy database migrations](https://supabase.com/docs/guides/deployment/database-migrations)
- [Supabase CLI: `db push` e `db dump`](https://supabase.com/docs/reference/cli/supabase-config)
- [Comandi contro progetti locali e hosted](https://supabase.com/docs/guides/local-development/local-and-hosted-projects)
