# Domain 4: Customizing Backstage (32%)

This is the largest exam domain. It covers how to extend and modify Backstage through plugins, React components, Material UI, and Software Templates.

## Exam Objectives

- Understand frontend versus backend plugins
- Customizing Backstage plugins
- Make changes to React code in Backstage App
- Using Material UI components

---

## 1. Understand Frontend Versus Backend Plugins

### What You Need to Know

Backstage plugins come in two flavors: **frontend plugins** (React components that render UI) and **backend plugins** (Node.js modules that provide APIs and services).

### Frontend Plugins

Frontend plugins are React packages that add pages, cards, or other UI elements to the Backstage app. They live in `packages/app/` dependencies and are wired into the app through `App.tsx`.

From `foo/packages/app/package.json`, some frontend plugins:

```json
"@backstage/plugin-catalog": "^1.32.2",
"@backstage/plugin-scaffolder": "^1.35.1",
"@backstage/plugin-techdocs": "^1.16.2",
"@backstage/plugin-search": "^1.5.3",
"@backstage/plugin-api-docs": "^0.13.3",
"@backstage/plugin-kubernetes": "^0.12.15",
"@backstage/plugin-notifications": "^0.5.13"
```

These are used in `foo/packages/app/src/App.tsx` to define routes:

```tsx
import { CatalogIndexPage, CatalogEntityPage, catalogPlugin } from '@backstage/plugin-catalog';
import { ScaffolderPage, scaffolderPlugin } from '@backstage/plugin-scaffolder';
import { SearchPage } from '@backstage/plugin-search';

// In the FlatRoutes:
<Route path="/catalog" element={<CatalogIndexPage />} />
<Route path="/create" element={<ScaffolderPage />} />
<Route path="/search" element={<SearchPage />} />
```

### Backend Plugins

Backend plugins are Node.js packages that provide API endpoints and background processing. They live in `packages/backend/` dependencies and are registered in `index.ts`.

From `foo/packages/backend/package.json`, some backend plugins:

```json
"@backstage/plugin-catalog-backend": "^3.3.1",
"@backstage/plugin-scaffolder-backend": "^3.1.1",
"@backstage/plugin-techdocs-backend": "^2.1.4",
"@backstage/plugin-auth-backend": "^0.26.0",
"@backstage/plugin-search-backend": "^2.0.10",
"@backstage/plugin-kubernetes-backend": "^0.21.0"
```

These are registered in `foo/packages/backend/src/index.ts`:

```typescript
import { createBackend } from '@backstage/backend-defaults';

const backend = createBackend();

backend.add(import('@backstage/plugin-catalog-backend'));
backend.add(import('@backstage/plugin-scaffolder-backend'));
backend.add(import('@backstage/plugin-techdocs-backend'));
backend.add(import('@backstage/plugin-auth-backend'));
backend.add(import('@backstage/plugin-search-backend'));
backend.add(import('@backstage/plugin-kubernetes-backend'));

backend.start();
```

### Plugin Modules

**Modules** extend existing plugins with additional functionality. They follow the naming convention `plugin-<name>-module-<feature>`:

| Module | Extends | Purpose |
|---|---|---|
| `plugin-auth-backend-module-github-provider` | `plugin-auth-backend` | Adds GitHub OAuth support |
| `plugin-auth-backend-module-guest-provider` | `plugin-auth-backend` | Adds simple guest authentication |
| `plugin-scaffolder-backend-module-github` | `plugin-scaffolder-backend` | Adds GitHub actions to the scaffolder |
| `plugin-catalog-backend-module-scaffolder-entity-model` | `plugin-catalog-backend` | Adds Template kind support to catalog |
| `plugin-search-backend-module-catalog` | `plugin-search-backend` | Indexes catalog entities for search |
| `plugin-search-backend-module-techdocs` | `plugin-search-backend` | Indexes TechDocs for search |

### Frontend vs Backend Comparison

| Aspect | Frontend Plugin | Backend Plugin |
|---|---|---|
| **Language** | TypeScript + React | TypeScript + Node.js |
| **Package role** | `"role": "frontend"` | `"role": "backend"` |
| **Registered in** | `packages/app/src/App.tsx` | `packages/backend/src/index.ts` |
| **Provides** | UI pages, cards, tabs | API routes, services |
| **Depends on** | `@backstage/core-plugin-api` | `@backstage/backend-defaults` |
| **Package location** | `packages/app/package.json` deps | `packages/backend/package.json` deps |

### Creating New Plugins

Backstage provides a scaffolding command to create new plugins:

```bash
cd foo

# Interactive plugin scaffolder
yarn new

# This will prompt you to choose:
# - Plugin type: frontend-plugin, backend-plugin, backend-module, etc.
# - Plugin name
# - Output location (plugins/ directory)
```

New plugins are created in the `foo/plugins/` directory and automatically added to the Yarn workspace.

---

## 2. Customizing Backstage Plugins

### What You Need to Know

There are several ways to customize the behavior and appearance of existing plugins.

### Route Binding

Plugins define **external routes** that can be bound to routes from other plugins. This is configured in `App.tsx`:

```tsx
const app = createApp({
  bindRoutes({ bind }) {
    // When the catalog wants to "create a component", go to the scaffolder
    bind(catalogPlugin.externalRoutes, {
      createComponent: scaffolderPlugin.routes.root,
      viewTechDoc: techdocsPlugin.routes.docRoot,
      createFromTemplate: scaffolderPlugin.routes.selectedTemplate,
    });

    // When api-docs wants to "register an API", go to catalog import
    bind(apiDocsPlugin.externalRoutes, {
      registerApi: catalogImportPlugin.routes.importPage,
    });

    // When scaffolder wants to "register a component", go to catalog import
    bind(scaffolderPlugin.externalRoutes, {
      registerComponent: catalogImportPlugin.routes.importPage,
      viewTechDoc: techdocsPlugin.routes.docRoot,
    });

    // When org plugin wants to show the catalog, go to catalog index
    bind(orgPlugin.externalRoutes, {
      catalogIndex: catalogPlugin.routes.catalogIndex,
    });
  },
});
```

Route binding is how plugins communicate navigation intent without hard-coding routes to each other.

### Sign-In Page Customization

The default sign-in page can be replaced. This project uses GitHub OAuth:

```tsx
const app = createApp({
  components: {
    SignInPage: props => (
      <SignInPage
        {...props}
        auto
        provider={{
          id: 'github-auth-provider',
          title: 'GitHub',
          message: 'Sign in using GitHub',
          apiRef: githubAuthApiRef,
        }}
      />
    ),
  },
});
```

Key props:
- **`auto`** -- automatically starts the sign-in flow without user interaction
- **`provider`** -- configures which auth provider to use
- **`apiRef: githubAuthApiRef`** -- references the GitHub authentication API

### Entity Page Customization

The entity page (what you see when you click on a catalog entity) is defined in `foo/packages/app/src/components/catalog/EntityPage.tsx`. This is where you add, remove, or rearrange tabs and cards for different entity types.

The entity page uses a **switch pattern** to render different layouts based on entity kind and type:

```tsx
// Simplified structure from EntityPage.tsx
export const entityPage = (
  <EntitySwitch>
    <EntitySwitch.Case if={isKind('component')} children={componentPage} />
    <EntitySwitch.Case if={isKind('api')} children={apiPage} />
    <EntitySwitch.Case if={isKind('group')} children={groupPage} />
    <EntitySwitch.Case if={isKind('user')} children={userPage} />
    <EntitySwitch.Case if={isKind('system')} children={systemPage} />
    <EntitySwitch.Case if={isKind('domain')} children={domainPage} />
  </EntitySwitch>
);
```

Each page (e.g., `componentPage`) is built from **layout components**:

```tsx
const componentPage = (
  <EntityLayout>
    <EntityLayout.Route path="/" title="Overview">
      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <EntityAboutCard variant="gridItem" />
        </Grid>
        <Grid item xs={12} md={6}>
          <EntityLinksCard />
        </Grid>
      </Grid>
    </EntityLayout.Route>
    <EntityLayout.Route path="/docs" title="Docs">
      <EntityTechdocsContent />
    </EntityLayout.Route>
    <EntityLayout.Route path="/api" title="API">
      <EntityProvidedApisCard />
    </EntityLayout.Route>
  </EntityLayout>
);
```

### Permission-Based UI

This project uses the permission framework to protect the catalog import page:

```tsx
import { RequirePermission } from '@backstage/plugin-permission-react';
import { catalogEntityCreatePermission } from '@backstage/plugin-catalog-common/alpha';

<Route
  path="/catalog-import"
  element={
    <RequirePermission permission={catalogEntityCreatePermission}>
      <CatalogImportPage />
    </RequirePermission>
  }
/>
```

`RequirePermission` wraps a component and only renders it if the current user has the specified permission.

---

## 3. Make Changes to React Code in Backstage App

### What You Need to Know

The frontend app in `packages/app/` is a standard React application. You modify it by editing files in `packages/app/src/`.

### Key Files to Modify

| File | What It Controls |
|---|---|
| `App.tsx` | Routes, plugin binding, sign-in page, global app structure |
| `components/catalog/EntityPage.tsx` | Layout and content of entity detail pages |
| `components/search/SearchPage.tsx` | Search page layout and filters |
| `components/Root/Root.tsx` | Sidebar navigation (logo, menu items) |
| `components/Root/LogoFull.tsx` | Full logo displayed in expanded sidebar |
| `components/Root/LogoIcon.tsx` | Icon logo displayed in collapsed sidebar |
| `apis.ts` | API factory registrations |

### Adding a New Route

To add a new page to Backstage, add a `<Route>` inside `<FlatRoutes>` in `App.tsx`:

```tsx
import { MyCustomPage } from './components/MyCustomPage';

// Inside <FlatRoutes>:
<Route path="/my-page" element={<MyCustomPage />} />
```

Then add a sidebar item in `components/Root/Root.tsx`:

```tsx
import MyIcon from '@material-ui/icons/Extension';

// Inside the sidebar:
<SidebarItem icon={MyIcon} to="my-page" text="My Page" />
```

### Adding Content to the Entity Page

To add a new card to the component overview page in `EntityPage.tsx`:

```tsx
import { Grid } from '@material-ui/core';

// Inside the Grid container of the component overview:
<Grid item xs={12} md={6}>
  <MyCustomCard />
</Grid>
```

### Adding a New Tab to an Entity

```tsx
// Inside EntityLayout for the component page:
<EntityLayout.Route path="/my-tab" title="My Tab">
  <MyTabContent />
</EntityLayout.Route>
```

### Hot Reloading

When you edit files in `packages/app/src/`, the development server automatically recompiles and refreshes the browser. There is no need to restart the server for frontend changes.

---

## 4. Using Material UI Components

### What You Need to Know

Backstage uses **Material UI v4** (MUI) as its component library. This provides a consistent set of React components for building UIs.

### Material UI in This Project

From `foo/packages/app/package.json`:

```json
"@material-ui/core": "^4.12.2",
"@material-ui/icons": "^4.9.1"
```

### Commonly Used MUI Components in Backstage

```tsx
import { Grid, Typography, Card, CardContent, Button } from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import SettingsIcon from '@material-ui/icons/Settings';
```

| Component | Purpose | Backstage Usage |
|---|---|---|
| `Grid` | Layout grid system | Entity page layout (12-column grid) |
| `Typography` | Text styling | Headings, descriptions |
| `Card` / `CardContent` | Content containers | Entity cards (About, Links, etc.) |
| `Button` | Clickable actions | Form submissions, navigation |
| `Table` | Data tables | Entity lists, search results |
| `Tabs` / `Tab` | Tabbed navigation | Entity page tabs |
| `Chip` | Tags and labels | Entity tags |
| `TextField` | Form inputs | Search bar, scaffolder forms |

### Backstage Theme

Backstage extends MUI with its own theme. The theme provides consistent colors, spacing, and component styles. You can access theme values with `makeStyles`:

```tsx
import { makeStyles } from '@material-ui/core/styles';

const useStyles = makeStyles(theme => ({
  root: {
    padding: theme.spacing(2),
    backgroundColor: theme.palette.background.paper,
  },
  title: {
    color: theme.palette.text.primary,
    fontSize: theme.typography.h6.fontSize,
  },
}));

function MyComponent() {
  const classes = useStyles();
  return (
    <div className={classes.root}>
      <Typography className={classes.title}>Hello Backstage</Typography>
    </div>
  );
}
```

### Backstage-Specific Components

In addition to raw MUI components, Backstage provides higher-level components in `@backstage/core-components`:

| Component | Package | Purpose |
|---|---|---|
| `InfoCard` | `@backstage/core-components` | Card with title, subtitle, and action buttons |
| `Table` | `@backstage/core-components` | Enhanced table with sorting, filtering, pagination |
| `StatusOK` / `StatusError` | `@backstage/core-components` | Status indicators |
| `Progress` | `@backstage/core-components` | Loading spinner |
| `Header` | `@backstage/core-components` | Page header with breadcrumbs |
| `Content` | `@backstage/core-components` | Page content wrapper |
| `Page` | `@backstage/core-components` | Full page layout |
| `SidebarItem` | `@backstage/core-components` | Sidebar navigation item |

### Example: Building a Custom Card

```tsx
import { InfoCard } from '@backstage/core-components';
import { Grid, Typography, Chip } from '@material-ui/core';
import { useEntity } from '@backstage/plugin-catalog-react';

function EntityTagsCard() {
  const { entity } = useEntity();
  const tags = entity.metadata.tags || [];

  return (
    <InfoCard title="Tags">
      <Grid container spacing={1}>
        {tags.map(tag => (
          <Grid item key={tag}>
            <Chip label={tag} size="small" />
          </Grid>
        ))}
        {tags.length === 0 && (
          <Typography variant="body2" color="textSecondary">
            No tags defined
          </Typography>
        )}
      </Grid>
    </InfoCard>
  );
}
```

This card:
1. Uses `useEntity()` from `@backstage/plugin-catalog-react` to access the current entity
2. Renders an `InfoCard` (Backstage component) with a title
3. Uses MUI `Grid` for layout and `Chip` for tags
4. Handles the empty state with `Typography`

---

## 5. Software Templates

### What You Need to Know

**Software Templates** (the Scaffolder) let teams create new projects, components, or files from blueprints. Templates are defined as catalog entities with `kind: Template`.

### Template Structure

From `backstage/catalog/template.yaml`:

```yaml
apiVersion: scaffolder.backstage.io/v1beta3
kind: Template
metadata:
  name: kyverno-policy-template
  title: Kyverno Policy Starter
spec:
  owner: group:platform-team
  type: policy

  # 1. Parameters: Define the form UI
  parameters:
    - title: Policy Details
      required: [policyName, category]
      properties:
        policyName:
          title: Policy Name
          type: string
          pattern: "^[a-z0-9-]+$"        # Input validation regex
        category:
          title: Category
          type: string
          enum: [Best Practices, Security, Compliance, Multi-Tenancy]
        severity:
          title: Severity
          type: string
          default: medium
          enum: [low, medium, high, critical]
    - title: Repository                   # Second form step
      required: [repoUrl]
      properties:
        repoUrl:
          title: Repository Location
          type: string
          ui:field: RepoUrlPicker         # Custom UI widget
          ui:options:
            allowedHosts: [github.com]

  # 2. Steps: Actions to execute
  steps:
    - id: fetch
      name: Fetch Policy Template
      action: fetch:template               # Built-in action
      input:
        url: ./skeleton
        values:
          policyName: ${{ parameters.policyName }}
    - id: publish
      name: Publish to GitHub
      action: publish:github               # GitHub-specific action
      input:
        repoUrl: ${{ parameters.repoUrl }}
        description: "Kyverno policy: ${{ parameters.policyName }}"

  # 3. Output: Links shown after completion
  output:
    links:
      - title: Repository
        url: ${{ steps['publish'].output.remoteUrl }}
```

### Template Components

| Section | Purpose |
|---|---|
| **`parameters`** | Defines the form steps and input fields (uses JSON Schema) |
| **`steps`** | Ordered list of actions to execute |
| **`output`** | Links and information shown after successful execution |

### Common Template Actions

| Action | Purpose |
|---|---|
| `fetch:template` | Fetch and render a template directory with Nunjucks |
| `fetch:plain` | Fetch files without template rendering |
| `publish:github` | Create a GitHub repository and push code |
| `publish:gitlab` | Create a GitLab repository and push code |
| `catalog:register` | Register the new component in the Backstage catalog |
| `debug:log` | Log values for debugging during development |

### Template Variables

Templates use `${{ }}` syntax for variable interpolation:
- `${{ parameters.policyName }}` -- reference a form input
- `${{ steps['fetch'].output.entityRef }}` -- reference output from a previous step

### Custom UI Fields

Templates can use custom form widgets:
- `ui:field: RepoUrlPicker` -- a repository URL picker with host validation
- `ui:field: OwnerPicker` -- picks from catalog Groups/Users
- `ui:field: EntityPicker` -- picks from catalog entities

---

## Exercises

1. **Identify all plugins**: Read `foo/packages/backend/src/index.ts` and `foo/packages/app/package.json`. Make a list of every plugin (frontend and backend) used in this project and categorize them.

2. **Add a sidebar item**: Edit `foo/packages/app/src/components/Root/Root.tsx` to add a new sidebar item. Use a Material UI icon and link it to an existing route.

3. **Customize the entity page**: Open `foo/packages/app/src/components/catalog/EntityPage.tsx` and add a new `Grid` item to the component overview page. Use `InfoCard` from `@backstage/core-components`.

4. **Explore route binding**: In `foo/packages/app/src/App.tsx`, examine the `bindRoutes` section. Try removing a binding (e.g., comment out the `catalogPlugin.externalRoutes` binding) and observe what changes in the UI.

5. **Use the scaffolder**: Open Backstage and navigate to the "Create" page. Find the "Kyverno Policy Starter" template and step through the form. Examine how the parameters in `backstage/catalog/template.yaml` map to the form fields.

6. **Create a new plugin**: Run `yarn new` from `foo/` and choose "Frontend Plugin". Give it a name and examine the scaffolded code in `foo/plugins/`. Register it in `App.tsx` and add a route.

7. **Material UI practice**: Create a simple React component that uses `Grid`, `Card`, `Typography`, and `Chip` from `@material-ui/core`. Render it in the entity page as a new tab.

8. **Permissions in the UI**: Find the `RequirePermission` wrapper in `App.tsx` around the catalog-import page. Create a new route that is also wrapped with a permission check.
