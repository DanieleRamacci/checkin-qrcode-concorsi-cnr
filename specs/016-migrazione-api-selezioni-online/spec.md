# Feature Specification: Migrazione alle nuove API di Selezioni Online

**Feature Branch**: `015-revisione-dicembre`

**Created**: 2026-12-11

**Status**: Draft — prima verifica permessi fatta il 2026-12-11 (segretario): `commission`, `rdp`, `registry` rispondono 401; vedi [verifica-permessi.md](verifica-permessi.md)

**Input**: User description: "Aprire una spec per la migrazione alle nuove API di
Selezioni Online, o a quelle che potremmo usare per non fare i trick, sempre se
queste API si possono chiamare usando il ruolo segretario."

## Contesto

Selezioni Online test pubblica ora la sua specifica OpenAPI completa
(`https://cool-jconon.test.si.cnr.it/v3/api-docs`, 151 percorsi). La copia del
2026-12-11 è in
[`contracts/selezioni-online-openapi-2026-12-11.json`](contracts/selezioni-online-openapi-2026-12-11.json).
Tutte le operazioni accettano il token SSO (`oidcAuth`, provider
`sso.test.si.cnr.it`), basic auth o ticket Alfresco.

### API usate oggi e soluzioni di ripiego ("trick")

| Bisogno | Come lo facciamo oggi | Limite |
|---|---|---|
| Bandi dell'utente commissario | `GET /openapi/v1/call/commissions` | Non dice il ruolo: un `COMPONENTE` risulta come un segretario (verificato il 2026-07-15) |
| Bandi di cui l'utente è RdP | `GET /openapi/v1/call?filterType=all&detailRdP=true` su fino a 5 pagine, filtrando noi per email (`utils/jconon_service.py`) | Lento; oltre 5 pagine l'elenco è incompleto (`complete = False`) |
| Componenti commissione e RdP del bando | `GET /openapi/v1/call?callCode=…&detailRdP=true&detailCommission=true` | Ricerca per codice bando invece che per id; non indica chi è abilitato |
| Sessioni d'esame | `GET /openapi/v1/call/exam-sessions/{id}` | Restituisce anche **tutti i candidati di tutte le sessioni** a ogni sync |
| Candidati di una sessione | `GET /openapi/v1/call/exam-sessions/{id}?session=…` e filtro lato nostro | Il parametro `session` in GET non è nel contratto; scarica dati personali in eccesso (~54 s osservati) |
| Candidati e commissari per Moodle | `POST /openapi/v1/call/exam-moodle-sessions/{id}?session=…` | Già allineato al contratto |

### API candidate

| API | Uso previsto | Sostituisce |
|---|---|---|
| `GET /openapi/v1/call/{id}/commission` | Componenti della commissione con indicazione di chi è abilitato: ruolo reale dell'utente nel bando | Deduzione del ruolo da `/call/commissions` |
| `GET /openapi/v1/call/registry/rdp/calls?username=` | Bandi di cui l'utente è RdP | Scansione paginata di `/call` |
| `GET /openapi/v1/call/{id}/rdp` | RdP del bando, per precompilare la configurazione | Ricerca `/call?callCode=…&detailRdP=true` |
| `GET /openapi/v1/call/{id}` | Metadati del bando per id | Ricerca per codice bando |
| `GET /openapi/v1/call/exam-sessions/{id}` | Solo elenco sessioni (se la risposta lo consente senza candidati) | — |
| `POST /openapi/v1/call/exam-sessions/{id}?session=` | Candidati della sola sessione richiesta | GET con `?session=` |
| `GET /openapi/v1/user/role-manager`, `GET /openapi/v1/user/authorities` | Ruoli dell'utente in Selezioni Online | Eventuale complemento alla spec 012 |

Il contratto non descrive i formati di molte risposte (`object` generico) e per
le sessioni d'esame parla di "csv": i formati reali vanno verificati.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Verifica dei permessi con il token del segretario (Priority: P1)

Prima di cambiare qualunque integrazione si verifica, con il token SSO di un
segretario reale (e poi di un componente non segretario e di un RdP), quali
API candidate rispondono e con quali dati. L'esito si registra in
[`verifica-permessi.md`](verifica-permessi.md).

**Why this priority**: è il requisito bloccante. Le API `registry` e quelle di
gestione bando potrebbero essere riservate ad amministratori e ufficio
concorsi. Se un segretario non può chiamarle, quella parte di migrazione non si
fa e resta il metodo attuale.

**Independent Test**: dall'Area personale (server di test, `API_TEST_ACCESS=1`,
utente admin) copiare il token SSO e chiamare ogni API candidata con il comando
di prova; annotare stato HTTP, forma della risposta e tempo.

**Acceptance Scenarios**:

1. **Given** un utente segretario di un bando, **When** chiama ogni API
   candidata, **Then** per ciascuna è registrato: risposta 200/401/403, forma
   dei dati, presenza dei campi necessari, tempo di risposta.
2. **Given** un componente non segretario e un RdP, **When** ripetono le
   chiamate, **Then** la matrice indica cosa vede ciascun ruolo.
3. **Given** un'API che risponde 403 al segretario, **When** si chiude la
   verifica, **Then** quella sostituzione viene esclusa e documentata.

Strumento già disponibile su questo branch: l'Area personale mostra il token SSO
completo, i suoi campi principali (`iss`, `azp`, `aud`, `exp`, `username_cnr`,
`is_cnr_user`) e un comando `curl` pronto verso Selezioni Online.

---

### User Story 2 - Ruolo reale del segretario dal bando (Priority: P1)

Il segretario vede come "propri" solo i bandi in cui Selezioni Online lo indica
come componente abilitato con il ruolo atteso, senza dedurlo dall'elenco
generico dei bandi da commissario.

**Why this priority**: elimina il trick principale (ruolo dedotto) e rende
affidabili le autorizzazioni locali (`commissions.source_role`).

**Independent Test**: con un utente segretario e uno componente dello stesso
bando, verificare che solo il primo risulti segretario nell'app.

**Acceptance Scenarios**:

1. **Given** l'API `call/{id}/commission` accessibile al segretario (esito US1),
   **When** si sincronizzano i bandi, **Then** il ruolo locale viene da quella
   risposta.
2. **Given** un componente revocato o disabilitato in Selezioni Online,
   **When** si risincronizza, **Then** perde l'accesso locale.

---

### User Story 3 - Bandi del referente con una sola chiamata (Priority: P2)

L'elenco "Bandi come referente" si ottiene dall'API dei bandi dell'RdP, completo
e senza scansione paginata.

**Why this priority**: oggi l'elenco può risultare incompleto oltre 5 pagine ed
è lento.

**Independent Test**: con un RdP di molti bandi, confrontare l'elenco prima e
dopo; il nuovo deve essere completo e più rapido.

**Acceptance Scenarios**:

1. **Given** `registry/rdp/calls` accessibile all'RdP (esito US1), **When**
   apre i bandi come referente, **Then** vede tutti i suoi bandi.
2. **Given** l'API non accessibile all'RdP, **Then** resta il metodo attuale e
   lo si documenta.

---

### User Story 4 - Candidati scaricati solo per la sessione richiesta (Priority: P2)

La sincronizzazione delle sessioni non scarica più i candidati; l'import
scarica solo quelli della sessione scelta, secondo il contratto.

**Why this priority**: meno dati personali in transito e in memoria, import più
veloce, chiamata conforme al contratto pubblicato.

**Independent Test**: confrontare tempi e numero di candidati ricevuti prima e
dopo su una sessione reale di test.

**Acceptance Scenarios**:

1. **Given** `POST call/exam-sessions/{id}?session=` accessibile al segretario,
   **When** importa i candidati, **Then** riceve solo quelli della sessione e
   l'import produce gli stessi candidati di oggi.
2. **Given** che la risposta sia in CSV invece che JSON, **When** si importa,
   **Then** il parser gestisce il formato reale verificato in US1.

---

### User Story 5 - Configurazione del bando precompilata (Priority: P3)

La configurazione del bando arriva già compilata con RdP, segretario e
componenti presi da Selezioni Online, così il segretario può completarla senza
il referente.

**Why this priority**: i referenti potrebbero non usare mai l'app; il
segretario deve poter configurare da solo.

**Independent Test**: aprire la configurazione di un bando nuovo e verificare
che i campi siano già valorizzati.

**Acceptance Scenarios**:

1. **Given** `call/{id}/rdp` e `call/{id}/commission` accessibili, **When** il
   segretario apre la configurazione, **Then** RdP e componenti sono
   precompilati e modificabili.

---

### Edge Cases

- API che risponde 200 ma con dati diversi da quelli attesi: si conserva il
  metodo attuale come alternativa finché la verifica non è chiusa.
- Selezioni Online di produzione con una versione diversa da test: prima del
  passaggio in produzione si ripete la verifica US1 su produzione.
- Token rifiutato (401): segue le regole della spec 015, non è "sessione
  scaduta".

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Nessuna sostituzione MUST essere implementata prima che la
  verifica US1 ne confermi l'accessibilità con il ruolo interessato.
- **FR-002**: Ogni chiamata a Selezioni Online MUST restare nei moduli di
  integrazione (`utils/`), con un'unica configurazione dell'indirizzo base
  (oggi `BASE_URL` è ripetuta in più file).
- **FR-003**: Il ruolo locale del segretario MUST derivare dall'API dei
  componenti della commissione, se accessibile.
- **FR-004**: L'import candidati MUST chiedere solo la sessione interessata,
  con il metodo HTTP previsto dal contratto.
- **FR-005**: La sincronizzazione delle sessioni SHOULD NOT scaricare dati
  personali dei candidati.
- **FR-006**: Per ogni sostituzione MUST restare possibile tornare al metodo
  attuale con la sola configurazione, finché la nuova strada non è collaudata.
- **FR-007**: L'Area personale MUST mostrare, solo sul server di test e solo
  agli amministratori, il token SSO completo con i suoi campi diagnostici.
  *(Fatto su questo branch.)*

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: La matrice di verifica è compilata per segretario, componente e
  RdP su tutte le API candidate.
- **SC-002**: Un componente non segretario non risulta più segretario nell'app.
- **SC-003**: L'elenco bandi del referente è completo anche oltre 5 pagine.
- **SC-004**: L'import candidati di una sessione impiega meno di oggi e
  trasferisce solo i candidati di quella sessione.

## Assumptions

- Le API sono chiamate con il token SSO dell'utente emesso da
  `sso.test.si.cnr.it` (client `selezioni`).
- Il contratto pubblicato su test anticipa quello di produzione; va verificato
  prima del rilascio.

## Fuori perimetro

- Scrittura verso Selezioni Online (esiti, punteggi, operazioni sulle domande):
  sarà valutata con l'integrazione Geban.
- Ruoli applicativi da ACE: spec 012.
