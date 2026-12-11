# Feature Specification: Correzioni emerse dalla revisione del codice (dicembre 2026)

**Feature Branch**: `015-revisione-dicembre`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: "Aprire una spec per le cose da correggere emerse dal
controllo completo del codice del branch `test` e dall'incidente di login del
2026-12-11."

## Contesto

### Incidente del 2026-12-11

Dopo il login compariva "La sessione di accesso è scaduta", anche subito dopo
un login riuscito. Dai log:

- il login su Keycloak riusciva e `/api/v1/me` rispondeva 200;
- `POST /api/v1/bandi/sync` chiamava `GET /openapi/v1/call/commissions` di
  Selezioni Online, che rispondeva **401 con corpo vuoto**;
- il backend traduceva quel 401 in `reauthentication_required`, il frontend
  mostrava la modale non chiudibile e "Accedi di nuovo" riportava allo stesso
  errore.

Causa: l'app chiedeva il token a `traefik.test.si.cnr.it`, mentre Selezioni
Online test accetta solo token emessi da `sso.test.si.cnr.it` (lo dichiara
anche nella sua specifica OpenAPI, `securitySchemes.oidcAuth`). Lo stesso
Keycloak emette token con emittente diverso a seconda dell'indirizzo usato.
Risolta cambiando le variabili `OIDC_*` su Coolify, senza modifiche al codice.

L'incidente ha mostrato però un difetto nostro: **un rifiuto di Selezioni
Online viene presentato come sessione scaduta**, blocca l'interfaccia anche
quando i dati locali sono disponibili e porta a un ciclo di login inutili.

### Esito del controllo del codice

Al 2026-12-11 sul branch `test` (`cf45c0c`) passano 173 test backend, 112 test
frontend (Node 24) e la build di produzione. Le correzioni sotto non sono
regressioni: sono debolezze emerse dalla lettura del codice.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Errore di Selezioni Online distinto dalla sessione scaduta (Priority: P1)

Il segretario apre l'elenco bandi. Se Selezioni Online rifiuta l'accesso o non
risponde, l'app lo dice chiaramente e lascia lavorare con i dati già
sincronizzati. La modale "sessione scaduta" compare solo quando è davvero
scaduta la sessione dell'applicazione o non si riesce più a rinnovare il token
SSO.

**Why this priority**: è il difetto che ha bloccato gli utenti il 2026-12-11.

**Independent Test**: simulare un 401 di Selezioni Online su sync bandi,
sync sessioni e import candidati; verificare che non compaia la modale, che
compaia l'avviso e che i dati locali restino visibili.

**Acceptance Scenarios**:

1. **Given** una sessione valida, **When** Selezioni Online risponde 401 alla
   sync bandi, **Then** il backend rinnova il token una volta e riprova; se il
   rifiuto persiste risponde con un errore distinto (es. 502
   `selezioni_online_auth_rejected`) e il frontend mostra un avviso non
   bloccante con i dati locali.
2. **Given** lo stesso rifiuto su import candidati o sync sessioni, **When**
   l'utente avvia l'operazione, **Then** riceve un messaggio che indica
   Selezioni Online come causa e l'operazione può essere ritentata.
3. **Given** che il rinnovo del token SSO fallisce davvero (refresh
   `invalid_grant`), **When** l'utente lavora, **Then** compare la modale di
   sessione scaduta come oggi.
4. **Given** un login appena concluso, **When** una chiamata successiva
   restituisce `reauthentication_required`, **Then** la modale non entra in
   ciclo: al secondo tentativo ravvicinato spiega che l'accesso viene
   rifiutato da un servizio esterno.

---

### User Story 2 - Avvio impossibile senza chiave segreta (Priority: P1)

Chi fa il deploy dimentica `SECRET_KEY`. L'applicazione non parte e il log
dice perché, invece di partire con la chiave fissa `'fallback'`.

**Why this priority**: con la chiave nota chiunque può firmare cookie di
sessione e token di registrazione dei dispositivi.

**Independent Test**: avviare il backend senza `SECRET_KEY` fuori da
`APP_ENV=development` e verificare che l'avvio fallisca con un messaggio
chiaro.

**Acceptance Scenarios**:

1. **Given** `SECRET_KEY` assente o vuota in test o produzione, **When** il
   backend si avvia, **Then** l'avvio fallisce con un errore esplicito.
2. **Given** `APP_ENV=development`, **When** manca la chiave, **Then** viene
   generata una chiave casuale per il solo processo, con un avviso nel log.

---

### User Story 3 - Liste indipendenti dal codice legacy (Priority: P2)

La generazione del CSV Moodle non dipende più da `routes/azioni.py`, così le
pagine legacy possono essere rimosse (spec 006) senza rompere le liste.

**Why this priority**: oggi `utils/liste_service.py` importa
`genera_moodle_csv_su_disco` da `routes/azioni.py` (1273 righe di route
Jinja): rimuovere il legacy rompe la generazione delle liste.

**Independent Test**: generare le liste di una sessione con i blueprint legacy
non registrati; i file XLSX e CSV devono essere identici a quelli attuali.

**Acceptance Scenarios**:

1. **Given** una sessione con check-in concluso, **When** si generano le liste,
   **Then** il CSV Moodle viene prodotto da un servizio in `utils/` senza
   importare moduli di `routes/`.
2. **Given** le stesse sessioni di prova, **When** si confrontano i file prima
   e dopo, **Then** il contenuto è identico.

---

### User Story 4 - Check-in tracciato per dispositivo (Priority: P2)

In caso di contestazione si sa da quale dispositivo è stato registrato ogni
check-in.

**Why this priority**: oggi si salvano ora (`checkin_at`) e origine
(`checkin_source = 'scanner'`) ma non il dispositivo; la costituzione (principio
I) chiede audit persistente.

**Independent Test**: registrare check-in da due dispositivi e verificare che
ogni candidato riporti il dispositivo corretto.

**Acceptance Scenarios**:

1. **Given** un dispositivo collegato, **When** conferma un check-in, **Then**
   il candidato riporta l'identificativo del dispositivo.
2. **Given** un check-in già registrato, **When** un secondo dispositivo lo
   ripete, **Then** restano ora e dispositivo del primo.

---

### User Story 5 - Conservazione limitata dei dati dei candidati (Priority: P3)

Dopo un periodo stabilito dalla conclusione dell'esame, i dati personali dei
candidati e i file delle liste vengono cancellati o anonimizzati.

**Why this priority**: documenti e codici fiscali oggi restano senza scadenza;
serve per GDPR e per il riuso.

**Independent Test**: con una sessione conclusa da più del periodo stabilito,
eseguire la pulizia e verificare che dati personali e file non ci siano più.

**Acceptance Scenarios**:

1. **Given** una sessione conclusa oltre il periodo di conservazione, **When**
   gira la pulizia, **Then** dati anagrafici e documenti dei candidati e file
   delle liste vengono rimossi; restano conteggi e storico stati.
2. **Given** una sessione ancora entro il periodo, **When** gira la pulizia,
   **Then** non viene toccata.

---

### User Story 6 - Regola unica per chi può scaricare i candidati (Priority: P3)

La regola su chi può importare i candidati è una sola e coerente in tutto il
codice.

**Why this priority**: l'import accetta solo `source_role = 'SEGRETARIO'`,
mentre la decisione del 2026-07-16 è "membro della commissione abilitato da
Selezioni Online". Va confermata una delle due.

**Independent Test**: con un componente non segretario abilitato, verificare
che l'esito dell'import corrisponda alla regola decisa.

**Acceptance Scenarios**:

1. **Given** la regola decisa, **When** un membro della commissione prova
   l'import, **Then** l'esito è uguale in API, interfaccia e test.

---

### Edge Cases

- Selezioni Online lento (oltre il timeout) durante la sync: va trattato come
  servizio non disponibile, non come sessione scaduta.
- Token SSO rinnovato ma ancora rifiutato da Selezioni Online: nessun ciclo di
  rinnovi, un solo tentativo per richiesta.
- Deploy con `SECRET_KEY` cambiata: le sessioni e i dispositivi collegati
  decadono; va scritto nelle note di rilascio.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Un 401 o 403 di Selezioni Online MUST NOT produrre
  `authentication_required` o `reauthentication_required`. Il backend MUST
  usare un codice distinto e il frontend MUST mostrarlo come avviso non
  bloccante.
- **FR-002**: Su 401 di Selezioni Online il backend MUST tentare un solo
  rinnovo del token e una sola ripetizione della chiamata.
- **FR-003**: I punti da correggere sono almeno: sync bandi
  (`routes/api_v1/bandi.py`), sync sessioni (`routes/api_v1/sessioni.py`),
  import candidati (`routes/api_v1/candidati.py`, `utils/candidati.py`), sync
  commissioni (`utils/commissioni.py`).
- **FR-004**: Il backend MUST NOT avviarsi fuori dallo sviluppo senza
  `SECRET_KEY`.
- **FR-005**: La generazione del CSV Moodle MUST stare in un servizio di
  `utils/` senza dipendenze da `routes/`.
- **FR-006**: Ogni check-in MUST registrare il dispositivo che l'ha effettuato.
- **FR-007**: Il sistema MUST cancellare o anonimizzare i dati personali dei
  candidati e i file delle liste dopo un periodo configurabile dalla
  conclusione dell'esame.
- **FR-008**: La regola di autorizzazione all'import dei candidati MUST essere
  una sola e documentata.

### Key Entities

- **Candidato**: si aggiunge il riferimento al dispositivo del check-in.
- **Configurazione conservazione**: periodo di conservazione (es. in giorni)
  impostabile dall'amministratore.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Con Selezioni Online che risponde 401, nessun utente vede la
  modale di sessione scaduta e l'elenco bandi locale resta consultabile.
- **SC-002**: Senza `SECRET_KEY` il backend di test e produzione non parte
  (verificato da un test automatico).
- **SC-003**: Con i blueprint legacy disattivati la generazione delle liste
  produce file identici a oggi.
- **SC-004**: Il 100% dei nuovi check-in ha il dispositivo valorizzato.
- **SC-005**: Dopo la pulizia nessuna sessione oltre il periodo conserva dati
  anagrafici dei candidati.

## Assumptions

- La configurazione di test usa `sso.test.si.cnr.it` per tutte le variabili
  `OIDC_*` (decisione del team Selezioni Online, 2026-12-11).
- Il periodo di conservazione va concordato con il DPO; in sua assenza si
  propone 12 mesi dalla conclusione dell'esame.
- La rimozione completa delle pagine legacy resta nella spec 006; qui si
  elimina solo la dipendenza delle liste.

## Fuori perimetro

- Passaggio alle nuove API di Selezioni Online: spec 016.
- Ruoli da ACE: spec 012.
