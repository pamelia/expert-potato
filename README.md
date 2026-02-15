# expert-potato

Lab environment and study materials for the **Kyverno Certified Associate (KCA)** and **Certified Backstage Associate (CBA)** exams.

## Quick Start

### Prerequisites

- [Docker](https://docs.docker.com/engine/install/)
- [kind](https://kind.sigs.k8s.io/docs/user/quick-start/#installation)
- [kubectl](https://kubernetes.io/docs/tasks/tools/)
- [Helm](https://helm.sh/docs/intro/install/)
- [Homebrew](https://brew.sh/) (for Kyverno CLI)
- [Node.js](https://nodejs.org/) (LTS, for Backstage)
- [Yarn](https://yarnpkg.com/getting-started/install) (for Backstage)

### Setup

```bash
chmod +x setup.sh
./setup.sh
```

The setup script will:

1. Check that required tools are installed
2. Create a kind cluster named `expert-potato` (skips if it already exists)
3. Install Kyverno v1.17.0 via Helm
4. Install the Kyverno CLI via Homebrew
5. Wait for Kyverno pods to become ready
6. Scaffold a Backstage app interactively via `npx @backstage/create-app@latest`

## Repo Structure

```
expert-potato/
├── README.md
├── setup.sh
├── kyverno/
│   ├── README.md              # Guide: policies mapped to KCA exam domains
│   ├── policies/
│   │   ├── require-labels.yaml
│   │   ├── add-default-labels.yaml
│   │   ├── generate-networkpolicy.yaml
│   │   ├── disallow-latest-tag.yaml
│   │   ├── require-requests-limits.yaml
│   │   └── cleanup-expired.yaml
│   └── tests/
│       ├── require-labels/
│       ├── add-default-labels/
│       ├── disallow-latest-tag/
│       └── require-requests-limits/
├── backstage/
│   ├── README.md              # Guide: entities mapped to CBA exam domains
│   └── catalog/
│       ├── catalog-info.yaml
│       ├── group.yaml
│       ├── user.yaml
│       ├── api.yaml
│       └── template.yaml
└── .gitignore
```

---

## Kyverno Certified Associate (KCA) Exam Spec

**Exam format:** Online, proctored, multiple-choice
**Duration:** 90 minutes
**Cost:** $250 (includes one free retake)
**Prerequisites:** None
**Curriculum:** [github.com/cncf/curriculum](https://github.com/cncf/curriculum)
**Registration:** [training.linuxfoundation.org/certification/kyverno-certified-associate-kca](https://training.linuxfoundation.org/certification/kyverno-certified-associate-kca/)

### 1. Fundamentals of Kyverno -- 18%
- Kyverno Policies & Rules
- YAML Manifests
- Admission Controllers
- OCI Images

### 2. Installation, Configuration, and Upgrades -- 18%
- Helm-based Installation and Configuration
- Kyverno Custom Resource Definitions (CRDs)
- Controller Configuration with Flags
- Configuring Kyverno RBAC, roles, and permissions
- High Availability Installations
- Upgrading Kyverno

### 3. Kyverno CLI -- 12%
- `apply`
- `test`
- `jp`
- Installing Kyverno CLI

### 4. Applying Policies -- 10%
- Applying Policy in Cluster
- Resource Selection
- Common Policy Settings for Kyverno Rules

### 5. Writing Policies -- 32%
- Validation Rules
- Preconditions
- Background Scans
- Mutation Rules
- Generation Rules
- VerifyImage Rules
- Variables & API Calls in Policies
- JSON Patches
- Autogen Rules
- Cleanup Policies

### 6. Policy Reporting and Auditing -- 10%
- PolicyReport and ClusterPolicyReport resources
- Audit vs Enforce modes
- Monitoring and observability of policy results

---

## Certified Backstage Associate (CBA) Exam Spec

**Exam format:** Online, proctored, multiple-choice
**Duration:** 90 minutes
**Questions:** 60
**Cost:** $250 (includes one free retake)
**Validity:** 12 months to schedule & take; certification valid for 2 years
**Prerequisites:** None (3-6 months Backstage experience recommended)
**Curriculum:** [github.com/cncf/curriculum](https://github.com/cncf/curriculum)
**Registration:** [training.linuxfoundation.org/certification/certified-backstage-associate-cba](https://training.linuxfoundation.org/certification/certified-backstage-associate-cba/)

### 1. Backstage Development Workflow -- 24%
- Build and run Backstage projects locally
- Understand local development workflows
- Compile a Backstage project with TypeScript
- Download and install dependencies for a Backstage project with NPM/Yarn
- Use Docker to build a container image of a Backstage project

### 2. Backstage Infrastructure -- 22%
- Understand the Backstage framework
- Configure Backstage
- Deploy Backstage to production
- Understand Backstage client-server architecture

### 3. Backstage Catalog -- 22%
- Understand how/why to use Backstage Catalog
- Populate Backstage Catalog
- Using annotations
- Working with manually registered entity locations
- Troubleshooting entity ingestion
- Working with automated ingestion

### 4. Customizing Backstage -- 32%
- Understand frontend versus backend plugins
- Customizing Backstage plugins
- Make changes to React code in Backstage App
- Using Material UI components

---

## Resources

### Kyverno
- [Kyverno Documentation](https://kyverno.io/docs/)
- [Kyverno GitHub](https://github.com/kyverno/kyverno)
- [Kyverno Playground](https://playground.kyverno.io/)
- [Kyverno Policy Library](https://kyverno.io/policies/)

### Backstage
- [Backstage Documentation](https://backstage.io/docs/)
- [Backstage GitHub](https://github.com/backstage/backstage)
- [Backstage Plugin Directory](https://backstage.io/plugins)
- [Backstage Starters](https://backstage.io/docs/getting-started/)

### CNCF Exam Resources
- [CNCF Curriculum Repo](https://github.com/cncf/curriculum)
- [Linux Foundation Training Portal](https://training.linuxfoundation.org/)
