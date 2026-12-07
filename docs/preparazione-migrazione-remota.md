# Preparazione migrazione Supabase remota — MYFINANCE

**Data controllo:** 7 dicembre 2026
**Stato:** verifiche e dry-run completati; migrazione non applicata.
**Perimetro:** progetto `myfinance` identificato tramite Supabase CLI autenticata. Nessun accesso al vecchio progetto.

## 1. Identità del progetto

| Campo | Valore verificato |
| --- | --- |
| Nome esatto | `myfinance` |
| Project Ref | `ycbfntthouabvsfwvddx` |
| Regione API | `eu-central-1` |
| Regione visualizzata | Frankfurt |
| Stato | `ACTIVE_HEALTHY` |
| Ambiente del database | `production` |
| CLI | Supabase CLI 3.5.0 |

Il Project Ref è stato selezionato dall’elenco dei progetti dell’account CLI usando il nome esatto `myfinance`; i comandi che hanno interrogato il database hanno inoltre riportato il nome e lo stesso Ref come target. Le operazioni remote hanno specificato esplicitamente `--remote=ycbfntthouabvsfwvddx` per non dipendere dal collegamento locale.

La CLI ha mostrato durante `projects list` l’avviso che il repository non ha un Ref locale collegato. Non è stato eseguito `supabase link`: i controlli hanno usato sempre il Ref esplicito sopra, verificato sul progetto corretto.

## 2. Piano e vincoli economici

La CLI `projects list` ha esposto nome, Ref, regione e stato, ma non il piano di fatturazione. Non ho quindi potuto verificare indipendentemente dal dashboard che il progetto sia sul piano Free.

Non sono stati eseguiti upgrade, attivati add-on, trial o servizi a pagamento. I controlli SQL sono stati in sola lettura; il dump e il dry-run non hanno modificato il database. Prima dell’applicazione occorre verificare nel dashboard che il progetto sia ancora sul piano Free.

## 3. Cronologia e stato remoto

La lettura `supabase migration list --remote=ycbfntthouabvsfwvddx` ha riportato:

| Migrazione | Stato locale | Stato remoto |
| --- | --- | --- |
| `202612070001_finance_state.sql` | Presente, versione `202612070001` | Non applicata |

La tabella di cronologia `supabase_migrations.schema_migrations` non esiste nel database remoto. La lista non ha mostrato migrazioni applicate.

Una query SQL `--read-only` ha verificato il baseline degli schemi interessati dalla migrazione:

| Verifica | Risultato |
| --- | --- |
| Schema `public` | Presente |
| Schema `private` | Assente |
| Tabelle applicative in `public` e `private` | Nessuna |
| `public.finance_state` | Assente |
| Cronologia migrazioni | Assente |
| Conteggio aggregato di utenti Auth | 1 |

Il contenuto della riga Auth non è stato letto. Non verranno eliminati o modificati utenti Auth. Con nessuna tabella applicativa negli schemi verificati e senza `finance_state`, non risultano dati finanziari applicativi da preservare nel database. L’account Auth esistente resta invece intatto.

Il catalogo read-only (nome progetto/Ref, regione, schemi/tabelle presenti, esistenza di `finance_state`, presenza cronologia e conteggio Auth aggregato) è stato salvato fuori dal repository in:

```text
/private/tmp/myfinance-pre-migration-20261207/baseline.json
```

Questo è un manifest metadata-only, non un dump completo del database.

## 4. Backup

È stato tentato il dump dello schema con il comando:

```bash
npx supabase db dump --remote=ycbfntthouabvsfwvddx --file /private/tmp/myfinance-pre-migration-20261207/schema.sql
```

Il dump **non è riuscito**: `pg_dump` 15.20 ha rifiutato il database PostgreSQL 17.12 per incompatibilità di versione. Il file vuoto prodotto dal tentativo è stato rimosso. Non è stato creato un dump né dello schema né dei dati.

### Preparazione del client compatibile

- Immagine ufficiale Docker verificata: `docker.io/library/postgres:17`.
- Digest locale dell’immagine: `sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`.
- Versione verificata nel container: `pg_dump (PostgreSQL) 17.12 (Debian 17.12-1.pgdg13+1)`.
- È stato predisposto fuori dal repository lo script `/private/tmp/myfinance-pre-migration-20261207/create-postgresql17-dumps.sh`. `bash -n` è superato.
- Lo script richiede in input nascosto la connection string Session Pooler copiata dal dashboard del progetto corretto. Verifica username `postgres.ycbfntthouabvsfwvddx`, porta `5432`, database `postgres` e host pooler; non mostra né scrive la credenziale. Non invoca la Management API e non cambia password o configurazioni remote.
- L’accesso diretto con password non è stato eseguito perché la password del database non è disponibile nell’ambiente locale. La credenziale non è stata richiesta in chat.

### Stato dei dump e perimetro

**I dump non sono ancora stati creati.** Occorre eseguire localmente lo script sopra, fornendo la connection string tramite il prompt nascosto. Lo script genera `schema-postgresql17.sql` e `data-postgresql17.sql` solo se non esistono già, usa PostgreSQL 17.12 e prova entrambi i file ripristinandoli in un container PostgreSQL temporaneo locale. Il salvataggio definitivo avviene solo dopo il ripristino riuscito; i file restano in `/private/tmp/myfinance-pre-migration-20261207/` con permessi restrittivi.

Il comando limita esplicitamente il dump allo schema `public` (`--schema=public`). Di conseguenza `auth` è **escluso**, così come ogni schema diverso da `public`, incluse le tabelle interne Supabase e gli schemi che il server potrebbe esporre; `private` era assente al controllo iniziale. Il conteggio Auth aggregato era 1, ma nessun dato Auth è stato letto o esportato. È un backup logico mirato agli oggetti applicativi in `public`, non un backup integrale degli schemi gestiti da Supabase. Se occorre preservare Auth, usare il backup/export ufficiale appropriato senza modificare utenti.

Il baseline metadata-only non sostituisce i dump. Fino alla loro creazione e validazione, il prerequisito backup rimane **bloccante** e la migrazione non va applicata.

## 5. Dry-run

È stato eseguito il dry-run sul target esplicito:

```bash
npx supabase db push --remote=ycbfntthouabvsfwvddx --dry-run
```

Risultato:

- Target riconosciuto: progetto `myfinance`, Ref `ycbfntthouabvsfwvddx`, ambiente `production`.
- Dry-run confermato: nessuna migrazione inviata al database.
- Unico file proposto: `202612070001_finance_state.sql`.
- Seed: nessuno.
- Ruoli aggiuntivi: nessuno.

La migrazione corrisponde al file locale `supabase/migrations/202612070001_finance_state.sql`. Non sono state applicate istruzioni SQL.

## 6. Modifiche remote e sicurezza

- Nessuna migrazione applicata.
- Nessuna tabella, policy o funzione remota creata o modificata.
- Nessun utente Auth creato, eliminato o modificato.
- Nessun dato finanziario letto; le query hanno restituito solo metadati e conteggi aggregati.
- Nessuna credenziale, password, chiave o token inserito nel repository o in questo rapporto.
- Nessun backup è stato salvato in Git.
- Nessun commit o push eseguito.

La CLI ha segnalato anche che `auth.email.enable_signup` è deprecato e sarà rimosso in una versione futura. Non è stata modificata la configurazione Auth.

## 7. Punti da completare prima dell’applicazione

| Elemento | Stato / azione richiesta |
| --- | --- |
| Identità progetto e regione | Verificate; usare solo il Ref riportato sopra. |
| Database nuovo senza tabelle finanziarie | Verificato per `public` e `private`; un account Auth presente è stato lasciato intatto. |
| Migrazione remota | Non applicata. |
| Dry-run | Superato; propone solo la migrazione richiesta. |
| Piano Supabase Free | Non leggibile dalla CLI usata; verificare nel dashboard prima di proseguire. |
| Backup applicativo PostgreSQL 17 | Client ufficiale verificato e procedura locale predisposta; dump non ancora creati perché serve la connection string Session Pooler con password, da immettere solo nel prompt nascosto. `auth` e ogni schema fuori da `public` sono esclusi. |

L’applicazione effettiva richiederà ancora un’autorizzazione separata. Prima di applicare è inoltre necessario completare e validare i dump locali, poi confermare nel dashboard il piano Free. Nessun dump remoto è stato eseguito in questo aggiornamento e nessuna modifica remota è stata fatta.
