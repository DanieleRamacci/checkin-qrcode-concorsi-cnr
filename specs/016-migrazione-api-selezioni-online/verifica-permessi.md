# Verifica permessi API Selezioni Online (spec 016, User Story 1)

## Come ottenere il token

1. Su Coolify test: `API_TEST_ACCESS=1` (solo server di test).
2. Login nell'app con l'utente da provare (deve essere admin per vedere il
   riquadro).
3. Area personale → "Mostra accesso API" → "Copia token SSO".
4. Controllare nei campi mostrati che `iss` sia
   `https://sso.test.si.cnr.it/auth/realms/cnr` e `azp` sia `selezioni`.
5. A fine prova premere **Esci**.

## Comandi

```bash
export SOL=https://cool-jconon.test.si.cnr.it
export TOKEN='<token SSO copiato>'
export BANDO='<id del bando, es. workspace://SpacesStore/...>'
export SESSIONE='<descrizione sessione, es. "Roma - 15/01/2027 09:00">'
export UTENTE='<username CNR>'

h=(-H "Authorization: Bearer $TOKEN" -H "Accept: application/json" -s -w '\nHTTP %{http_code} in %{time_total}s\n')

curl "${h[@]}" "$SOL/openapi/v1/call/commissions"
curl "${h[@]}" "$SOL/openapi/v1/call/$BANDO"
curl "${h[@]}" "$SOL/openapi/v1/call/$BANDO/commission"
curl "${h[@]}" "$SOL/openapi/v1/call/$BANDO/rdp"
curl "${h[@]}" "$SOL/openapi/v1/call/registry/rdp/calls?username=$UTENTE"
curl "${h[@]}" "$SOL/openapi/v1/call/exam-sessions/$BANDO"
curl "${h[@]}" -X POST -G --data-urlencode "session=$SESSIONE" "$SOL/openapi/v1/call/exam-sessions/$BANDO"
curl "${h[@]}" "$SOL/openapi/v1/user/role-manager"
```

L'id del bando va codificato nell'URL se contiene `/` o `:` (come fa oggi il
backend con `quote`).

Non salvare in questo file risposte con dati personali di candidati: annotare
solo stato, forma dei dati e campi presenti.

## Matrice

| API | Segretario | Componente non segretario | RdP | Forma risposta / campi utili | Note |
|---|---|---|---|---|---|
| `GET /call/commissions` | | | | | riferimento attuale |
| `GET /call/{id}` | | | | | |
| `GET /call/{id}/commission` | | | | | serve campo "abilitato" e ruolo |
| `GET /call/{id}/rdp` | | | | | |
| `GET /call/registry/rdp/calls?username=` | | | | | |
| `GET /call/exam-sessions/{id}` | | | | | contiene ancora i candidati? |
| `POST /call/exam-sessions/{id}?session=` | | | | | JSON o CSV? |
| `GET /user/role-manager` | | | | | |

Legenda: 200 / 401 / 403 / 404, più il tempo di risposta.

## Esito

### Prima verifica — 2026-12-11, utente segretario (token da sso.test, client `selezioni`)

| API | Esito | Tempo | Note |
|---|---|---|---|
| `GET /call/commissions` | **200** | 4,4 s | 104 bandi; campi `abilitato, dataFine, disabled, display, id, objectTypeId, profilo, sede, struttura, title`. `profilo` è il profilo del bando, non il ruolo dell'utente: il ruolo resta non disponibile |
| `GET /call/{id}` | **200** | 0,2 s | Oggetto CMIS del bando (`cmis:*`, `allowableActions`, …): usabile per i metadati per id |
| `GET /call/{id}/commission` | **401** | 0,1 s | `ResponseStatusException 401 UNAUTHORIZED`: non accessibile al segretario |
| `GET /call/{id}/rdp` | **401** | 0,1 s | Come sopra |
| `GET /call/registry/rdp/calls?username=` | **401** | 0,1 s | Come sopra |
| `GET /user/role-manager` | **200** | 0,1 s | Oggetto vuoto per questo utente |
| `GET /call/exam-sessions/{id}` | **200** | **71 s** | 487 KB: 3 sessioni con **tutti i candidati** (1013) e i loro dati completi (`fiscalCode`, documento, email, …) |
| `POST /call/exam-sessions/{id}?session=` | **200** | **71 s** | Risponde in **CSV** (`text/csv`, allegato con nome sessione), solo i candidati della sessione richiesta (prova su una sessione da 1 candidato: 422 byte). Colonne: `firstName, lastName, birthdate, fiscalCode, documentType, documentNumber, documentDate, documentIssuedBy, location, date, documentId, uid, email`. Con `Accept: application/json` risponde 406; senza `session` 400 |

Osservazioni:

- La durata del token SSO è **300 secondi**: le prove manuali vanno fatte
  subito dopo averlo copiato.
- Il 401 su `commission`, `rdp` e `registry` arriva subito (0,1 s) con un
  messaggio applicativo: è un rifiuto di permesso, non un problema di token
  (lo stesso token funziona su `commissions` e `call/{id}`).

- La POST per una sola sessione impiega **lo stesso tempo** della GET di tutto
  il bando (71 s contro 71-76 s): Selezioni Online sembra calcolare comunque
  tutte le sessioni e poi filtrare. Il passaggio alla POST riduce i dati
  personali trasferiti, non il tempo.
- Le colonne del CSV coincidono con i campi JSON della GET: il parser
  dell'import va adattato al CSV, i dati sono gli stessi.

### Da completare

- Stesse prove con un componente non segretario e con un RdP.
- Chiedere al team Selezioni Online perché `exam-sessions` impiega circa 70 s
  anche per una sessione con un candidato, e se può esistere una variante
  che restituisce solo l'elenco delle sessioni senza candidati.
- Chiedere al team Selezioni Online se `call/{id}/commission` e `call/{id}/rdp`
  possono essere aperte in lettura ai componenti della commissione e all'RdP
  del bando.

### Decisioni provvisorie

- **US2 (ruolo dal bando)** e **US3 (bandi del referente)**: bloccate finché
  Selezioni Online non apre le API ai ruoli interessati.
- **US4 (candidati per sessione)**: fattibile subito con il ruolo segretario
  (POST in CSV). Riduce i dati personali trasferiti (solo la sessione
  richiesta invece di tutto il bando) ma non il tempo (~70 s), che dipende da
  Selezioni Online.
- **US5**: dipende da `call/{id}/rdp` e `call/{id}/commission`, bloccata come
  US2.

- Eseguita da: Daniele Ramacci, con Claude Code
