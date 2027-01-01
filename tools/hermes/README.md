# ClipPilot für eigene Agents

Schnittstelle unter `https://<projekt>.supabase.co/functions/v1/agent`, Anmeldung mit `Authorization: Bearer <Schlüssel>`.
Schlüssel legt man in der App unter Profil → Agents an.

## Hermes einrichten

1. Diesen Ordner nach `~/.hermes/skills/clippilot-posten/` kopieren (`SKILL.md` und `clippilot.mjs`).
2. Schlüssel als `CLIPPILOT_API_KEY=…` in `~/.hermes/.env`.
3. Optional MCP, in `~/.hermes/config.yaml`:

```yaml
mcp_servers:
  clippilot:
    url: 'https://<projekt>.supabase.co/functions/v1/agent/mcp'
    headers:
      Authorization: 'Bearer ${CLIPPILOT_API_KEY}'
```

## REST

| Aufruf                               | Zweck                                                   |
| ------------------------------------ | ------------------------------------------------------- |
| `GET /v1/accounts`                   | Konten, Nischen, Freigabe-Modus                         |
| `GET /v1/ideas/today`                | Ideen von heute                                         |
| `GET /v1/footage`                    | schon verwendete Rohdateien                             |
| `POST /v1/videos`                    | Upload-Link; danach `PUT` der MP4 (höchstens 50 MB)     |
| `POST /v1/posts`                     | posten oder planen, Kopfzeile `Idempotency-Key` möglich |
| `GET /v1/posts`, `GET /v1/posts/:id` | was wurde wann gepostet                                 |
| `DELETE /v1/posts/:id`               | eigenen, offenen Auftrag zurückziehen                   |

Grenzen je Schlüssel: 120 Aufrufe pro Minute; je Nutzer 50 Uploads in 24 Stunden.
