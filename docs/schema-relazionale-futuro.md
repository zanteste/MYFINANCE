# Schema relazionale futuro MYFINANCE — non applicare

Questo documento conserva il modello relazionale inizialmente considerato, per un’eventuale futura fase. **Non fa parte delle migrazioni attive, non viene creato e l’app non lo usa.** La prima versione cloud usa esclusivamente `finance_state`, con un payload JSON per utente autenticato.

Prima di introdurre queste tabelle occorrerà decidere quali dati normalizzare, migrare i payload con backup, testare le policy e definire una strategia di compatibilità.

## Tabelle potenziali

| Tabella | Campi da normalizzare | Relazioni previste |
|---|---|---|
| `profiles` | `id`, nome visualizzato, valuta, fuso orario, date | `id → auth.users.id`; creare il profilo dopo signup con trigger sicuro solo se l’app ne ha bisogno |
| `accounts` | utente, nome/tipo, saldo iniziale/corrente, data aggiornamento, archiviato | `user_id → auth.users.id` |
| `categories` | utente opzionale, nome, tipo, icona, categoria di sistema | `user_id → auth.users.id` nullable per righe globali |
| `salary_settings` | giorno, paese/fuso, regole weekend/festività, festività e override | PK/FK `user_id → auth.users.id` |
| `salary_periods` | utente, inizio/fine, accredito previsto/effettivo, etichetta | `user_id → auth.users.id`; unique `(user_id, starts_on)` |
| `transactions` | utente, descrizione, importo/data/tipo, categoria, conti, periodo, condivisione, nota, capitale/interessi | FK a utente, categoria, conto sorgente/destinazione e periodo; riferimenti controllati anche per proprietario |
| `budgets` | utente, periodo stipendiale, categoria, importo, soglia | periodo e categoria; valutare se eliminare i budget collegati o archiviarli |
| `savings_goals` | utente, nome/tipo, obiettivo/saldo, scadenza | FK a utente |
| `savings_movements` | utente, obiettivo, transazione, importo/data/nota | obiettivo; transazione opzionale |
| `debts` | utente, nome, importo iniziale/residuo, rata, TAN/TAEG, durata/date | FK a utente |
| `debt_payments` | utente, debito, transazione, data, totale/capitale/interessi | debito; transazione opzionale |
| `investment_assets` | utente, nome/ISIN/ticker/tipo, quantità, prezzo medio, investito e valore corrente | FK a utente |
| `investment_transactions` | utente, asset, transazione, tipo/data, quantità/prezzo/importo/commissioni | asset; transazione opzionale |
| `investment_plans` | utente, asset, nome/importo/frequenza, prossima data/stato | asset opzionale; FK a utente |
| `monthly_snapshots` | utente, periodo, liquidità/investimenti/debito/patrimonio/entrate/uscite/risparmio | FK a utente; unique `(user_id, period_start)` |
| `recurring_payments` | utente, descrizione/importo/frequenza/scadenza/conto/categoria/promemoria/attivo | conto e categoria; controllare lo stesso proprietario |
| `recurring_occurrences` | utente, ricorrenza, data/importo previsto/effettivo/stato/transazione | FK composta su `(user_id, recurring_payment_id)`; unique per utente, ricorrenza e scadenza |

## Riferimenti e cancellazioni da ridefinire

Nel modello futuro, i dati utente dovrebbero riferirsi ad `auth.users` con `ON DELETE CASCADE`. Per le relazioni interne bisogna scegliere consapevolmente tra:

- `SET NULL` per conservare i movimenti dopo la cancellazione di una categoria/conto di riferimento;
- `CASCADE` solo quando cancellare il genitore deve davvero cancellare la cronologia figlia;
- `RESTRICT` quando il genitore non va eliminato se esistono riferimenti attivi.

In particolare, prima di riattivare pagamenti ricorrenti normalizzati, evitare che `RESTRICT` impedisca la cancellazione completa dell’account. Preferire una cancellazione esplicita ordinata oppure una FK progettata per il flusso di eliminazione account.

## Requisiti prima dell’eventuale introduzione

1. Definire una migrazione dal payload `finance_state` alle tabelle e un backup ripristinabile.
2. Applicare RLS a ogni tabella e concedere solo i privilegi effettivamente usati dall’app.
3. Verificare che ogni FK tra tabelle utente impedisca riferimenti a record di un altro proprietario.
4. Aggiungere indici per `user_id` e colonne FK usate nelle query e nelle cancellazioni.
5. Definire vincoli `CHECK` per importi, percentuali e date.
6. Aggiungere test pgTAP per due utenti, `anon` e tutte le operazioni.
7. Solo dopo l’approvazione esplicita, applicare migrazioni al progetto Supabase.
