# FF Social

Pannello di programmazione post per **LinkedIn**, **Instagram** e **Threads** di Fabio Fregoni, con server **MCP** integrato per Claude.

- Node 24, zero dipendenze (http + `node:sqlite`)
- Dati e media in `/data` (volume Docker)
- MCP (Streamable HTTP, stateless): `POST /mcp/<API_TOKEN>`
- Upload media: `POST /api/media` con `Authorization: Bearer <API_TOKEN>` e `X-Filename`
- Deploy: `deploy/docker-compose.yml` (variabili `ADMIN_PASSWORD`, `API_TOKEN`, `SESSION_SECRET` solo sul VPS)
