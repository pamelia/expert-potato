# Domain 3: Backstage Catalog (22%)

This domain covers the Software Catalog -- the central feature of Backstage that tracks all software components, APIs, teams, and infrastructure in your organization.

## Exam Objectives

- Understand how/why to use Backstage Catalog
- Populate Backstage Catalog
- Using annotations
- Working with manually registered entity locations
- Troubleshooting entity ingestion
- Working with automated ingestion

---

## 1. Understand How/Why to Use Backstage Catalog

### What You Need to Know

The **Software Catalog** is the core of Backstage. It answers the question: "What software do we have, who owns it, and how does it all fit together?"

### Why Use the Catalog

| Problem | How the Catalog Solves It |
|---|---|
| "Who owns this service?" | Every Component has an `owner` field |
| "What APIs exist?" | API entities with OpenAPI/AsyncAPI/gRPC definitions |
| "What depends on what?" | Entity relationships (`dependsOn`, `consumesApi`, `providesApi`) |
| "Where are the docs?" | TechDocs integration via annotations |
| "How is our software organized?" | Systems group related Components |

### Entity Kinds

The catalog uses a fixed set of **entity kinds** to model your software ecosystem:

| Kind | Purpose | Example in This Repo |
|---|---|---|
| **Component** | A piece of software (service, website, library) | `backstage-app`, `kyverno-policies` |
| **API** | An interface exposed or consumed by components | `kyverno-policy-api` |
| **System** | A collection of related components and APIs | `expert-potato` |
| **Group** | A team or organizational unit | `platform-team` |
| **User** | An individual person | `pamelia` |
| **Resource** | Infrastructure (database, S3 bucket, cluster) | *(none in this repo)* |
| **Template** | A Software Template for the scaffolder | `kyverno-policy-template` |
| **Location** | A pointer to other entity definition files | *(configured in app-config.yaml)* |
| **Domain** | A high-level grouping of systems | *(none in this repo)* |

### The Entity Data Model

Entities form a graph of relationships:

```
Domain
  └── System
        ├── Component  ──owns──>  Group/User
        │     ├── providesApi ──> API
        │     ├── consumesApi ──> API
        │     └── dependsOn ───> Component/Resource
        └── Resource
```

---

## 2. Populate Backstage Catalog

### What You Need to Know

Catalog entities are defined in **YAML files** following the Backstage descriptor format. Every entity YAML has the same top-level structure:

```yaml
apiVersion: backstage.io/v1alpha1
kind: <EntityKind>
metadata:
  name: <unique-name>
  description: <human-readable description>
  annotations:
    <key>: <value>
  tags:
    - <tag>
  links:
    - url: <url>
      title: <title>
spec:
  <kind-specific fields>
```

### Required Fields

| Field | Required | Description |
|---|---|---|
| `apiVersion` | Yes | Always `backstage.io/v1alpha1` (or `scaffolder.backstage.io/v1beta3` for Templates) |
| `kind` | Yes | One of: Component, API, System, Group, User, Resource, Template, Location, Domain |
| `metadata.name` | Yes | Unique identifier (lowercase, alphanumeric, hyphens) |
| `metadata.namespace` | No | Defaults to `default`; used for multi-tenant setups |
| `spec` | Yes | Kind-specific configuration |

### Hands-On: Examine the Catalog Entities

This repo has five entity files in `backstage/catalog/`. Let's walk through each.

#### System + Components (`backstage/catalog/catalog-info.yaml`)

```yaml
apiVersion: backstage.io/v1alpha1
kind: System
metadata:
  name: expert-potato
  description: KCA and CBA exam prep lab environment
  tags:
    - kyverno
    - backstage
    - exam-prep
spec:
  owner: group:platform-team
---
apiVersion: backstage.io/v1alpha1
kind: Component
metadata:
  name: kyverno-policies
  description: Kyverno policy examples for KCA exam prep
  tags:
    - kyverno
    - kubernetes
    - policy
  links:
    - url: https://kyverno.io/docs/
      title: Kyverno Docs
      icon: docs
spec:
  type: library                        # Component type (service, website, library)
  lifecycle: experimental              # Lifecycle stage (experimental, production, deprecated)
  owner: group:platform-team           # Who owns this component
  system: expert-potato                # Which system this belongs to
---
apiVersion: backstage.io/v1alpha1
kind: Component
metadata:
  name: backstage-app
  description: Backstage instance for CBA exam prep
spec:
  type: website
  lifecycle: experimental
  owner: group:platform-team
  system: expert-potato
```

Key observations:
- A single YAML file can contain **multiple entities** separated by `---`
- Components reference their owner via `spec.owner: group:platform-team`
- Components reference their system via `spec.system: expert-potato`
- `spec.type` categorizes the component (common values: `service`, `website`, `library`)
- `spec.lifecycle` indicates maturity (`experimental`, `production`, `deprecated`)

#### Group (`backstage/catalog/group.yaml`)

```yaml
apiVersion: backstage.io/v1alpha1
kind: Group
metadata:
  name: platform-team
  description: Platform engineering team
spec:
  type: team
  profile:
    displayName: Platform Team
    email: platform@example.com
  children: []
```

Groups model teams. The `children` field can reference sub-teams for hierarchical org structures.

#### User (`backstage/catalog/user.yaml`)

```yaml
apiVersion: backstage.io/v1alpha1
kind: User
metadata:
  name: pamelia
  description: Marcus Pamelia - GitHub user
spec:
  profile:
    displayName: Marcus Pamelia
  memberOf:
    - platform-team
```

Users reference their groups via `spec.memberOf`. The `metadata.name` must match the GitHub username for the `usernameMatchingUserEntityName` sign-in resolver.

#### API (`backstage/catalog/api.yaml`)

```yaml
apiVersion: backstage.io/v1alpha1
kind: API
metadata:
  name: kyverno-policy-api
  description: Example API representing the Kyverno policy management interface
spec:
  type: openapi                        # API type: openapi, asyncapi, graphql, grpc
  lifecycle: experimental
  owner: group:platform-team
  system: expert-potato
  definition: |
    openapi: 3.0.0
    info:
      title: Kyverno Policy API (Example)
      version: 1.0.0
    paths:
      /policies:
        get:
          summary: List all policies
          responses:
            '200':
              description: A list of policies
```

The `spec.definition` field contains the actual API specification inline. It can also reference an external URL using `$text`.

#### Template (`backstage/catalog/template.yaml`)

```yaml
apiVersion: scaffolder.backstage.io/v1beta3
kind: Template
metadata:
  name: kyverno-policy-template
  title: Kyverno Policy Starter
  description: Scaffold a new Kyverno ClusterPolicy with best-practice defaults
spec:
  owner: group:platform-team
  type: policy
  parameters:
    - title: Policy Details
      required: [policyName, category]
      properties:
        policyName:
          title: Policy Name
          type: string
        category:
          title: Category
          type: string
          enum: [Best Practices, Security, Compliance, Multi-Tenancy]
  steps:
    - id: fetch
      name: Fetch Policy Template
      action: fetch:template
      input:
        url: ./skeleton
        values:
          policyName: ${{ parameters.policyName }}
  output:
    links:
      - title: Repository
        url: ${{ steps['publish'].output.remoteUrl }}
```

Note that Templates use `apiVersion: scaffolder.backstage.io/v1beta3` (not `backstage.io/v1alpha1`).

---

## 3. Using Annotations

### What You Need to Know

**Annotations** are key-value pairs in `metadata.annotations` that configure how Backstage plugins interact with an entity. They are the primary mechanism for connecting catalog entities to external tools and systems.

### Common Annotations

| Annotation | Purpose | Example |
|---|---|---|
| `backstage.io/techdocs-ref` | Points to TechDocs source | `dir:.` or `url:https://...` |
| `github.com/project-slug` | Links to a GitHub repo | `your-org/expert-potato` |
| `backstage.io/edit-url` | URL to edit this entity's YAML | `https://github.com/.../edit/main/...` |
| `backstage.io/managed-by-location` | Auto-set: where this entity was ingested from | `file:...` or `url:...` |
| `backstage.io/managed-by-origin-location` | Auto-set: original discovery location | `file:...` |
| `backstage.io/source-location` | Source code location for the component | `url:https://github.com/...` |
| `backstage.io/kubernetes-id` | Kubernetes label selector for the K8s plugin | `my-service` |

### Annotations in This Repo

From `backstage/catalog/catalog-info.yaml`:

```yaml
metadata:
  annotations:
    backstage.io/techdocs-ref: dir:.
    github.com/project-slug: your-org/expert-potato
```

- `backstage.io/techdocs-ref: dir:.` -- tells TechDocs to look for an `mkdocs.yml` in the same directory as this YAML file
- `github.com/project-slug: your-org/expert-potato` -- connects this entity to a GitHub repository, enabling features like README display and pull request visibility

From `backstage/catalog/group.yaml`:

```yaml
metadata:
  annotations:
    backstage.io/edit-url: https://github.com/your-org/expert-potato/edit/main/backstage/catalog/group.yaml
```

- `backstage.io/edit-url` -- provides a direct link to edit the entity definition in GitHub

### How Plugins Use Annotations

Annotations are the bridge between catalog entities and plugin behavior:

1. The **TechDocs plugin** looks for `backstage.io/techdocs-ref` to find documentation sources
2. The **Kubernetes plugin** looks for `backstage.io/kubernetes-id` to find related workloads
3. The **GitHub plugin** looks for `github.com/project-slug` to show repository information
4. Any custom plugin can define its own annotation conventions

---

## 4. Working with Manually Registered Entity Locations

### What You Need to Know

There are two ways to get entities into the catalog: **manual registration** (through the UI or API) and **automated ingestion** (through configuration).

### Manual Registration via the UI

1. Open Backstage at http://localhost:3000
2. Navigate to **Create** (plus icon in sidebar) or click **Register Existing Component**
3. Enter the URL to a `catalog-info.yaml` file (can be a GitHub URL or local file path)
4. Backstage will:
   - Fetch the YAML file
   - Parse the entity definitions
   - Validate them against the catalog rules
   - Add them to the catalog

### Manual Registration via the API

```bash
# Register a new location
curl -X POST http://localhost:7007/api/catalog/locations \
  -H 'Content-Type: application/json' \
  -d '{
    "type": "url",
    "target": "https://github.com/your-org/your-repo/blob/main/catalog-info.yaml"
  }'
```

### Location Types

| Type | Example Target | Use Case |
|---|---|---|
| `file` | `../../examples/entities.yaml` | Local filesystem paths (relative to backend) |
| `url` | `https://github.com/.../catalog-info.yaml` | Remote URLs (GitHub, GitLab, etc.) |

### Manual vs Automated

| Aspect | Manual Registration | Automated Ingestion |
|---|---|---|
| How | UI or API | `app-config.yaml` |
| Persistence | Stored in database; survives restarts | Re-read from config on every restart |
| Removal | Can be unregistered from UI | Remove from config and restart |
| Use case | Ad-hoc, user-driven | Organizational defaults, known repos |

---

## 5. Working with Automated Ingestion

### What You Need to Know

Automated ingestion is configured in the `catalog.locations` section of `app-config.yaml`. Backstage reads these locations on startup and periodically refreshes them.

### Configuration in This Repo

From `foo/app-config.yaml`:

```yaml
catalog:
  import:
    entityFilename: catalog-info.yaml       # Default filename to look for
    pullRequestBranchName: backstage-integration
  rules:
    - allow: [Component, System, API, Resource, Location]   # Global allowed kinds
  locations:
    # Default example data (shipped with scaffolded app)
    - type: file
      target: ../../examples/entities.yaml

    # Default example template
    - type: file
      target: ../../examples/template/template.yaml
      rules:
        - allow: [Template]

    # Default example org data
    - type: file
      target: ../../examples/org.yaml
      rules:
        - allow: [User, Group]

    # Exam prep entities from backstage/catalog/
    - type: file
      target: ../../../backstage/catalog/user.yaml
      rules:
        - allow: [User]
    - type: file
      target: ../../../backstage/catalog/group.yaml
      rules:
        - allow: [Group]
    - type: file
      target: ../../../backstage/catalog/catalog-info.yaml
      rules:
        - allow: [System, Component]
    - type: file
      target: ../../../backstage/catalog/api.yaml
      rules:
        - allow: [API]
    - type: file
      target: ../../../backstage/catalog/template.yaml
      rules:
        - allow: [Template]
```

Key details:
- **Paths are relative to `packages/backend/`** -- this is where the backend process runs
- **Per-location `rules`** restrict which entity kinds are accepted from each source
- **Global `rules`** apply when a location doesn't specify its own
- The `import` section configures defaults for the catalog-import plugin

### Discovery Providers

Beyond static `file` and `url` locations, Backstage supports **discovery providers** that automatically find entities:

- **GitHub Discovery** -- scans GitHub orgs/repos for `catalog-info.yaml` files
- **GitLab Discovery** -- same for GitLab
- **AWS Discovery** -- discovers resources from AWS accounts
- **Kubernetes Cluster Discovery** -- imports workloads as entities

These are configured via backend plugins and `app-config.yaml`.

### Refresh Cycle

- Backstage periodically re-reads all configured locations (default: every few minutes)
- Changes to entity YAML files are picked up automatically
- Deleted entities from a location are also removed from the catalog

---

## 6. Troubleshooting Entity Ingestion

### What You Need to Know

When entities fail to appear in the catalog, there are several common causes and tools for debugging.

### Common Ingestion Issues

| Problem | Likely Cause | Fix |
|---|---|---|
| Entity doesn't appear | Path is wrong (relative to `packages/backend/`) | Check path from backend's working directory |
| Entity appears but with errors | YAML syntax error or missing required fields | Check the entity page for processing errors |
| "Not allowed" error | Entity kind not in `rules` for that location | Add the kind to the location's `rules` array |
| Entity disappears on restart | Was manually registered with in-memory DB | Add to `app-config.yaml` locations instead |
| Stale data | Refresh hasn't run yet | Click "Refresh" on the entity page or wait |

### Debugging Steps

1. **Check the entity page**: Navigate to the entity in the catalog UI. The "About" card shows processing errors.

2. **Check the backend logs**: The backend logs ingestion errors. Look for messages from the catalog plugin:
   ```bash
   # If running locally, watch the terminal where `yarn start` is running
   # Look for lines containing "catalog" or "processing"
   ```

3. **Use the catalog API**:
   ```bash
   # List all entities
   curl http://localhost:7007/api/catalog/entities | jq '.[].metadata.name'

   # Get a specific entity
   curl http://localhost:7007/api/catalog/entities/by-name/component/default/backstage-app | jq .

   # List registered locations
   curl http://localhost:7007/api/catalog/locations | jq .
   ```

4. **Validate YAML locally**: Ensure your entity YAML is valid:
   - `apiVersion` is `backstage.io/v1alpha1`
   - `kind` is capitalized correctly (`Component`, not `component`)
   - `metadata.name` uses only lowercase, numbers, and hyphens
   - `spec.owner` references an existing Group or User with the correct prefix (`group:` or `user:`)

5. **Check the catalog-backend-module-logs plugin**: This project includes `plugin-catalog-backend-module-logs` which logs catalog processing events to the backend console.

---

## Exercises

1. **Explore existing entities**: With Backstage running, navigate to the Catalog page and examine each entity. Click on the `expert-potato` System and see which Components belong to it.

2. **Manual registration**: Start Backstage, go to "Create" > "Register Existing Component", and register `backstage/catalog/api.yaml` using its file path. Verify it appears in the catalog.

3. **Add a new Component**: Create a new file `backstage/catalog/my-service.yaml`:
   ```yaml
   apiVersion: backstage.io/v1alpha1
   kind: Component
   metadata:
     name: my-microservice
     description: A fictional microservice for exam practice
     annotations:
       github.com/project-slug: your-org/my-microservice
     tags:
       - go
       - grpc
   spec:
     type: service
     lifecycle: production
     owner: group:platform-team
     system: expert-potato
   ```
   Add it to `foo/app-config.yaml` under `catalog.locations` and restart Backstage.

4. **Break and fix ingestion**: Deliberately introduce an error in one of the catalog YAML files (e.g., change `kind: Component` to `kind: component` with lowercase 'c'). Restart Backstage and observe the error. Fix it and verify the entity reappears.

5. **Annotations in action**: Add `backstage.io/techdocs-ref: dir:.` annotation to the `kyverno-policies` component. Explore what changes in the entity page (a TechDocs tab should appear, though it will show an error without an `mkdocs.yml`).

6. **Query the API**: Use `curl` to list all entities, then filter by kind:
   ```bash
   # All entities
   curl -s http://localhost:7007/api/catalog/entities | jq '.[].metadata.name'

   # Only Components
   curl -s 'http://localhost:7007/api/catalog/entities?filter=kind=component' | jq '.[].metadata.name'

   # Only entities owned by platform-team
   curl -s 'http://localhost:7007/api/catalog/entities?filter=spec.owner=group:platform-team' | jq '.[].metadata.name'
   ```
