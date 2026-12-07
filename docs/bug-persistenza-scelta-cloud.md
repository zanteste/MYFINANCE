# MYFINANCE — persistenza della scelta cloud

**Data:** 7 dicembre 2026
**Stato:** correzione locale implementata e verificata con test/build; nessuna modifica al database remoto.

## Punto esatto del problema

La scelta veniva effettuata dal callback `onChooseCloud` in `src/app/finance-app.tsx`, che chiama `cloudSync.chooseCloud()`. La funzione salvava la preferenza in `localStorage` attraverso `rememberCloudArchiveChoice` usando la chiave:

```text
myfinance-cloud-active:<UUID Supabase URL-encoded>
```

Il bootstrap cercava la stessa chiave in `shouldResumeCloudArchive`, dopo aver ottenuto l’utente da `supabase.auth.getUser()` in `src/app/page.tsx` e aver letto `finance_state`. Nel codice non risultava una cancellazione della chiave durante logout, bootstrap, caricamento dell’archivio o salvataggio dei dati. La configurazione ricompariva quando il marker client non era disponibile al bootstrap: la condizione della schermata dipende da `connected`, che rimane falso se il marker non viene riconosciuto.

La precedente correzione aveva affidato la persistenza esclusivamente a `localStorage`. Quel percorso non era sufficientemente robusto nel flusso reale; ora la scelta viene registrata anche in un cookie persistente, verificato con lo stesso UUID. Il marker locale precedente resta compatibile.

## Correzione

- Scrittura esplicita, al clic su “Backup locale e usa cloud”, sia della chiave `localStorage` `myfinance-cloud-active:<UUID URL-encoded>` sia del cookie `myfinance_cloud_active_<UUID URL-encoded>`.
- Il cookie ha durata di un anno, `Path=/`, `SameSite=Lax` e `Secure` su HTTPS. Non contiene credenziali né dati finanziari.
- In lettura, dopo l’autenticazione, basta trovare il marker in uno dei due archivi; l’UUID del cookie/chiave deve corrispondere all’UUID autenticato.
- Il logout Supabase non rimuove il cookie MYFINANCE. Alla nuova sessione dello stesso utente il marker resta valido; un altro UUID non può riutilizzarlo.
- L’archivio viene riattivato solo se esiste anche la riga `finance_state`. Se manca, resta richiesta una scelta esplicita e nessun dato locale viene importato.
- Dopo il ripristino non viene effettuata una scrittura ridondante: si conserva la revisione letta dal cloud e si salta il primo effetto di sincronizzazione.
- La protezione delle richieste asincrone continua a ignorare risposte di sessioni precedenti.

## Test e verifiche

| Caso | Esito |
| --- | --- |
| Refresh con marker localStorage e stesso UUID | Superato |
| Chiave effettiva contiene l’UUID autenticato | Superato |
| Logout/login dello stesso account: marker cookie conservato | Superato |
| Riapertura del browser: cookie persistente e nuovo adapter | Superato |
| UUID diverso, sessione assente, demo o riga cloud assente | Superato: non riattiva l’archivio |
| Risposta asincrona tardiva dopo refresh/cambio account | Superato: ignorata |
| Suite automatica | 37 superati, 0 falliti |
| Build di produzione | Superata |

I casi di refresh, logout/login e riapertura sono testati sul contratto della preferenza e su un cookie jar persistente simulato; non è stato eseguito un test end-to-end con il browser e l’account Supabase dell’utente. Il rapporto distingue quindi i test automatici dal controllo manuale live.

## File modificati

- `src/lib/cloud-preference.ts` — lettura/scrittura per UUID su localStorage e cookie persistente.
- `src/app/use-finance-sync.ts` — bootstrap con verifica della preferenza e caricamento della revisione remota.
- `src/lib/__tests__/cloud-preference.test.ts` — test mirati per persistenza, UUID, logout/login, riapertura e sessioni concorrenti.
- `docs/bug-persistenza-scelta-cloud.md` — questo rapporto.

## Limiti e operazioni remote

Non ho potuto ispezionare il localStorage o i cookie del browser dell’utente, quindi non attribuisco la perdita del marker a una specifica pulizia del browser. Il nuovo fallback persistente evita che la scelta dipenda solo da localStorage. Nessuna richiesta di scrittura è stata inviata a Supabase; nessun dato, revisione, migrazione o schema remoto è stato modificato. Nessun commit o push eseguito.
