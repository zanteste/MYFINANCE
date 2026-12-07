# MYFINANCE — Rapporto pre-pubblicazione

**Data dei controlli:** 7 dicembre 2026
**Esito:** le modifiche richieste sono implementate e i controlli locali sono superati. Non è stato eseguito alcun accesso al progetto Supabase remoto.

## 1. Riepilogo delle modifiche

La copia reale locale è ora separata per UUID Supabase. Il caricamento dei dati è vincolato all’identità corrente e la schermata attende il caricamento del relativo archivio prima di mostrare contenuti, evitando che un cambio account lasci visibile per un momento la copia precedente.

La vecchia copia browser-wide resta disponibile, ma non viene caricata o importata automaticamente da un account. L’utente deve confermare esplicitamente che ne è il proprietario per copiarla nello spazio locale del proprio account. La copia originale non viene cancellata. Dopo l’associazione, un marcatore locale impedisce di proporre la stessa copia ad altri account.

Lo stato cloud ora distingue verifica, sincronizzazione in corso, offline, errore e conflitto. L’interfaccia mostra l’ora dell’ultima sincronizzazione riuscita e non mostra “Cloud verificato” quando il contenuto corrente non coincide con quello salvato o verificato.

## 2. Problemi individuati e risolti

| Problema precedente | Correzione |
| --- | --- |
| Tutti gli account del browser leggevano e scrivevano la stessa chiave reale. | Gli archivi autenticati usano una chiave locale derivata dall’UUID Supabase. |
| La vecchia copia senza proprietario verificato poteva essere mostrata o importata durante la configurazione cloud. | La copia legacy non viene caricata per l’account; la schermata avvisa che il proprietario non è verificato e richiede conferma esplicita. |
| Una migrazione legacy poteva sovrascrivere una copia dell’account o essere proposta a un secondo account. | La funzione rifiuta la sovrascrittura; associa la legacy confermata a un solo UUID e conserva la sorgente originale. |
| Un cambio sessione poteva lasciare visibili temporaneamente i dati del precedente account. | La schermata mostra il caricamento finché l’identità dei dati caricati non corrisponde all’UUID corrente; i salvataggi sono bloccati durante il cambio. |
| Un errore del controllo periodico veniva ignorato lasciando uno stato di successo. | Le verifiche periodiche ora riportano offline o errore; gli eventi browser `offline` e `online` aggiornano e riattivano la verifica. |
| Dopo una modifica, l’interfaccia poteva continuare a indicare lo stato sincronizzato prima del salvataggio. | Le modifiche non salvate sono mostrate come sincronizzazione in corso; il successo viene assegnato dopo conferma RPC o verifica di uguaglianza con il cloud. |
| La sincronizzazione fallita poteva non ripartire dopo il ripristino della rete. | La verifica successiva può ritentare il salvataggio locale con controllo di revisione; i conflitti continuano a bloccare la sovrascrittura automatica. |

## 3. Archivio locale: prima e dopo

### Prima

La copia reale usava `myfinance-v1` per l’intero browser. L’archivio demo era già separato, ma account distinti potevano incontrare la stessa copia reale locale.

### Ora

| Modalità | Archivio | Regola |
| --- | --- | --- |
| Locale senza autenticazione Supabase | Chiave storica `myfinance-v1` | Mantiene il comportamento locale esistente. |
| Account Supabase | `myfinance-v1:user:<UUID>` | Caricamento e salvataggio sono specifici per l’utente autenticato. |
| Demo | `myfinance-demo-v1` | Rimane separata da tutti gli archivi reali e non viene inviata alla cloud. |

L’UUID è ottenuto dal server tramite `auth.getUser()` e passato all’app. Le funzioni di storage accettano l’UUID per leggere e scrivere l’archivio personale. Se l’UUID cambia, la UI attende i dati del nuovo account prima di mostrarli o salvarli.

### Migrazione della copia legacy

La migrazione è una **copia**, non uno spostamento. L’app non mostra il contenuto legacy prima della conferma. La conferma spiega che il proprietario non è verificato e chiede all’utente di dichiarare che l’archivio è suo. La funzione di storage richiede a sua volta il flag di conferma e:

1. rifiuta di sovrascrivere una copia già presente per l’account;
2. valida il JSON prima di copiarlo;
3. copia i dati nella chiave UUID;
4. conserva intatta la chiave legacy;
5. registra localmente l’UUID a cui è stata associata la copia, così un altro account non può copiarla attraverso il flusso guidato.

Se il JSON legacy non è valido o la scrittura fallisce, la sorgente non viene rimossa. La successiva importazione nell’archivio cloud resta un’azione distinta, con conferma e backup come nel flusso già presente.

## 4. Protezione dei dati esistenti

- Nessun dato locale o cloud è stato modificato durante i test; gli archivi di prova erano in memoria.
- La migrazione legacy non cancella la vecchia chiave e non sovrascrive una chiave UUID già esistente.
- La modalità demo continua a usare una chiave autonoma; il caricamento e la rimozione demo non leggono né cancellano la copia reale.
- Durante il caricamento di un’identità diversa, i salvataggi sono temporaneamente sospesi e i dati precedenti non vengono renderizzati.
- Nessuna migrazione SQL, policy RLS o funzione Supabase è stata modificata.
- Nessuna credenziale, token o dato finanziario personale è riportato in questo documento.

## 5. Stati di sincronizzazione

| Stato mostrato | Significato |
| --- | --- |
| Solo locale | Non è attiva una sessione cloud. |
| Connessione / caricamento | L’app sta leggendo l’archivio cloud o attendendo la scelta iniziale. |
| Scelta richiesta | La lettura cloud è riuscita; occorre scegliere quale copia usare. |
| Sincronizzazione in corso | Esistono modifiche locali in attesa di conferma oppure è in corso un salvataggio. |
| Verifica cloud | È in corso il controllo periodico dell’archivio remoto. |
| Cloud verificato | La scrittura RPC è stata confermata o una lettura ha verificato che locale e remoto coincidono. |
| Offline | Il browser è offline o il controllo ha rilevato un errore di trasporto; la copia locale resta conservata. |
| Errore | Il server ha restituito un errore applicativo o di autenticazione; il dettaglio viene mostrato. |
| Conflitto | La revisione cloud è cambiata mentre esistevano modifiche locali; la sincronizzazione si ferma senza sovrascrittura automatica. |
| Demo locale | La demo è attiva e la sincronizzazione cloud è sospesa. |

L’indicatore “Ultima sincronizzazione riuscita” conserva l’ultimo timestamp di un salvataggio confermato o di una verifica riuscita. Un errore successivo non cancella questo riferimento storico, ma lo stato corrente passa a offline o errore.

## 6. File modificati

| File | Modifica |
| --- | --- |
| `src/app/page.tsx` | Passa l’UUID dell’utente autenticato all’app client. |
| `src/app/finance-app.tsx` | Carica e salva per identità, blocca il rendering durante il cambio account, aggiunge il flusso esplicito di migrazione legacy e mostra stati/timestamp di sincronizzazione. |
| `src/app/use-finance-sync.ts` | Usa l’UUID come identità cloud; gestisce verifica periodica, stati offline/errore, recupero connessione, timestamp e stati non sincronizzati. |
| `src/lib/store.ts` | Aggiunge chiavi reali per utente, rilevamento della legacy, associazione protetta e funzione di copia senza cancellazione. |
| `src/lib/sync-health.ts` | Aggiunge classificazione degli errori di rete e controllo di corrispondenza tra copie. |
| `src/lib/__tests__/demo-data.test.ts` | Aggiunge test di cambio account, migrazione legacy con conferma e separazione demo/reale. |
| `src/lib/__tests__/sync-health.test.ts` | Aggiunge test per perdita di connessione, errori applicativi e verifica del contenuto cloud. |
| `docs/report-pre-pubblicazione.md` | Questo rapporto. |

## 7. Test e controlli eseguiti

| Controllo | Risultato |
| --- | --- |
| `npm test` | **33 superati, 0 falliti**. |
| Cambio account | Superato: gli archivi di due UUID restano distinti e un terzo account non legge i loro dati. |
| Migrazione legacy | Superato: senza conferma è rifiutata; con conferma copia senza rimuovere l’originale e l’associazione impedisce il flusso guidato per un altro account. |
| Separazione demo | Superato: demo e archivi reali restano distinti; rimuovere la demo conserva i dati reali. |
| Perdita temporanea di connessione | Superato: errori di trasporto vengono classificati offline e lo stato torna verificato solo se una successiva verifica trova payload corrispondenti. |
| `npm run lint` | Superato. |
| `npm run typecheck` | Superato. |
| `npm run build` | Superato; build Next.js di produzione completata. |
| `git diff --check` | Superato. |

I test cloud/RPC restano unit test e mock locali. Non è stata simulata una sessione autenticata reale contro Supabase e non è stata interrotta la rete durante una sessione browser reale.

## 8. Problemi ancora aperti

1. **Verifica runtime cloud:** per vincolo esplicito non è stato contattato il progetto Supabase remoto. Login, RPC, RLS e sincronizzazione effettiva tra dispositivi devono ancora essere verificati dopo l’applicazione autorizzata delle migrazioni.
2. **Migrazione legacy reale:** il codice di copia è coperto da test, ma il passaggio interattivo per l’archivio presente sul browser dell’utente non è stato eseguito. Al prossimo accesso autenticato, l’app chiederà conferma prima di copiarlo nell’UUID selezionato.
3. **Proprietà della copia legacy:** l’app non può dedurre da sola chi fosse il proprietario della vecchia chiave condivisa. La protezione si basa sulla conferma esplicita dell’utente; una volta associata, il flusso impedisce di proporla a un altro account.
4. **Verifica browser:** i test coprono funzioni di storage e classificazione stati, ma non è stata effettuata una prova manuale responsive dei cambi di sessione o degli eventi offline/online nel browser.

Le migrazioni SQL, le policy RLS e i dati remoti sono rimasti invariati. Non sono stati eseguiti commit o push.

## 9. Stato di preparazione alla pubblicazione

**Codice locale:** pronto rispetto ai due problemi richiesti; suite automatica, lint, typecheck e build sono superati.

**Pubblicazione cloud:** non ancora pronta per la verifica finale end-to-end. Prima del deploy definitivo restano necessari l’applicazione autorizzata delle migrazioni al progetto Supabase, la configurazione dei redirect Auth e una prova autenticata di lettura/scrittura, cambio account, migrazione legacy e recupero dopo disconnessione. Nessuna di queste operazioni remote è stata eseguita.
