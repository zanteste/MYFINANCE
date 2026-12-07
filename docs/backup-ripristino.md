# Backup e ripristino MYFINANCE

## Backup manuale dal browser

1. Apri **Impostazioni → Dati e backup → Backup JSON completo**.
2. Salva il file `.json` in una cartella privata del Mac o in un supporto cifrato che controlli. Il backup contiene dati finanziari in chiaro: non caricarlo in repository, email o cloud condivisi.
3. Ripeti dopo modifiche importanti. La copia locale del browser non sostituisce un backup separato.

Il JSON include conti, movimenti, budget, regole stipendiali, ricorrenze, risparmio, investimenti e debiti. Il CSV contiene solo i movimenti e non è sufficiente per ricostruire l'intero archivio.

## Ripristino

1. Accedi al profilo/browser MYFINANCE corretto e apri **Impostazioni → Ripristina backup JSON**.
2. L'app valida struttura, date e importi e mostra quanti movimenti e conti verranno importati.
3. Conferma solo dopo aver verificato il riepilogo. Prima della sostituzione l'app scarica un backup dell'archivio attuale.
4. Se la sincronizzazione cloud è attiva, il contenuto ripristinato viene sincronizzato tramite la RPC con controllo revisione. In caso di conflitto, risolvi prima il conflitto dalla sezione sincronizzazione; non ripetere importazioni alla cieca.

L'app non cancella la copia locale durante il ripristino. La modalità demo usa una chiave localStorage distinta e non viene inclusa nella sincronizzazione personale.

## Recupero da perdita del browser

1. Reinstalla/apri MYFINANCE e accedi al medesimo account Supabase se il cloud v1 è stato attivato.
2. In assenza di dati cloud, usa **Ripristina backup JSON** dal file salvato.
3. Prima di importare nel cloud, controlla il riepilogo locale e cloud e conserva entrambe le copie.

La tabella v1 `finance_state` non fornisce uno snapshot storico o un ripristino puntuale automatico. I backup JSON scaricati sono quindi necessari anche quando la sincronizzazione cloud è attiva. Le credenziali Supabase e i file `.env.local` non fanno parte del backup e non vanno inclusi.

## Test del database

Il test pgTAP `supabase/tests/database/finance_state_rls_test.sql` usa identità temporanee nel database locale di test e termina con `ROLLBACK`. Non va eseguito sul database reale. Quando la migrazione sarà approvata, avvia un'istanza Supabase locale vuota, applica lì la migrazione e lancia `supabase test db`; esamina l'output prima di qualsiasi uso del database reale.
