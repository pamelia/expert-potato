# Domain 2: Installation, Configuration, and Upgrades (18%)

This domain covers installing Kyverno via Helm, understanding CRDs, configuring the controllers, RBAC, high availability, and upgrades.

## Exam Objectives

- Helm-based Installation and Configuration
- Kyverno Custom Resource Definitions (CRDs)
- Controller Configuration with Flags
- Configuring Kyverno RBAC, roles, and permissions
- High Availability Installations
- Upgrading Kyverno

---

## 1. Helm-based Installation and Configuration

### What You Need to Know

Kyverno is typically installed via **Helm**, the Kubernetes package manager. The official Helm chart handles deploying all Kyverno components, CRDs, webhooks, and RBAC.

### Installation in This Repo

The `setup.sh` script installs Kyverno automatically:

```bash
# Add the Kyverno Helm repo
helm repo add kyverno https://kyverno.github.io/kyverno/
helm repo update

# Install Kyverno v1.17.0 (chart version 3.7.0)
helm install kyverno kyverno/kyverno \
  -n kyverno \
  --create-namespace \
  --version 3.7.0
```

Breaking this down:

| Flag | Purpose |
|---|---|
| `kyverno` (first) | Helm release name |
| `kyverno/kyverno` | Chart reference (repo/chart) |
| `-n kyverno` | Install into the `kyverno` namespace |
| `--create-namespace` | Create the namespace if it doesn't exist |
| `--version 3.7.0` | Pin to a specific chart version |

### Chart Version vs App Version

| Concept | Value in This Repo | Description |
|---|---|---|
| **Chart version** | 3.7.0 | Version of the Helm chart (packaging) |
| **App version** | v1.17.0 | Version of the Kyverno application |

These are different! A chart version bump doesn't necessarily mean the app version changed (could be chart-only fixes).

### Hands-On: Verify Installation

```bash
# Check the Helm release
helm list -n kyverno

# Check Kyverno pods
kubectl get pods -n kyverno

# Check Kyverno version
kubectl get deploy -n kyverno -o jsonpath='{.items[*].spec.template.spec.containers[*].image}'
```

You should see several pods:
- `kyverno-admission-controller-*` -- handles webhook requests
- `kyverno-background-controller-*` -- processes background scans and generate rules
- `kyverno-cleanup-controller-*` -- handles cleanup policies
- `kyverno-reports-controller-*` -- generates policy reports

### Common Helm Values

You can customize the installation with `--set` flags or a values file:

```bash
# Custom installation with values
helm install kyverno kyverno/kyverno \
  -n kyverno \
  --create-namespace \
  --set admissionController.replicas=3 \
  --set backgroundController.replicas=2

# Or with a values file
helm install kyverno kyverno/kyverno \
  -n kyverno \
  --create-namespace \
  -f custom-values.yaml
```

### Viewing Current Values

```bash
# See all configurable values
helm show values kyverno/kyverno

# See values used in the current installation
helm get values kyverno -n kyverno
```

---

## 2. Kyverno Custom Resource Definitions (CRDs)

### What You Need to Know

Kyverno extends the Kubernetes API with **Custom Resource Definitions (CRDs)**. These define the new resource types that Kyverno introduces.

### Hands-On: List Kyverno CRDs

```bash
kubectl get crd | grep kyverno
```

### Key CRDs

| CRD | Kind | Purpose |
|---|---|---|
| `clusterpolicies.kyverno.io` | ClusterPolicy | Cluster-wide admission policies |
| `policies.kyverno.io` | Policy | Namespace-scoped admission policies |
| `cleanuppolicies.kyverno.io` | CleanupPolicy | Namespace-scoped cleanup policies |
| `clustercleanuppolicies.kyverno.io` | ClusterCleanupPolicy | Cluster-wide cleanup policies |
| `policyreports.wgpolicyk8s.io` | PolicyReport | Namespace-scoped audit results |
| `clusterpolicyreports.wgpolicyk8s.io` | ClusterPolicyReport | Cluster-wide audit results |
| `updaterequests.kyverno.io` | UpdateRequest | Internal: tracks generate/mutate updates |
| `globalcontextentries.kyverno.io` | GlobalContextEntry | Shared context data for policies |

### Examining a CRD

```bash
# View the ClusterPolicy CRD details
kubectl get crd clusterpolicies.kyverno.io -o yaml

# See the schema (what fields are available)
kubectl explain clusterpolicy.spec
kubectl explain clusterpolicy.spec.rules
kubectl explain clusterpolicy.spec.rules.validate
```

### CRD Lifecycle

- CRDs are installed by the Helm chart (or can be installed separately)
- They define the API schema that `kubectl` and the API server use to validate resources
- Deleting the CRD will **delete all resources of that type** (destructive!)
- CRDs must be updated when upgrading Kyverno (the Helm chart handles this)

---

## 3. Controller Configuration with Flags

### What You Need to Know

Kyverno runs as multiple controllers (deployments), each with configurable flags via command-line arguments and environment variables.

### Viewing Controller Configuration

```bash
# See the admission controller deployment
kubectl get deploy -n kyverno kyverno-admission-controller -o yaml

# Extract just the container args
kubectl get deploy -n kyverno kyverno-admission-controller \
  -o jsonpath='{.spec.template.spec.containers[0].args}' | jq .
```

### Key Controller Flags

| Flag | Default | Purpose |
|---|---|---|
| `--autogenInternals` | `true` | Auto-generate rules for Pod controllers (Deployments, StatefulSets, etc.) |
| `--backgroundScan` | `true` | Enable scanning of existing resources |
| `--backgroundScanInterval` | `1h` | How often to scan existing resources |
| `--webhookTimeout` | `10` | Timeout in seconds for webhook calls |
| `--forceFailurePolicyIgnore` | `false` | If true, always fail-open when Kyverno is unavailable |
| `--loggingFormat` | `text` | Log format (`text` or `json`) |
| `--v` | `2` | Log verbosity level |

### Configuring via Helm Values

Controller flags are typically set through Helm values, not by editing deployments directly:

```bash
helm upgrade kyverno kyverno/kyverno \
  -n kyverno \
  --set admissionController.container.args.webhookTimeout=15 \
  --set backgroundController.container.args.backgroundScanInterval=30m
```

---

## 4. Configuring Kyverno RBAC, Roles, and Permissions

### What You Need to Know

Kyverno needs specific RBAC permissions to watch, create, and modify Kubernetes resources. The Helm chart creates the necessary ServiceAccounts, ClusterRoles, and ClusterRoleBindings.

### Viewing Kyverno RBAC

```bash
# List Kyverno service accounts
kubectl get sa -n kyverno

# List cluster roles related to Kyverno
kubectl get clusterrole | grep kyverno

# List cluster role bindings
kubectl get clusterrolebinding | grep kyverno

# Examine a specific cluster role
kubectl get clusterrole kyverno:admission-controller -o yaml
```

### RBAC Components

| Component | Purpose |
|---|---|
| **ServiceAccount** | Identity for each Kyverno controller pod |
| **ClusterRole** | Defines permissions (watch policies, create reports, etc.) |
| **ClusterRoleBinding** | Binds the ClusterRole to the ServiceAccount |

### Key Permissions Kyverno Needs

- **Read** policies, clusterpolicies, and their statuses
- **Read** all resources that policies match against (e.g., Pods, Deployments)
- **Create/Update** policy reports and cluster policy reports
- **Create/Update/Delete** resources for generate rules
- **Create/Update** webhook configurations
- **Read** secrets (for image verification keys)

### Least Privilege

By default, Kyverno's generate controller has broad permissions to create resources. In production, you can restrict this:

```yaml
# In Helm values, restrict generate controller permissions
backgroundController:
  rbac:
    clusterRole:
      extraResources:
        - apiGroups: ["networking.k8s.io"]
          resources: ["networkpolicies"]
          verbs: ["create", "update", "delete"]
```

---

## 5. High Availability Installations

### What You Need to Know

For production, Kyverno should run in **high availability (HA)** mode with multiple replicas of each controller.

### HA Configuration

```bash
helm install kyverno kyverno/kyverno \
  -n kyverno \
  --create-namespace \
  --set admissionController.replicas=3 \
  --set backgroundController.replicas=2 \
  --set cleanupController.replicas=2 \
  --set reportsController.replicas=2
```

### HA Considerations

| Aspect | Detail |
|---|---|
| **Admission Controller** | At least 3 replicas recommended for production |
| **Leader Election** | Controllers use leader election to avoid duplicate work |
| **Pod Disruption Budget** | Helm chart creates PDBs to prevent simultaneous pod evictions |
| **Anti-affinity** | Spread replicas across nodes for fault tolerance |
| **Resource Requests** | Set CPU/memory requests and limits for predictable scheduling |

### Failure Modes

| Scenario | Behavior with `failurePolicy: Fail` | Behavior with `failurePolicy: Ignore` |
|---|---|---|
| All Kyverno pods down | API requests blocked | API requests allowed (no enforcement) |
| Webhook timeout | Request rejected | Request allowed |
| Kyverno slow to respond | Request may timeout and be rejected | Request allowed |

The `failurePolicy` on the webhook configuration determines what happens when Kyverno is unavailable. The default is `Fail` (safe but can block cluster operations).

---

## 6. Upgrading Kyverno

### What You Need to Know

Kyverno is upgraded via Helm. The general process:

```bash
# 1. Update the Helm repo
helm repo update

# 2. Check available versions
helm search repo kyverno/kyverno --versions

# 3. Review the changelog and upgrade notes
# https://kyverno.io/docs/installation/upgrading/

# 4. Upgrade
helm upgrade kyverno kyverno/kyverno \
  -n kyverno \
  --version <new-chart-version>
```

### Upgrade Considerations

| Step | Why |
|---|---|
| Read release notes | Breaking changes, deprecated features, migration steps |
| Backup CRDs | CRD changes can affect existing policies |
| Test in non-prod first | Verify policies still work as expected |
| Check CRD compatibility | New CRD versions may change field names or behavior |
| Rolling upgrade | Helm handles rolling updates by default |

### CRD Upgrades

Helm **does not** automatically upgrade CRDs (by design, since CRD changes can be destructive). You may need to apply CRDs manually:

```bash
# Apply CRDs from the new chart version
kubectl apply -f https://raw.githubusercontent.com/kyverno/kyverno/main/config/crds/...

# Or extract from the chart
helm template kyverno kyverno/kyverno --version <new> | kubectl apply -f - --server-side
```

### Rollback

If an upgrade goes wrong:

```bash
# Check Helm history
helm history kyverno -n kyverno

# Rollback to a previous revision
helm rollback kyverno <revision-number> -n kyverno
```

---

## Exercises

1. **Verify your installation**: Run these commands and understand each output:
   ```bash
   helm list -n kyverno
   kubectl get pods -n kyverno
   kubectl get crd | grep kyverno
   ```

2. **Explore CRDs**: Pick two Kyverno CRDs and examine them:
   ```bash
   kubectl explain clusterpolicy.spec
   kubectl explain cleanuppolicy.spec
   ```

3. **Controller inspection**: Examine the admission controller deployment and identify:
   - What image is it running?
   - What command-line arguments are set?
   - What environment variables are configured?
   ```bash
   kubectl get deploy -n kyverno kyverno-admission-controller -o yaml
   ```

4. **RBAC audit**: List all RBAC resources related to Kyverno and identify what permissions each controller has:
   ```bash
   kubectl get clusterrole | grep kyverno
   kubectl get clusterrole kyverno:admission-controller -o yaml | grep -A 5 "rules:"
   ```

5. **Simulate HA**: Check the current replica count for each Kyverno controller:
   ```bash
   kubectl get deploy -n kyverno
   ```
   What would happen if you scaled the admission controller to 0 replicas? (Don't actually do this unless you want to see the impact.)

6. **Upgrade dry-run**: Check what version you're running and what newer versions are available:
   ```bash
   helm list -n kyverno
   helm search repo kyverno/kyverno --versions | head -10
   ```
