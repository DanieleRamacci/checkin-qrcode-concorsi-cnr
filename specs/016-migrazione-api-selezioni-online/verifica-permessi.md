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

- Data verifica:
- Eseguita da:
- Decisioni:
