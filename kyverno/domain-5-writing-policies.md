# Domain 5: Writing Policies (32%)

This is the largest exam domain. It covers every type of Kyverno rule: validation, mutation, generation, image verification, preconditions, background scans, variables, JSON patches, autogen, and cleanup.

## Exam Objectives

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

---

## 1. Validation Rules

### What You Need to Know

Validation rules check whether a resource matches an expected **pattern**. If the resource doesn't match, the action depends on `validationFailureAction` (Enforce = block, Audit = report).

### Pattern-Based Validation

The most common validation approach. You provide a pattern that the resource must match.

**Example: Require a label** (`kyverno/policies/require-labels.yaml`):

```yaml
spec:
  validationFailureAction: Enforce
  rules:
    - name: check-team-label
      match:
        any:
          - resources:
              kinds:
                - Pod
      validate:
        message: "The label 'team' is required on all Pods."
        pattern:
          metadata:
            labels:
              team: "?*"           # Any non-empty value
```

**Example: Require resource limits** (`kyverno/policies/require-requests-limits.yaml`):

```yaml
spec:
  validationFailureAction: Audit
  rules:
    - name: validate-resources
      match:
        any:
          - resources:
              kinds:
                - Pod
      validate:
        message: "CPU and memory resource requests and limits are required."
        pattern:
          spec:
            containers:
              - resources:
                  requests:
                    memory: "?*"
                    cpu: "?*"
                  limits:
                    memory: "?*"
```

### Pattern Operators

| Operator | Meaning | Example |
|---|---|---|
| `"?*"` | Any non-empty string | `team: "?*"` |
| `"*"` | Any string (including empty) | `image: "*"` |
| `"!*:latest"` | NOT matching the pattern | `image: "!*:latest"` |
| `"*:*"` | Must contain a colon | `image: "*:*"` |
| `">0"` | Greater than (for numbers) | `replicas: ">0"` |
| `">=1 & <=10"` | Range check | `replicas: ">=1 & <=10"` |

### Deny-Based Validation

Instead of patterns, you can use `deny` with conditions:

```yaml
validate:
  deny:
    conditions:
      any:
        - key: "{{ request.object.spec.replicas }}"
          operator: GreaterThan
          value: 10
          message: "Replica count cannot exceed 10"
```

### Validation Message

The `message` field provides a human-readable error when validation fails. It supports variable interpolation:

```yaml
validate:
  message: "Pod {{ request.object.metadata.name }} in namespace {{ request.namespace }} must have a 'team' label."
```

---

## 2. Preconditions

### What You Need to Know

**Preconditions** are checks that must pass **before** a rule is evaluated. If the precondition fails, the rule is skipped entirely (not the resource is rejected).

### Example: Only Check on CREATE

```yaml
rules:
  - name: validate-on-create-only
    match:
      any:
        - resources:
            kinds:
              - Pod
    preconditions:
      all:
        - key: "{{ request.operation }}"
          operator: Equals
          value: CREATE
    validate:
      message: "Validation only applies on creation."
      pattern:
        metadata:
          labels:
            team: "?*"
```

This rule only runs when a Pod is being **created**, not when it's updated or deleted.

### Precondition Operators

| Operator | Description |
|---|---|
| `Equals` | Key equals value |
| `NotEquals` | Key does not equal value |
| `In` | Key is in a list of values |
| `AnyIn` | Any key value is in the list |
| `AllIn` | All key values are in the list |
| `NotIn` | Key is not in the list |
| `AnyNotIn` | Any key value is not in the list |
| `AllNotIn` | All key values are not in the list |
| `GreaterThan` | Numeric comparison |
| `LessThan` | Numeric comparison |
| `GreaterThanOrEquals` | Numeric comparison |
| `LessThanOrEquals` | Numeric comparison |
| `DurationGreaterThan` | Duration comparison |
| `DurationLessThan` | Duration comparison |

### Any vs All Preconditions

```yaml
preconditions:
  all:          # ALL conditions must be true (AND logic)
    - key: "{{ request.operation }}"
      operator: Equals
      value: CREATE
    - key: "{{ request.object.metadata.namespace }}"
      operator: NotEquals
      value: kube-system

preconditions:
  any:          # ANY condition must be true (OR logic)
    - key: "{{ request.operation }}"
      operator: Equals
      value: CREATE
    - key: "{{ request.operation }}"
      operator: Equals
      value: UPDATE
```

### Preconditions in This Repo

The `disallow-latest-tag.yaml` policy doesn't use explicit preconditions, but its pattern-based validation achieves a similar effect. A real-world version might add:

```yaml
preconditions:
  all:
    - key: "{{ request.operation }}"
      operator: NotEquals
      value: DELETE
```

---

## 3. Background Scans

### What You Need to Know

When `background: true` is set on a policy, Kyverno periodically scans **existing resources** in the cluster (not just new admission requests). Results are stored in PolicyReport/ClusterPolicyReport resources.

### How It Works

1. Kyverno's background controller runs on a configurable interval (default: 1 hour)
2. It evaluates all matching policies against all existing resources
3. Results are written to PolicyReport (namespaced) or ClusterPolicyReport (cluster-scoped)
4. Only **validation** rules support background scanning (not mutations)

### Policies with Background Scanning in This Repo

| Policy | `background` | Why |
|---|---|---|
| `require-labels.yaml` | `true` | Find existing Pods missing the `team` label |
| `disallow-latest-tag.yaml` | `true` | Find existing Pods using `:latest` |
| `require-requests-limits.yaml` | `true` | Find existing Pods without resource limits |
| `add-default-labels.yaml` | `false` | Mutations only apply at admission time |

### When to Use Background Scanning

- **Use** when you want visibility into existing non-compliant resources
- **Don't use** for mutation rules (mutations can only happen at admission)
- **Don't use** when the rule depends on `request.operation` or other admission-specific variables (they're not available during background scans)

### Hands-On: Background Scan Results

```bash
# Apply an Audit-mode policy with background scanning
kubectl apply -f policies/require-requests-limits.yaml

# Wait a moment for the background scan to run
sleep 30

# Check PolicyReports
kubectl get policyreport -A
kubectl describe policyreport -n default
```

---

## 4. Mutation Rules

### What You Need to Know

Mutation rules **modify** resources as they're being created or updated. The resource is changed before it reaches the validating admission webhooks.

### patchStrategicMerge

The most common mutation method. It merges the provided patch with the resource:

**Example: Add default labels** (`kyverno/policies/add-default-labels.yaml`):

```yaml
spec:
  background: false                    # Mutations don't support background scanning
  rules:
    - name: add-labels
      match:
        any:
          - resources:
              kinds:
                - Pod
      mutate:
        patchStrategicMerge:
          metadata:
            labels:
              +(managed-by): kyverno    # Add only if not already present
              +(environment): dev       # Add only if not already present
```

### Conditional Anchors

The `+(key)` syntax is a **conditional anchor** -- it means "add this field only if it doesn't already exist":

| Anchor | Meaning |
|---|---|
| `+(key): value` | **Add if not present** -- only sets the value if the key doesn't exist |
| `(key): value` | **Conditional** -- only apply the mutation if this key matches the value |
| `=(key): value` | **Equality** -- resource must have this exact value |
| `X(key): value` | **Existence** -- check if the key exists |

### Example: How Conditional Anchors Work

Given the policy with `+(managed-by): kyverno`:

**Pod without the label:**
```yaml
# Before mutation
metadata:
  labels:
    app: nginx

# After mutation
metadata:
  labels:
    app: nginx
    managed-by: kyverno      # Added
    environment: dev          # Added
```

**Pod with the label already set:**
```yaml
# Before mutation
metadata:
  labels:
    app: nginx
    managed-by: helm          # Already exists
    environment: production   # Already exists

# After mutation (no change!)
metadata:
  labels:
    app: nginx
    managed-by: helm          # Preserved (conditional anchor)
    environment: production   # Preserved (conditional anchor)
```

### Hands-On: Test Mutation

```bash
# Apply the mutation policy
kubectl apply -f policies/add-default-labels.yaml

# Create a Pod without the labels
kubectl run test-mutate --image=nginx:1.27 --labels="team=backend"

# Check the labels -- should have managed-by and environment added
kubectl get pod test-mutate --show-labels

# Clean up
kubectl delete pod test-mutate
```

---

## 5. Generation Rules

### What You Need to Know

Generation rules **create new resources** when a matching resource is created. Common use cases: default NetworkPolicies, ResourceQuotas, LimitRanges for new namespaces.

### Example: Generate NetworkPolicy (`kyverno/policies/generate-networkpolicy.yaml`)

```yaml
spec:
  rules:
    - name: default-deny-ingress
      match:
        any:
          - resources:
              kinds:
                - Namespace
      exclude:
        any:
          - resources:
              namespaces:
                - kube-system
                - kube-public
                - kube-node-lease
                - kyverno
      generate:
        apiVersion: networking.k8s.io/v1
        kind: NetworkPolicy
        name: default-deny-ingress
        namespace: "{{request.object.metadata.name}}"   # Use the new namespace name
        synchronize: true                                # Keep it in sync
        data:
          spec:
            podSelector: {}
            policyTypes:
              - Ingress
```

Key concepts:
- **`generate.namespace`** -- uses a variable `{{request.object.metadata.name}}` to target the new namespace
- **`synchronize: true`** -- if the generated resource is deleted, Kyverno recreates it; if the policy changes, the generated resource is updated
- **`generate.data`** -- the specification of the resource to create

### Generate: `data` vs `clone`

| Method | How It Works |
|---|---|
| `data` | Inline resource specification (like a template) |
| `clone` | Copy an existing resource from another namespace |

```yaml
# Clone example: copy a ConfigMap from a template namespace
generate:
  kind: ConfigMap
  name: default-config
  namespace: "{{request.object.metadata.name}}"
  clone:
    namespace: template-ns
    name: base-config
```

### Synchronize Behavior

| `synchronize` | Generated resource deleted | Policy updated | Source policy deleted |
|---|---|---|---|
| `true` | Recreated | Updated | Generated resource deleted |
| `false` | Stays deleted | Not updated | Generated resource preserved |

### Hands-On: Test Generation

```bash
# Apply the generate policy
kubectl apply -f policies/generate-networkpolicy.yaml

# Create a new namespace
kubectl create namespace test-gen

# Verify the NetworkPolicy was generated
kubectl get networkpolicy -n test-gen

# You should see 'default-deny-ingress'

# Test synchronize: delete and verify recreation
kubectl delete networkpolicy -n test-gen default-deny-ingress
sleep 5
kubectl get networkpolicy -n test-gen     # Should be recreated

# Clean up
kubectl delete namespace test-gen
```

---

## 6. VerifyImage Rules

### What You Need to Know

VerifyImage rules validate container image **signatures and attestations** using cosign/sigstore. This ensures that only trusted, verified images run in the cluster.

### Basic Structure

```yaml
rules:
  - name: verify-image
    match:
      any:
        - resources:
            kinds:
              - Pod
    verifyImages:
      - imageReferences:
          - "ghcr.io/my-org/*"         # Which images to verify
        attestors:
          - entries:
              - keys:
                  publicKeys: |-        # Public key for verification
                    -----BEGIN PUBLIC KEY-----
                    ...
                    -----END PUBLIC KEY-----
```

### Verification Methods

| Method | How It Works |
|---|---|
| **Key-based** | Verify against a specific public key |
| **Keyless (sigstore)** | Verify using the Sigstore transparency log (no key management) |
| **Certificate** | Verify against a certificate authority |

### Attestation Verification

Beyond signatures, Kyverno can verify **attestations** (metadata about how an image was built):

```yaml
verifyImages:
  - imageReferences:
      - "ghcr.io/my-org/*"
    attestations:
      - type: https://slsa.dev/provenance/v0.2
        conditions:
          all:
            - key: "{{ builder.id }}"
              operator: Equals
              value: "https://github.com/slsa-framework/slsa-github-generator"
```

This checks that the image was built by a specific CI system (SLSA provenance).

### Key Concepts for the Exam

- `verifyImages` is the rule type (not `validate` or `mutate`)
- `imageReferences` supports wildcards (`*`)
- Images that pass verification are **mutated** to use the digest instead of the tag (ensures immutability)
- Failed verification blocks the Pod (similar to Enforce mode)

---

## 7. Variables & API Calls in Policies

### What You Need to Know

Kyverno policies can use **variables** to access request data, make API calls, and perform dynamic logic.

### Built-In Variables

| Variable | Description |
|---|---|
| `request.object` | The resource being created/updated |
| `request.oldObject` | The previous version (on UPDATE) |
| `request.operation` | CREATE, UPDATE, DELETE, CONNECT |
| `request.userInfo` | Who made the request |
| `request.namespace` | The target namespace |
| `serviceAccountName` | The service account name |
| `serviceAccountNamespace` | The service account namespace |

### Variable Syntax

Variables use double curly braces: `{{ variable.path }}`

```yaml
# Use the namespace name as the generated resource's namespace
namespace: "{{request.object.metadata.name}}"

# Use a label value in a message
message: "Pod {{ request.object.metadata.name }} owned by team {{ request.object.metadata.labels.team }}"
```

### Context Variables (API Calls)

You can fetch data from the Kubernetes API or external sources:

```yaml
rules:
  - name: check-namespace-labels
    context:
      - name: namespaceData
        apiCall:
          urlPath: "/api/v1/namespaces/{{request.namespace}}"
          jmesPath: "metadata.labels"
    match:
      any:
        - resources:
            kinds:
              - Pod
    validate:
      message: "Namespace must have a 'team' label"
      deny:
        conditions:
          any:
            - key: "{{ namespaceData.team }}"
              operator: Equals
              value: ""
```

### ConfigMap Lookup

A common pattern is reading values from a ConfigMap:

```yaml
context:
  - name: allowedRegistries
    configMap:
      name: allowed-registries
      namespace: kyverno
```

---

## 8. JSON Patches

### What You Need to Know

In addition to `patchStrategicMerge`, mutations can use **RFC 6902 JSON Patches** for more precise control:

```yaml
mutate:
  patchesJson6902: |-
    - op: add
      path: /metadata/labels/environment
      value: dev
    - op: replace
      path: /spec/containers/0/resources/limits/memory
      value: "256Mi"
    - op: remove
      path: /metadata/annotations/unwanted-annotation
```

### JSON Patch Operations

| Operation | Purpose |
|---|---|
| `add` | Add a new field or array element |
| `remove` | Remove a field or array element |
| `replace` | Change an existing field's value |
| `move` | Move a value from one path to another |
| `copy` | Copy a value from one path to another |
| `test` | Assert a value equals an expected value (fails the patch if not) |

### When to Use JSON Patches vs Strategic Merge

| Scenario | Use |
|---|---|
| Adding/updating labels or annotations | `patchStrategicMerge` (simpler) |
| Modifying array elements by index | `patchesJson6902` (more precise) |
| Removing fields | `patchesJson6902` (strategic merge can't remove) |
| Complex nested modifications | `patchesJson6902` |
| Simple additions with conditional anchors | `patchStrategicMerge` |

---

## 9. Autogen Rules

### What You Need to Know

**Autogen** (auto-generation) automatically extends Pod-level rules to higher-level controllers: Deployments, StatefulSets, DaemonSets, Jobs, CronJobs, and ReplicaSets.

### How It Works

When you write a rule that matches `Pod`, Kyverno automatically generates equivalent rules for:
- `Deployment` (matches `spec.template.spec`)
- `StatefulSet` (matches `spec.template.spec`)
- `DaemonSet` (matches `spec.template.spec`)
- `Job` (matches `spec.template.spec`)
- `CronJob` (matches `spec.jobTemplate.spec.template.spec`)
- `ReplicaSet` (matches `spec.template.spec`)

### Example

Given this Pod rule:

```yaml
rules:
  - name: check-team-label
    match:
      any:
        - resources:
            kinds:
              - Pod
    validate:
      pattern:
        metadata:
          labels:
            team: "?*"
```

Kyverno automatically generates a Deployment rule:

```yaml
# Auto-generated (you don't write this)
rules:
  - name: autogen-check-team-label
    match:
      any:
        - resources:
            kinds:
              - Deployment
    validate:
      pattern:
        spec:
          template:
            metadata:
              labels:
                team: "?*"
```

### Viewing Autogen Rules

```bash
# Apply a Pod policy
kubectl apply -f policies/require-labels.yaml

# View the policy with autogen rules
kubectl get cpol require-labels -o yaml

# You'll see additional rules prefixed with "autogen-"
```

### Controlling Autogen

```yaml
metadata:
  annotations:
    # Disable autogen entirely
    pod-policies.kyverno.io/autogen-controllers: none

    # Only generate for specific controllers
    pod-policies.kyverno.io/autogen-controllers: DaemonSet,Deployment,StatefulSet
```

---

## 10. Cleanup Policies

### What You Need to Know

Cleanup policies **delete resources** on a cron schedule. They are a separate CRD from regular policies.

### Example: Cleanup Expired Pods (`kyverno/policies/cleanup-expired.yaml`)

```yaml
apiVersion: kyverno.io/v2
kind: CleanupPolicy                    # Not ClusterPolicy!
metadata:
  name: cleanup-expired-pods
  namespace: sandbox                   # Namespaced resource
spec:
  match:
    any:
      - resources:
          kinds:
            - Pod
          selector:
            matchLabels:
              ttl: expired             # Only Pods with this label
  schedule: "*/5 * * * *"             # Every 5 minutes
```

### Key Differences from Regular Policies

| Aspect | ClusterPolicy/Policy | CleanupPolicy/ClusterCleanupPolicy |
|---|---|---|
| API version | `kyverno.io/v1` | `kyverno.io/v2` |
| Action | Validate, mutate, generate at admission | Delete on a schedule |
| Trigger | Resource creation/update | Cron schedule |
| Controller | Admission controller | Cleanup controller |

### Cleanup Policy Types

| Kind | Scope |
|---|---|
| `CleanupPolicy` | Namespaced -- only deletes resources in its namespace |
| `ClusterCleanupPolicy` | Cluster-wide -- can delete resources in any namespace |

### Schedule Format

Uses standard cron syntax:

```
┌───────── minute (0-59)
│ ┌─────── hour (0-23)
│ │ ┌───── day of month (1-31)
│ │ │ ┌─── month (1-12)
│ │ │ │ ┌─ day of week (0-6, Sun=0)
│ │ │ │ │
* * * * *
```

Examples:
- `*/5 * * * *` -- every 5 minutes
- `0 * * * *` -- every hour
- `0 0 * * *` -- daily at midnight
- `0 0 * * 0` -- weekly on Sunday

### Hands-On: Test Cleanup

```bash
# Create the sandbox namespace
kubectl create namespace sandbox

# Apply the cleanup policy
kubectl apply -f policies/cleanup-expired.yaml

# Create a Pod with the expired label
kubectl run expired-pod --image=nginx:1.27 --labels="ttl=expired" -n sandbox

# Wait up to 5 minutes for the cleanup to run
kubectl get pods -n sandbox -w

# The Pod should eventually be deleted

# Clean up
kubectl delete namespace sandbox
```

---

## Exercises

1. **Validation practice**: Write a new validation rule that requires all Pods to have a `app` label (similar to `require-labels.yaml` but for a different label).

2. **Mutation practice**: Modify `add-default-labels.yaml` to add a third label: `+(cost-center): engineering`. Test it with the CLI.

3. **Generation practice**: Write a generate rule that creates a default LimitRange in new namespaces.

4. **Test autogen**: Apply `require-labels.yaml` and then create a Deployment without the `team` label:
   ```bash
   kubectl apply -f policies/require-labels.yaml
   kubectl create deployment test --image=nginx:1.27
   # Should be blocked by the auto-generated rule
   ```

5. **JSON Patch**: Write a mutation policy that uses `patchesJson6902` to add an annotation `mutated-by: kyverno` to all Pods.

6. **Background scan results**: Apply all Audit-mode policies and examine the PolicyReports:
   ```bash
   kubectl apply -f policies/disallow-latest-tag.yaml
   kubectl apply -f policies/require-requests-limits.yaml
   # Create some non-compliant Pods, then:
   kubectl get policyreport -A -o wide
   ```

7. **Cleanup practice**: Create a ClusterCleanupPolicy (not namespaced) that deletes Pods older than 1 hour in any namespace.
