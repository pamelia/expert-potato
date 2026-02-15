# Domain 2: Backstage Infrastructure (22%)

This domain covers the architectural foundations of Backstage: how the framework is structured, how to configure it, how the client and server communicate, and how to deploy it to production.

## Exam Objectives

- Understand the Backstage framework
- Configure Backstage
- Deploy Backstage to production
- Understand Backstage client-server architecture

---

## 1. Understand the Backstage Framework

### What You Need to Know

Backstage is an **open-source developer portal platform** built by Spotify and donated to the CNCF. It is not a single application but a **framework** you use to build your own developer portal.

### Core Architecture

Backstage is built on a **plugin architecture** with three layers:

```
┌─────────────────────────────────────────────────┐
│                   Frontend (React)               │
│   packages/app/  -- React SPA on port 3000       │
│   Plugins render UI: catalog pages, docs, etc.   │
├─────────────────────────────────────────────────┤
│                   Backend (Node.js)              │
│   packages/backend/  -- Express server on 7007   │
│   Plugins provide APIs: /api/catalog, /api/auth  │
├─────────────────────────────────────────────────┤
│               External Services                  │
│   GitHub, GitLab, Kubernetes, databases, etc.    │
└─────────────────────────────────────────────────┘
```

### The New Backend System

This project uses the **new backend system** (introduced in Backstage 1.x). In this model, the backend is assembled by adding plugins to a `Backend` instance.

See `foo/packages/backend/src/index.ts`:

```typescript
import { createBackend } from '@backstage/backend-defaults';

const backend = createBackend();

backend.add(import('@backstage/plugin-app-backend'));
backend.add(import('@backstage/plugin-proxy-backend'));
backend.add(import('@backstage/plugin-scaffolder-backend'));
backend.add(import('@backstage/plugin-scaffolder-backend-module-github'));
backend.add(import('@backstage/plugin-techdocs-backend'));
backend.add(import('@backstage/plugin-auth-backend'));
backend.add(import('@backstage/plugin-auth-backend-module-github-provider'));
backend.add(import('@backstage/plugin-catalog-backend'));
// ... more plugins
backend.add(import('@backstage/plugin-kubernetes-backend'));

backend.start();
```

Key concepts:
- **`createBackend()`** -- creates a new backend instance with default services (config, logging, database, etc.)
- **`backend.add()`** -- registers a plugin or module; each plugin provides API routes and services
- **`backend.start()`** -- starts the HTTP server and initializes all registered plugins
- **Modules** -- extend plugins (e.g., `plugin-auth-backend-module-github-provider` adds GitHub OAuth to the auth plugin)

### Frontend Architecture

The frontend is a React single-page application (SPA) assembled in `foo/packages/app/src/App.tsx`:

```typescript
import { createApp } from '@backstage/app-defaults';

const app = createApp({
  apis,                    // API factories (SCM integrations)
  bindRoutes({ bind }) {   // Cross-plugin route bindings
    bind(catalogPlugin.externalRoutes, {
      createComponent: scaffolderPlugin.routes.root,
      viewTechDoc: techdocsPlugin.routes.docRoot,
    });
  },
  components: {
    SignInPage: props => (
      <SignInPage {...props} auto provider={{ ... }} />
    ),
  },
});
```

Key concepts:
- **`createApp()`** -- assembles the frontend from configured APIs, routes, and components
- **Route binding** -- connects external routes between plugins (e.g., "Create Component" in catalog navigates to the scaffolder)
- **`FlatRoutes`** -- defines URL-to-component mappings (`/catalog`, `/docs`, `/create`, etc.)

### Built-In Plugin Categories

| Category | Examples | Purpose |
|---|---|---|
| **Catalog** | `plugin-catalog-backend`, `plugin-catalog` | Track and discover software components |
| **Scaffolder** | `plugin-scaffolder-backend`, `plugin-scaffolder` | Create new projects from templates |
| **TechDocs** | `plugin-techdocs-backend`, `plugin-techdocs` | Documentation-as-code |
| **Auth** | `plugin-auth-backend` + provider modules | Authentication and identity |
| **Search** | `plugin-search-backend`, `plugin-search` | Full-text search across catalog and docs |
| **Permissions** | `plugin-permission-backend` | Role-based access control |
| **Kubernetes** | `plugin-kubernetes-backend`, `plugin-kubernetes` | View K8s workloads for catalog entities |

---

## 2. Configure Backstage

### What You Need to Know

Backstage configuration is managed through **YAML config files**. The primary config file is `foo/app-config.yaml`.

### Config File Hierarchy

Multiple config files are merged together, with later files overriding earlier ones:

| File | Purpose | When Loaded |
|---|---|---|
| `app-config.yaml` | Base configuration | Always |
| `app-config.local.yaml` | Developer-specific overrides | Always (gitignored) |
| `app-config.production.yaml` | Production settings | When `NODE_ENV=production` |

### Key Configuration Sections

#### App Settings

```yaml
app:
  title: Scaffolded Backstage App      # Browser tab title
  baseUrl: http://localhost:3000        # Frontend URL
```

#### Backend Settings

```yaml
backend:
  baseUrl: http://localhost:7007        # Backend API URL
  listen:
    port: 7007                          # Port to bind
  csp:
    connect-src: ["'self'", 'http:', 'https:']
  cors:
    origin: http://localhost:3000       # Allowed frontend origin
    methods: [GET, HEAD, PATCH, POST, PUT, DELETE]
    credentials: true
  database:
    client: better-sqlite3              # Database driver
    connection: ':memory:'              # Connection string
```

#### Integrations (Source Code Management)

```yaml
integrations:
  github:
    - host: github.com
      token: ${GITHUB_TOKEN}            # Personal Access Token
```

Integrations connect Backstage to external code hosts. The `${GITHUB_TOKEN}` syntax reads from environment variables.

#### Authentication

```yaml
auth:
  environment: development
  providers:
    github:
      development:
        clientId: ${AUTH_GITHUB_CLIENT_ID}
        clientSecret: ${AUTH_GITHUB_CLIENT_SECRET}
        signIn:
          resolvers:
            - resolver: usernameMatchingUserEntityName
```

The `usernameMatchingUserEntityName` resolver maps a GitHub username to a Backstage User entity with the same `metadata.name`.

#### TechDocs

```yaml
techdocs:
  builder: 'local'           # 'local' or 'external' (CI/CD)
  generator:
    runIn: 'docker'           # 'docker' or 'local'
  publisher:
    type: 'local'             # 'local', 'googleGcs', or 'awsS3'
```

#### Catalog Locations

```yaml
catalog:
  rules:
    - allow: [Component, System, API, Resource, Location]
  locations:
    - type: file
      target: ../../examples/entities.yaml
    - type: file
      target: ../../../backstage/catalog/catalog-info.yaml
      rules:
        - allow: [System, Component]
```

Locations define **where Backstage discovers catalog entities**. Paths are relative to `packages/backend/`. The `rules` field restricts which entity kinds are allowed from each source.

#### Permissions

```yaml
permission:
  enabled: true
```

When enabled, the permission framework controls access to Backstage actions. This project uses an allow-all policy (`plugin-permission-backend-module-allow-all-policy`).

### Environment Variable Substitution

Config values can reference environment variables with `${VAR_NAME}`. These are resolved at startup. Common sources:
- `.env` file (loaded by `dotenv` in the `start` script)
- Shell environment
- Container environment (`docker run -e`)

### Hands-On: Explore Configuration

```bash
cd foo

# View the main config
cat app-config.yaml

# View production overrides (note: PostgreSQL instead of SQLite)
cat app-config.production.yaml

# See how the config layering changes the database:
# - app-config.yaml:            better-sqlite3 + ':memory:'
# - app-config.production.yaml: pg + ${POSTGRES_HOST}
```

---

## 3. Understand Backstage Client-Server Architecture

### What You Need to Know

Backstage follows a **client-server architecture** where the React frontend communicates with the Node.js backend through HTTP APIs.

### Request Flow

```
Browser (React SPA)
    │
    │  HTTP requests to /api/*
    ▼
Backend (Express on port 7007)
    │
    ├── /api/catalog/...      → Catalog Plugin
    ├── /api/auth/...         → Auth Plugin
    ├── /api/scaffolder/...   → Scaffolder Plugin
    ├── /api/techdocs/...     → TechDocs Plugin
    ├── /api/search/...       → Search Plugin
    ├── /api/kubernetes/...   → Kubernetes Plugin
    └── /api/proxy/...        → Proxy Plugin (forwards to external services)
```

### Development vs Production

| Aspect | Development | Production |
|---|---|---|
| **Frontend** | Webpack dev server on port 3000 | Static files served by backend |
| **Backend** | Node.js on port 7007 | Node.js on port 7007 |
| **Frontend serving** | Separate process | `plugin-app-backend` serves built frontend |
| **Database** | SQLite in-memory | PostgreSQL |
| **Ports** | 3000 (frontend) + 7007 (backend) | 7007 only |
| **Config** | `app-config.yaml` | `app-config.yaml` + `app-config.production.yaml` |

In development, the frontend dev server **proxies** API requests to the backend. In production, the `plugin-app-backend` plugin serves the compiled frontend static files directly from the backend process, so only one port is needed.

### Backend Plugin API Routes

Each backend plugin registers routes under `/api/<plugin-id>/`. For example:

- `GET /api/catalog/entities` -- list all catalog entities
- `POST /api/auth/github/start` -- begin GitHub OAuth flow
- `GET /api/techdocs/static/docs/...` -- fetch rendered documentation
- `POST /api/scaffolder/v2/tasks` -- create a new scaffolder task

### Frontend API Clients

Frontend plugins use **API refs** to call backend services. The `createApiFactory` pattern provides typed clients:

```typescript
// In packages/app/src/apis.ts
import { ScmIntegrationsApi, scmIntegrationsApiRef } from '@backstage/integration-react';

export const apis: AnyApiFactory[] = [
  createApiFactory({
    api: scmIntegrationsApiRef,
    deps: { configApi: configApiRef },
    factory: ({ configApi }) => ScmIntegrationsApi.fromConfig(configApi),
  }),
];
```

---

## 4. Deploy Backstage to Production

### What You Need to Know

Production deployment involves building a Docker image and running it with a persistent database (PostgreSQL) and proper configuration.

### Production Configuration

The file `foo/app-config.production.yaml` overrides the base config for production:

```yaml
app:
  baseUrl: http://localhost:7007          # Same as backend (single port)

backend:
  baseUrl: http://localhost:7007
  listen: ':7007'                         # Bind to all interfaces
  database:
    client: pg                            # PostgreSQL instead of SQLite
    connection:
      host: ${POSTGRES_HOST}
      port: ${POSTGRES_PORT}
      user: ${POSTGRES_USER}
      password: ${POSTGRES_PASSWORD}

auth:
  providers:
    guest: {}                             # Simple auth for demo
```

Key differences from development:
- **Database**: PostgreSQL (`pg`) instead of SQLite (`better-sqlite3`)
- **Base URLs**: Both `app` and `backend` share the same URL (port 7007) since the backend serves the frontend
- **Listen address**: `:7007` binds to all interfaces (accessible from outside the container)
- **Auth**: Simplified to `guest` for demo purposes (production would use OAuth)

### Build and Deploy Sequence

```bash
cd foo

# 1. Install dependencies
yarn install --immutable

# 2. Type check
yarn tsc

# 3. Build the backend (includes bundled frontend)
yarn build:backend

# 4. Build Docker image
yarn build-image

# 5. Run with PostgreSQL
docker run -p 7007:7007 \
  -e POSTGRES_HOST=your-db-host \
  -e POSTGRES_PORT=5432 \
  -e POSTGRES_USER=backstage \
  -e POSTGRES_PASSWORD=secret \
  backstage
```

### Kubernetes Deployment

In a typical production setup, Backstage is deployed to Kubernetes:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: backstage
spec:
  replicas: 1
  selector:
    matchLabels:
      app: backstage
  template:
    metadata:
      labels:
        app: backstage
    spec:
      containers:
        - name: backstage
          image: backstage:latest
          ports:
            - containerPort: 7007
          env:
            - name: POSTGRES_HOST
              valueFrom:
                secretKeyRef:
                  name: backstage-db
                  key: host
---
apiVersion: v1
kind: Service
metadata:
  name: backstage
spec:
  type: ClusterIP
  ports:
    - port: 7007
      targetPort: 7007
  selector:
    app: backstage
```

### Production Checklist

| Item | Detail |
|---|---|
| **Database** | Use PostgreSQL (not SQLite) for persistence |
| **Authentication** | Configure a real auth provider (GitHub, Google, Okta, etc.) |
| **Secrets** | Use environment variables or a secret manager, never hardcode |
| **Base URLs** | Set `app.baseUrl` and `backend.baseUrl` to the actual external URL |
| **CORS** | Update `backend.cors.origin` to match the frontend URL |
| **TechDocs** | Use `external` builder and cloud storage (`googleGcs` or `awsS3`) |
| **Search** | Configure a production search engine (PostgreSQL full-text or Elasticsearch) |
| **Ingress** | Set up a Kubernetes Ingress or load balancer for HTTPS |

---

## Exercises

1. **Explore the backend entry point**: Read `foo/packages/backend/src/index.ts` and list all the plugins that are registered. For each one, explain what it does.

2. **Config deep dive**: Open `foo/app-config.yaml` and `foo/app-config.production.yaml` side-by-side. List every value that changes between development and production.

3. **Test the API**: With Backstage running locally (`yarn start`), use `curl` to query the backend:
   ```bash
   # List catalog entities
   curl http://localhost:7007/api/catalog/entities | jq .

   # Check auth status
   curl http://localhost:7007/api/auth/v1/.info
   ```

4. **Add a configuration override**: Create `foo/app-config.local.yaml` with a custom organization name:
   ```yaml
   organization:
     name: My Lab Environment
   ```
   Restart the app and verify the change in the UI sidebar.

5. **Trace a request**: In the browser DevTools (Network tab), navigate to the Catalog page and observe the API calls made to the backend. Identify which plugin handles each request.

6. **Review production config**: Examine `foo/app-config.production.yaml` and explain why the `app.baseUrl` and `backend.baseUrl` are the same value (both port 7007), unlike development where they differ.
