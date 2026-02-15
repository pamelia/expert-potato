# Backstage Exam Prep

Example catalog entities and configurations mapped to the **Certified Backstage Associate (CBA)** exam domains.

## Catalog Entities

| Entity | File | Kind | CBA Domain |
|---|---|---|---|
| System + Components | `catalog/catalog-info.yaml` | System, Component | 3. Backstage Catalog |
| Platform Team | `catalog/group.yaml` | Group | 3. Backstage Catalog |
| Exam Student | `catalog/user.yaml` | User | 3. Backstage Catalog |
| Policy API | `catalog/api.yaml` | API | 3. Backstage Catalog |
| Policy Template | `catalog/template.yaml` | Template | 4. Customizing Backstage |

## Registering Entities in Your Backstage Instance

Once your Backstage app is running (see `setup.sh`), register these entities:

1. Open Backstage at `http://localhost:3000`
2. Go to **Create** (or the **Register** button in the Catalog)
3. Enter the URL or file path to `catalog/catalog-info.yaml`
4. Backstage will discover the entities and add them to the catalog

You can also configure automatic ingestion in `app-config.yaml`:

```yaml
catalog:
  locations:
    - type: file
      target: ../backstage/catalog/catalog-info.yaml
      rules:
        - allow: [System, Component]
    - type: file
      target: ../backstage/catalog/group.yaml
      rules:
        - allow: [Group]
    - type: file
      target: ../backstage/catalog/user.yaml
      rules:
        - allow: [User]
    - type: file
      target: ../backstage/catalog/api.yaml
      rules:
        - allow: [API]
    - type: file
      target: ../backstage/catalog/template.yaml
      rules:
        - allow: [Template]
```

## Key Concepts by Exam Domain

### 1. Backstage Development Workflow (24%)

- **Local dev**: `yarn start` runs both frontend (port 3000) and backend (port 7007)
- **TypeScript compilation**: Backstage uses TypeScript; compile with `yarn tsc`
- **Dependencies**: Managed with Yarn workspaces (`packages/app` and `packages/backend`)
- **Docker build**: `yarn build:backend && docker image build . -t backstage`

### 2. Backstage Infrastructure (22%)

- **Framework**: Backstage is built on a plugin architecture with a React frontend and Node.js backend
- **Configuration**: `app-config.yaml` is the central config file (database, auth, integrations)
- **Client-server**: Frontend makes API calls to backend plugins (e.g., `/api/catalog/entities`)
- **Production deploy**: Typically containerized and deployed to Kubernetes

### 3. Backstage Catalog (22%)

Covered by the example entities in `catalog/`:

- **Entity kinds**: System, Component, API, Group, User, Resource, Template
- **Descriptor format**: YAML files with `apiVersion: backstage.io/v1alpha1`
- **Annotations**: Metadata key-value pairs (e.g., `backstage.io/techdocs-ref`, `github.com/project-slug`)
- **Ownership**: Components reference Groups/Users via `spec.owner`
- **Manual registration**: Upload entity YAML via the UI or API
- **Automated ingestion**: Configure `catalog.locations` in `app-config.yaml`
- **Entity relationships**: `spec.system`, `spec.owner`, `spec.memberOf`, `spec.dependsOn`

### 4. Customizing Backstage (32%)

- **Frontend plugins**: React components that extend the UI (e.g., catalog pages, dashboards)
- **Backend plugins**: Node.js modules that provide APIs (e.g., scaffolder, techdocs)
- **Software Templates**: `catalog/template.yaml` shows how to define scaffolder templates
- **Material UI**: Backstage uses MUI for its component library
- **Plugin customization**: Override or wrap existing plugin components in `packages/app/src`

## Exercises

1. Register the entities from `catalog/` in your Backstage instance and explore the catalog.
2. Add a new Component entity for a fictional microservice and link it to the `expert-potato` system.
3. Create a new Group entity and make `exam-student` a member of it.
4. Modify `app-config.yaml` to automatically ingest all entities from `catalog/`.
5. Explore the Software Template in the "Create" section of Backstage and understand each step.
6. Find the React component that renders the Catalog entity page and add a custom card.
7. Build a Docker image of your Backstage app: `yarn build:backend && docker image build . -t backstage`.
