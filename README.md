## Ripristino modulistica contabile — 9 dicembre 2026

- **RP NUOVO**, **STRAORDINARI** e **RIEPILOGO MANSIONI SUPERIORI** recuperati dalle versioni storiche già fornite dal CUM e archiviati come file XLSX originali nella tabella Supabase `umte_manager_accounting_templates`.
- I file **non sono pubblicati nel repository**: `accounting-private-models.js` li legge tramite la sessione Supabase del gestionale e controlli server-side RLS; profili consentiti: owner, specialist, administrative, chief. I profili preposto/viewer non possono leggerli.
- Il generatore RP utilizza le **13 righe realmente presenti** nel foglio originale (10–22); oltre la capienza crea una seconda pagina, senza perdere registrazioni. Straordinari: 23 righe per foglio.
- Le impostazioni e gli elementi grafici dei file originali sono conservati durante la compilazione. La produzione è separata per nucleo e mese.
- Collaudo effettuato: verifica presenza dei tre modelli, lettura autorizzata/negata con RLS, generazione XLSX con dati sintetici per RP e straordinari, controllo sintattico tramite GitHub Actions. Restano da verificare in sessione autenticata reale i download dei tre moduli e la resa in Excel per tutti i nuclei.
- I template originali includono metadati aziendali: evitare di copiarli in GitHub pubblico, nei log o nei test.

---

## Stato di rilascio — 10 novembre 2026

UMTE Manager è pubblicato su GitHub Pages, con backend Supabase separato dagli altri moduli RA, Sezionatori e MDO. **La pubblicazione tecnica non equivale all'attivazione di tutti gli account.**

- Nuova schermata di login guidata (`accesso-guidato.js/.css`): primo accesso, mostra password, recupero credenziali.
- Guida operativa integrata per i sei ruoli (`guida-rapida.js/.css`), con indicazioni specifiche.
- Rifinitura layout mobile/desktop e messaggi di salvataggio (`interfaccia-2026.css`).
- Inviti: sorgente sincronizzato con l'Edge Function Supabase `umte-manager-invites` v8. Test email personale rimosso dal prodotto; candidati mostrati soltanto al responsabile. Invio multiplo limitato ai nominativi con nome e nucleo coincidenti, con conferma e interruzione al primo errore.
- Stato anagrafiche alla verifica: 56 dipendenti, 55 attivi; 54 colleghi da attivare oltre al CUM; 46 corrispondenze con rubrica aziendale e nucleo, 8 richiedono verifica. **Non caricare elenchi o email reali nel repository pubblico.**
- Test logici: 16/16 salvataggi concorrenti simulati. Funzioni di lettura e aggiornamento provate per ruoli owner, specialist, administrative, chief, preposto e viewer su dati sintetici.
- Test locali Chromium: 12 aperture dell'applicativo campione (6 ruoli x 390/1440 px), senza errori di pagina e senza overflow, usando una copia locale anonimizzata del frontend. Non equivalgono a sessioni autentiche su Supabase.
- Test UI GitHub Actions: verifiche browser per turni, inviti, impostazione password e 14 casi aggiuntivi di guida/recupero password. Il risultato dell'esecuzione CI più recente deve essere verificato prima di dichiarare concluso il collaudo.
- Database: archivio revisione 6, backup verificato coincidente, operatività reale non modificata. API principale `umte-manager-api` v5, inviti v8. Ruoli di squadra limitati ai dati autorizzati via API.
- Restano necessari: inviti reali e verifica ricezione su `@rfi.it`, approvazioni/associazioni CID, test con utenti autentici e autorizzazione aziendale per dati e hosting. Limiti di posta Supabase possono impedire l'invio massivo; non aggirare protezioni o rate limit.

Per gli inviti il CUM deve accedere con il proprio account a `/accessi-colleghi.html`, verificare i destinatari e confermare la spedizione. I nuovi account rimangono disabilitati fino all'approvazione.

---
## Inviti ai colleghi (9 novembre 2026)

- Accesso del responsabile: `/?accessi=1` → **Invita nuovi colleghi**, oppure `/accessi-colleghi.html`.
- Nuova funzione Supabase dedicata: `umte-manager-invites`, JWT richiesto, origine verificata e identità controllata tramite `auth.getUser`; solo il ruolo `owner` attivo può invitare.
- L'invito richiede email verificata, CID di un dipendente attivo e ruolo ammesso. Nessun account è abilitato automaticamente: `enabled=false` fino all'approvazione in Gestisci accessi.
- La prima password viene impostata dal destinatario in `/imposta-password.html`; non generare né distribuire password collettive.
- **Configurazione Auth essenziale:** Supabase → Authentication → URL Configuration → aggiungere come Redirect URL `https://stefanrina86.github.io/umte-manager/imposta-password.html`. Non cambiare il Site URL o le impostazioni condivise con RA/Sezionatori. Senza redirect autorizzato, Supabase può ignorare il parametro `redirectTo` nell'invito.
- Richiesti indirizzi email personali verificati. Non è possibile creare automaticamente i 55 account mancanti dalla sola anagrafica, che non contiene indirizzi email.
- Il servizio email predefinito di Supabase è limitato (2 email/ora, generalmente solo destinatari appartenenti al team dell'organizzazione). Per invitare i 55 collaboratori occorre configurare un provider SMTP dedicato o Send Email hook con servizio autorizzato; questo influisce sull'Auth condiviso con RA e Sezionatori.
- Sorgente della funzione: `supabase/functions/umte-manager-invites/index.ts`. Gli inviti reali e la consegna delle email vanno ancora verificati con un account di prova autorizzato.
- Prima della distribuzione a personale RFI, ottenere/accertare l'autorizzazione aziendale al trattamento dei dati su hosting esterni e completare collaudo con account reali.

---
> **Stato attuale (8 novembre 2026):** il frontend di UMTE Manager è pubblicato su GitHub Pages e utilizza Supabase tramite la funzione Edge dedicata. Il progetto è in collaudo, **non certificato per l'uso generalizzato**. Il testo storico sottostante descrive anche le fasi precedenti della migrazione.

### Salvataggi concorrenti (frontend)
- `cloud-save-conflict.js`: recupero prudente dopo HTTP 409 con confronto a tre versioni e fusione dei **soli record dotati di ID univoco**.
- Record distinti possono essere conservati nella stessa sezione; se due utenti modificano lo stesso ID, il secondo salvataggio è bloccato. Le variazioni turno senza ID non vengono fuse automaticamente.
- Dopo un recupero il client richiede di aggiornare i dati prima di ulteriori modifiche.
- **La funzione Edge live non è stata collaudata con 10 account distinti.** Non dichiarare completato un test soltanto perché ha superato una simulazione locale.

### Controlli automatici
- `tests/save-concurrency.test.cjs`: test di regressione su conflitti e modifiche indipendenti.
- `tests/mobile-layout.test.cjs` e `tests/fixtures/mobile-shifts.html`: verifiche browser con dati sintetici su schermi 375/390/430/768/1440px.
- `.github/workflows/umte-static-validation.yml` e `.github/workflows/umte-ui-qa.yml`: esecuzione automatica e screenshot di prova nell'artefatto CI.
- I test visuali di staging e i controlli sul database reale richiedono un accesso autorizzato. Il workflow CI non certifica il sito autenticato.

### Sicurezza e dati
- Nessun backup, nominativo, presenza o dato RFI deve essere copiato sul repository pubblico o nei log di test.
- La funzione Edge con controlli di autorizzazione riveduti va distribuita solo dopo backup completo e possibilità di rollback, quindi testata con account di prova.
- Supabase ospita anche applicazioni separate RA e Sezionatori: evitare modifiche globali alle impostazioni di autenticazione.
- Verificare l'autorizzazione aziendale al trattamento e all'hosting esterno prima dell'utilizzo reale.

---

# UMTE Manager · UM TE1 Gallarate

## Stato verificato al 08/11/2026

- L'applicazione completa v0.12.0 è pubblicata come frontend GitHub Pages (il deploy reale e l'operatività di Supabase devono comunque essere verificati in una sessione autorizzata).
- La gestione dei conflitti è conservativa: salvataggi simultanei su sezioni diverse e su rapportini diversi con ID univoco vengono riconciliati dopo rilettura del server; modifiche allo stesso record rimangono bloccate. Dopo una riconciliazione è obbligatorio aggiornare la pagina.
- Test sintetici: 10 rapportini indipendenti salvati simultaneamente, sovrascrittura dello stesso rapportino bloccata. Test unitari in `tests/save-concurrency.test.cjs`.
- Non è stata certificata una simultaneità reale di 10 utenti, né verificato il ripristino su Supabase live.
- Il codice API sicuro rimane nel pacchetto **privato**, non in questo repository pubblico. Nessun archivio con nominativi o turni deve essere pubblicato.
- Problemi aperti: [#1 conflitti su ulteriori moduli](https://github.com/StefanRina86/umte-manager/issues/1), [#2 sicurezza backend in produzione](https://github.com/StefanRina86/umte-manager/issues/2).

La sezione storica del 05/11/2026 sotto descrive lo stato precedente alla prima pubblicazione; non è più lo stato attuale.


Repository GitHub Pages del gestionale UMTE Manager. Condivide progetto Supabase e account di autenticazione con RA e Sezionatori; conserva tabelle applicative separate.

## Stato aggiornato (08/11/2026)
- L'applicazione completa è pubblicata su GitHub Pages e l'archivio è stato inizializzato dall'utente su Supabase.
- Le modifiche mobili sono pubblicate; non equivalgono ancora a una verifica visiva live su Safari/Chrome con accesso autenticato.
- Concorrenza: retry conservativo delle revisioni, fusione per record **soltanto** per i rapportini e le segnalazioni indipendenti con ID; le altre sezioni bloccano i conflitti.
- La suite di regressione sulla concorrenza contiene 10 casi, eseguiti in ambiente sintetico. Il collaudo multiutente live resta aperto.
- È disponibile una revisione dell'API Edge verificata offline, ma il deploy e la configurazione effettiva del progetto Supabase devono essere verificati prima dell'uso generalizzato.
- L'uso di servizi esterni per dati aziendali richiede l'autorizzazione aziendale.
- **Mai pubblicare** backup JSON, presenze, nominativi, ferie, informazioni personali, token o chiavi amministrative nel repository pubblico.

## GitHub Pages
Settings → Pages → Deploy from a branch → main → /(root).

Indirizzo previsto: https://stefanrina86.github.io/umte-manager/ (solo dopo l'esito riuscito del deploy). L'effettiva disponibilità del sito va verificata dal browser.

## Supabase, aggiornamento database
1. Fare un backup del progetto esistente.
2. Aprire SQL Editor nel progetto che usano già RA e Sezionatori.
3. Eseguire `supabase/02_upgrade_complete.sql`, che estende in modo compatibile la tabella di accesso, attiva i permessi server e crea stato, backup, audit.
4. Gli account non vengono autorizzati automaticamente: individuare l'UUID esatto del responsabile in Authentication → Users.
5. Abilitare esplicitamente l'UUID del responsabile come `owner` tramite SQL, poi distribuire e testare la funzione dedicata.
6. Solo dopo test su Supabase si potrà distribuire il frontend v0.10.6 e importare l'archivio con backup privato.

**Non distribuire il pacchetto privato di baseline su GitHub**, nemmeno nella cartella docs.

La pagina provvisoria attuale usa lo schema di test. Dopo l'upgrade completo del database, il login non sarà utilizzabile finché la nuova interfaccia e la funzione Edge non saranno installate.

## Aggiornamento codice 8 novembre 2026 (backend da completare)

La visualizzazione mobile è già stata aggiornata sul sito con schede giornaliere, filtri adattivi, tabelle scorrevoli e modali adatte agli smartphone. Sono presenti nel repository anche i componenti pronti per:
- mantenimento unico per tutte le abilitazioni Energia `MI.EN.*` dei singoli partecipanti, escludendo `MI.OPC.*`;
- vista personali turni e attività limitata a nucleo/squadra;
- modifica rapportini da parte del compilatore, CUM, Specialisti e amministrativi;
- aggiornamento dei cataloghi di formazione senza duplicare il mantenimento per ogni abilitazione.

**Attenzione: questi tre ultimi punti sono sospesi finché non viene distribuito l'aggiornamento della funzione Supabase `umte-manager-api`.** Il frontend attiva tali funzioni soltanto quando il server restituisce gli appositi flag di capacità. Non aggiornare le scadenze reali prima del collaudo.

Il database attuale non richiede un nuovo import di anagrafiche o turni. Conservare il backup prima di modificare la funzione Edge. Mai pubblicare su GitHub i file di archivio JSON o dati del personale.
