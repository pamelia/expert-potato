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

## Study Guides by Exam Domain

Detailed, hands-on study guides for each CBA exam domain. Each guide walks through the concepts using this repo's actual code and configurations.

| Domain | Weight | Guide |
|---|---|---|
| 1. Backstage Development Workflow | 24% | [domain-1-development-workflow.md](domain-1-development-workflow.md) |
| 2. Backstage Infrastructure | 22% | [domain-2-infrastructure.md](domain-2-infrastructure.md) |
| 3. Backstage Catalog | 22% | [domain-3-catalog.md](domain-3-catalog.md) |
| 4. Customizing Backstage | 32% | [domain-4-customizing.md](domain-4-customizing.md) |

## Exercises

1. Register the entities from `catalog/` in your Backstage instance and explore the catalog.
2. Add a new Component entity for a fictional microservice and link it to the `expert-potato` system.
3. Create a new Group entity and make `exam-student` a member of it.
4. Modify `app-config.yaml` to automatically ingest all entities from `catalog/`.
5. Explore the Software Template in the "Create" section of Backstage and understand each step.
6. Find the React component that renders the Catalog entity page and add a custom card.
7. Build a Docker image of your Backstage app: `yarn build:backend && docker image build . -t backstage`.
