# Domain 1: Backstage Development Workflow (24%)

This domain covers the day-to-day mechanics of working with a Backstage project: installing dependencies, running the app locally, compiling TypeScript, and building Docker images.

## Exam Objectives

- Build and run Backstage projects locally
- Understand local development workflows
- Compile a Backstage project with TypeScript
- Download and install dependencies for a Backstage project with NPM/Yarn
- Use Docker to build a container image of a Backstage project

---

## 1. Download and Install Dependencies with Yarn

### What You Need to Know

Backstage uses **Yarn workspaces** to manage a monorepo containing multiple packages. In this repo, the Backstage app lives in the `foo/` directory and contains:

- `foo/package.json` -- root workspace definition
- `foo/packages/app/` -- the React frontend
- `foo/packages/backend/` -- the Node.js backend
- `foo/plugins/` -- custom plugins (empty by default)

The workspace configuration in `foo/package.json` declares which directories contain packages:

```json
"workspaces": {
  "packages": [
    "packages/*",
    "plugins/*"
  ]
}
```

This means Yarn will treat `packages/app`, `packages/backend`, and anything in `plugins/` as linked packages within the same project.

### Yarn Version

This project uses **Yarn 4.4.1** (Yarn Berry), not Yarn Classic (v1). The version is pinned in two places:

- `foo/.yarnrc.yml` -- points to the bundled Yarn binary:
  ```yaml
  nodeLinker: node-modules
  yarnPath: .yarn/releases/yarn-4.4.1.cjs
  ```
- `foo/package.json` -- declares the package manager:
  ```json
  "packageManager": "yarn@4.4.1"
  ```

The `nodeLinker: node-modules` setting tells Yarn 4 to install packages into a traditional `node_modules/` directory (rather than Yarn's Plug'n'Play mode). Backstage requires this setting.

### Node.js Version

The project requires **Node.js 22 or 24** (see `foo/package.json`):

```json
"engines": {
  "node": "22 || 24"
}
```

### Hands-On: Install Dependencies

```bash
# Navigate to the Backstage app directory
cd foo

# If you haven't enabled corepack (provides Yarn):
corepack enable

# Install all dependencies for every workspace package
yarn install
```

This single `yarn install` command:
1. Reads the root `package.json` and `yarn.lock`
2. Installs dependencies for the root workspace
3. Installs dependencies for `packages/app` and `packages/backend`
4. Links `packages/app` into the backend (the backend's `package.json` has `"app": "link:../app"`)

After installation, you'll see a `node_modules/` directory at the root and inside each package.

### Key Concepts

| Concept | Detail |
|---|---|
| **Yarn Workspaces** | A single `yarn install` at the root handles all packages |
| **nodeLinker** | Must be `node-modules` for Backstage (not PnP) |
| **Lockfile** | `yarn.lock` pins exact dependency versions for reproducibility |
| **Corepack** | Node.js utility that manages Yarn versions; run `corepack enable` first |
| **link: protocol** | The backend depends on the frontend via `"app": "link:../app"` |

---

## 2. Build and Run Backstage Projects Locally

### What You Need to Know

Backstage runs as **two processes** during local development:

| Process | Port | Technology | What It Does |
|---|---|---|---|
| Frontend | 3000 | React (webpack dev server) | Serves the UI, hot-reloads on changes |
| Backend | 7007 | Node.js (Express) | Serves APIs (catalog, auth, scaffolder, etc.) |

The frontend proxies API requests to the backend. Both URLs are configured in `foo/app-config.yaml`:

```yaml
app:
  baseUrl: http://localhost:3000

backend:
  baseUrl: http://localhost:7007
  listen:
    port: 7007
```

### Hands-On: Start the Dev Server

```bash
cd foo

# Start both frontend and backend in development mode
yarn start
```

The `start` script is defined in `foo/package.json`:

```json
"start": "dotenv -- backstage-cli repo start"
```

Breaking this down:
- **`dotenv`** -- loads environment variables from `foo/.env` (GitHub OAuth credentials, tokens)
- **`backstage-cli repo start`** -- starts both the `app` and `backend` packages concurrently

Once running:
- Open **http://localhost:3000** in your browser to see the Backstage UI
- The backend API is available at **http://localhost:7007**
- Changes to frontend code in `packages/app/src/` will hot-reload automatically
- Changes to backend code in `packages/backend/src/` will restart the backend automatically

### Environment Variables

The `foo/.env` file provides secrets needed at runtime:

```
AUTH_GITHUB_CLIENT_ID=<your-client-id>
AUTH_GITHUB_CLIENT_SECRET=<your-client-secret>
```

These are referenced in `foo/app-config.yaml` using the `${VAR_NAME}` syntax:

```yaml
auth:
  providers:
    github:
      development:
        clientId: ${AUTH_GITHUB_CLIENT_ID}
        clientSecret: ${AUTH_GITHUB_CLIENT_SECRET}
```

### Database

For local development, the app uses an **in-memory SQLite database** (no setup required):

```yaml
backend:
  database:
    client: better-sqlite3
    connection: ':memory:'
```

This means catalog data is **not persisted** across restarts. Production uses PostgreSQL (see Domain 2).

### Key Concepts

| Concept | Detail |
|---|---|
| **`yarn start`** | Starts both frontend (3000) and backend (7007) |
| **`dotenv`** | Loads `.env` variables before starting |
| **`backstage-cli`** | The CLI that orchestrates builds, starts, linting, etc. |
| **Hot reload** | Frontend changes auto-refresh; backend changes auto-restart |
| **In-memory DB** | Local dev uses SQLite in memory; data lost on restart |

---

## 3. Compile a Backstage Project with TypeScript

### What You Need to Know

Backstage is written in **TypeScript**. The TypeScript compiler (`tsc`) performs type checking across the entire monorepo. This is separate from the build process -- `tsc` only checks types, it doesn't produce runnable output (the `backstage-cli` handles bundling).

The root TypeScript config is at `foo/tsconfig.json`:

```json
{
  "extends": "@backstage/cli/config/tsconfig.json",
  "include": [
    "packages/*/src",
    "packages/*/config.d.ts",
    "plugins/*/src",
    "plugins/*/config.d.ts",
    "plugins/*/dev",
    "plugins/*/migrations"
  ],
  "exclude": ["node_modules"],
  "compilerOptions": {
    "outDir": "dist-types",
    "rootDir": ".",
    "jsx": "react-jsx"
  }
}
```

Key points:
- **`extends`** -- inherits base TypeScript settings from `@backstage/cli` (strict mode, module resolution, etc.)
- **`include`** -- type-checks source files in `packages/*/src` and `plugins/*/src`
- **`jsx: react-jsx`** -- uses the modern React JSX transform (no need to `import React`)
- **`outDir: dist-types`** -- type declaration output goes to `dist-types/`

### Hands-On: Run Type Checking

```bash
cd foo

# Quick type check (skips library type checking for speed)
yarn tsc

# Full type check (checks all library types too -- slower but more thorough)
yarn tsc:full
```

The scripts are defined in `foo/package.json`:

```json
"tsc": "tsc",
"tsc:full": "tsc --skipLibCheck false --incremental false"
```

- **`yarn tsc`** -- fast check, skips `.d.ts` files from `node_modules`. Good for iterative development.
- **`yarn tsc:full`** -- complete check with no shortcuts. Use before committing or in CI.

### When to Run `tsc`

- After making code changes to catch type errors early
- Before building the backend (`yarn build:backend`)
- In CI/CD pipelines to gate merges on type correctness

### Common Type Errors

| Error | Likely Cause |
|---|---|
| `Cannot find module '@backstage/...'` | Missing dependency; run `yarn install` |
| `Type 'X' is not assignable to type 'Y'` | Incorrect prop types or API usage |
| `Property 'foo' does not exist on type` | Using an API that changed in a Backstage upgrade |

---

## 4. Understand Local Development Workflows

### What You Need to Know

A typical local development cycle looks like this:

```
yarn install  -->  yarn start  -->  edit code  -->  (auto-reload)  -->  yarn tsc  -->  yarn test
```

### Available Scripts

All scripts are run from the `foo/` directory:

| Command | Purpose |
|---|---|
| `yarn install` | Install/update all dependencies |
| `yarn start` | Start frontend + backend in dev mode |
| `yarn tsc` | Type-check the entire project |
| `yarn tsc:full` | Full type check (no shortcuts) |
| `yarn build:backend` | Build the backend for production |
| `yarn build:all` | Build all packages |
| `yarn build-image` | Build a Docker container image |
| `yarn test` | Run tests |
| `yarn test:all` | Run tests with coverage |
| `yarn lint` | Lint changed files (since `origin/main`) |
| `yarn lint:all` | Lint all files |
| `yarn fix` | Auto-fix lint issues |
| `yarn prettier:check` | Check formatting |
| `yarn clean` | Remove build artifacts |
| `yarn new` | Scaffold a new plugin or package |

### Project Structure

```
foo/
├── package.json              # Root workspace config + scripts
├── backstage.json            # Backstage version (1.47.0)
├── tsconfig.json             # TypeScript config
├── app-config.yaml           # Main Backstage configuration
├── app-config.local.yaml     # Local overrides (gitignored)
├── app-config.production.yaml # Production overrides
├── .env                      # Environment variables (gitignored)
├── .yarnrc.yml               # Yarn 4 settings
├── yarn.lock                 # Dependency lockfile
├── packages/
│   ├── app/                  # Frontend React application
│   │   ├── package.json      # Frontend dependencies (role: "frontend")
│   │   └── src/
│   │       ├── App.tsx       # Main app component with routes
│   │       ├── apis.ts       # API factories
│   │       └── components/   # UI components (catalog page, search, root layout)
│   └── backend/              # Backend Node.js server
│       ├── package.json      # Backend dependencies (role: "backend")
│       ├── Dockerfile        # Docker build instructions
│       └── src/
│           └── index.ts      # Backend entry point (registers all plugins)
├── plugins/                  # Custom plugins (empty by default)
└── examples/                 # Default example catalog data
```

### The `backstage-cli`

The `@backstage/cli` package is the core tooling for Backstage projects. It wraps webpack, Jest, ESLint, and other tools with Backstage-specific configurations. Key commands:

- `backstage-cli repo start` -- start all packages in dev mode
- `backstage-cli repo build --all` -- build all packages for production
- `backstage-cli repo test` -- run tests across all packages
- `backstage-cli repo lint` -- lint code across all packages
- `backstage-cli package build` -- build a single package
- `backstage-cli new` -- scaffold a new plugin or package interactively

### Config File Layering

Backstage supports multiple config files that are **merged** together. Later files override earlier ones:

1. `app-config.yaml` -- base configuration (always loaded)
2. `app-config.local.yaml` -- local developer overrides (gitignored)
3. `app-config.production.yaml` -- production overrides (loaded when `NODE_ENV=production`)

You can also pass `--config` flags explicitly:

```bash
node packages/backend --config app-config.yaml --config app-config.production.yaml
```

---

## 5. Use Docker to Build a Container Image

### What You Need to Know

Building a Backstage Docker image is a **multi-step process**. You must build the backend bundle first, then build the Docker image from the output.

The Dockerfile is at `foo/packages/backend/Dockerfile` and is designed to be run with the repo root (`foo/`) as the Docker context.

### Hands-On: Build the Docker Image

```bash
cd foo

# Step 1: Install dependencies
yarn install --immutable

# Step 2: Type-check (optional but recommended)
yarn tsc

# Step 3: Build the backend (produces dist/bundle.tar.gz and dist/skeleton.tar.gz)
yarn build:backend

# Step 4: Build the Docker image
yarn build-image
```

The `build-image` script in `foo/packages/backend/package.json` runs:

```json
"build-image": "docker build ../.. -f Dockerfile --tag backstage"
```

This executes from `packages/backend/`, so `../..` points to `foo/` (the repo root), and `-f Dockerfile` references `packages/backend/Dockerfile`.

### Understanding the Dockerfile

The Dockerfile at `foo/packages/backend/Dockerfile` does the following:

```dockerfile
# Base image: Node.js 24 on Debian Trixie (slim)
FROM node:24-trixie-slim

# Install build tools needed by native modules (node-gyp, isolate-vm)
RUN apt-get update && apt-get install -y python3 g++ build-essential

# Install SQLite development libraries
RUN apt-get install -y libsqlite3-dev

# Run as non-root user for security
USER node
WORKDIR /app

# Copy Yarn config and Backstage version
COPY --chown=node:node .yarn ./.yarn
COPY --chown=node:node .yarnrc.yml ./
COPY --chown=node:node backstage.json ./

# Set production mode
ENV NODE_ENV=production

# Copy lockfile + skeleton (package.json files only) and install dependencies
COPY --chown=node:node yarn.lock package.json packages/backend/dist/skeleton.tar.gz ./
RUN tar xzf skeleton.tar.gz && rm skeleton.tar.gz
RUN yarn workspaces focus --all --production

# Copy example data
COPY --chown=node:node examples ./examples

# Copy the backend bundle and config files
COPY --chown=node:node packages/backend/dist/bundle.tar.gz app-config*.yaml ./
RUN tar xzf bundle.tar.gz && rm bundle.tar.gz

# Start the backend server with both config files
CMD ["node", "packages/backend", "--config", "app-config.yaml", "--config", "app-config.production.yaml"]
```

### Key Docker Concepts for the Exam

| Concept | Detail |
|---|---|
| **Two-phase build** | You build the app locally first (`yarn build:backend`), then `docker build` packages the output |
| **skeleton.tar.gz** | Contains only `package.json` files -- used for a cacheable `yarn install` layer |
| **bundle.tar.gz** | Contains the compiled backend code |
| **Layer ordering** | Dependencies change less often than code, so they're installed first for better caching |
| **Non-root user** | The `USER node` directive runs the app as a non-privileged user |
| **Config layering** | The CMD loads both `app-config.yaml` and `app-config.production.yaml` |
| **`.dockerignore`** | Excludes `node_modules/`, source code, local configs, and `.git/` from the build context |

### The `.dockerignore` File

`foo/.dockerignore` keeps the build context small and avoids leaking source code into the image:

```
.git
.yarn/cache
.yarn/install-state.gz
node_modules
packages/*/src
packages/*/node_modules
plugins
*.local.yaml
```

### Running the Container

After building, you can run the container:

```bash
# Run with default config (in-memory SQLite, local example data)
docker run -p 7007:7007 backstage

# Run with environment variables for production (PostgreSQL)
docker run -p 7007:7007 \
  -e POSTGRES_HOST=host.docker.internal \
  -e POSTGRES_PORT=5432 \
  -e POSTGRES_USER=backstage \
  -e POSTGRES_PASSWORD=secret \
  backstage
```

In the container, the frontend is served by the backend (via `plugin-app-backend`), so everything runs on **port 7007** (unlike local dev where they're split across 3000 and 7007).

---

## Exercises

1. **Install and run**: Navigate to `foo/`, run `yarn install`, then `yarn start`. Open http://localhost:3000 and explore the UI.

2. **Type checking**: Introduce a deliberate type error in `foo/packages/app/src/App.tsx` (e.g., pass a wrong prop), then run `yarn tsc` to see the error. Fix it and re-run.

3. **Build the backend**: Run `yarn build:backend` and examine the output in `foo/packages/backend/dist/`. Look at `skeleton.tar.gz` and `bundle.tar.gz`.

4. **Build a Docker image**: Follow the full build sequence (`yarn install --immutable && yarn tsc && yarn build:backend && yarn build-image`), then run `docker run -p 7007:7007 backstage` and open http://localhost:7007.

5. **Explore config layering**: Create a `foo/app-config.local.yaml` that overrides the app title:
   ```yaml
   app:
     title: My Custom Backstage
   ```
   Restart the dev server and verify the title changed.

6. **Understand workspaces**: Run `yarn workspaces list` from `foo/` to see all workspace packages. Examine how the backend's `package.json` references the frontend via `"app": "link:../app"`.
