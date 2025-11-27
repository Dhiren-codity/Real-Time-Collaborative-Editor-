## Real-Time Collaborative Editor

Production-ready, Google Docs–style editor with operational-transform powered collaboration, live cursors, persistent document metadata, and websocket synchronization. The stack is intentionally lightweight so it can be hosted on any VPS or container platform.

### Highlights
- **Y.js + TipTap** editor for deterministic, offline-friendly collaboration.
- **WebSocket gateway** backed by LevelDB persistence to recover state after restarts.
- **Express API** with SQLite (via `better-sqlite3`) for document metadata, titles, and auditing.
- **React + Vite** frontend with React Router, live presence indicators, and optimistic UX.
- **Docker & Compose** recipes plus environment templates for turnkey deployments.

### Project Structure
```
server/  # Express API + y-websocket gateway
web/     # Vite/React client
storage/ # Created at runtime to persist Yjs docs + SQLite DB
```

### Prerequisites
- Node.js 20+ and npm 10+
- Git

### Local Development
1. **Clone & install**
   ```bash
   git clone git@github.com:Dhiren-codity/Real-Time-Collaborative-Editor-.git
   cd Real-Time-Collaborative-Editor-
   ```
2. **Backend**
   ```bash
   cd server
   cp env.example .env   # adjust ports/origins as needed
   npm install
   npm run dev
   ```
3. **Frontend (new terminal)**
   ```bash
   cd web
   cp env.example .env
   npm install
   npm run dev
   ```
4. Visit `http://localhost:5173` (or the port Vite prints) and start editing. The editor connects to `http://localhost:4000` by default.

### Quality & Tooling
- `npm run lint` in either package for ESLint.
- `npm run build` creates production artifacts and runs TypeScript checks.
- The backend ships with strict TypeScript + ESLint (`@typescript-eslint/no-misused-promises`) to guard async handler mistakes.

### Docker & Deployment
```bash
docker compose up --build
```
- API exposed on `http://localhost:4000`
- Frontend served via Nginx on `http://localhost:4173`

Override API endpoints during container builds by passing new build args to the `web` service or editing `web/env.example` before running `npm run build`.

### Production Notes
- Place the API behind HTTPS (Caddy, Nginx, or a managed load balancer) so the websocket upgrade is encrypted.
- Mount `./storage` (or point `DATA_DIR`) to a persistent volume; it stores both the SQLite metadata DB and Yjs LevelDB updates.
- Horizontal scaling: run one API/websocket instance per document shard or back persistence with Redis + awareness via `y-redis` (drop-in, not included here).
- Add your authentication/authorization layer by protecting the `/api/docs/*` routes and propagating user info to `awareness`.

### Testing the Flow
- Create a few docs at `/`
- Share the document URL in multiple browser tabs to watch live cursors and text sync
- Rename documents inline; metadata instantly updates in the list view

### Next Steps
- Hook into your identity provider and propagate profile pictures via `awareness`
- Provision SSL certificates for production transports
- Deploy containers to Render/Fly.io/railway or push images to GHCR/ECR

