# Domain 4: Applying Policies (10%)

This domain covers the practical aspects of deploying policies to a cluster: how to apply them, how resource selection works, and common policy settings.

## Exam Objectives

- Applying Policy in Cluster
- Resource Selection
- Common Policy Settings for Kyverno Rules

---

## 1. Applying Policy in Cluster

### What You Need to Know

Kyverno policies are standard Kubernetes resources. You apply them with `kubectl apply`, just like any other manifest.

### Hands-On: Apply Policies

```bash
cd kyverno

# Apply a single policy
kubectl apply -f policies/require-labels.yaml

# Apply all policies in the directory
kubectl apply -f policies/

# Verify the policy was created
kubectl get cpol                    # Short for clusterpolicy
kubectl get cpol require-labels

# See full details
kubectl describe cpol require-labels
```

### Checking Policy Status

After applying, Kyverno validates the policy and reports its status:

```bash
# Check if the policy is ready
kubectl get cpol require-labels -o jsonpath='{.status.conditions}'

# A healthy policy shows:
# - type: Ready
# - status: "True"
```

### Listing All Policies

```bash
# ClusterPolicies (cluster-scoped)
kubectl get cpol
kubectl get clusterpolicy

# Policies (namespaced)
kubectl get pol -A
kubectl get policy -A

# Cleanup Policies (namespaced)
kubectl get cleanuppolicy -A

# Cluster Cleanup Policies (cluster-scoped)
kubectl get clustercleanuppolicy
```

### Deleting Policies

```bash
# Remove a specific policy
kubectl delete cpol require-labels

# Remove all policies
kubectl delete cpol --all
```

When you delete a policy:
- The admission webhook rules for that policy are removed
- Existing resources that were created under that policy are **not affected**
- Generated resources (from generate rules) remain unless `synchronize: true` was set (in which case they're cleaned up)

### Testing Policy Enforcement

After applying a policy with `validationFailureAction: Enforce`, test it:

```bash
# Apply the require-labels policy (Enforce mode)
kubectl apply -f policies/require-labels.yaml

# This should FAIL (no 'team' label)
kubectl run test-no-label --image=nginx:1.27
# Error: The label 'team' is required on all Pods.

# This should SUCCEED
kubectl run test-with-label --image=nginx:1.27 --labels="team=backend"

# Clean up
kubectl delete pod test-with-label
```

---

## 2. Resource Selection

### What You Need to Know

Every Kyverno rule specifies which resources it applies to using `match` and `exclude` blocks.

### Match Block

The `match` block selects resources the rule applies to:

```yaml
rules:
  - name: my-rule
    match:
      any:                              # ANY of these conditions must match
        - resources:
            kinds:
              - Pod
            namespaces:
              - production
              - staging
```

### Match Conditions

| Field | Purpose | Example |
|---|---|---|
| `resources.kinds` | Resource types to match | `[Pod, Deployment, StatefulSet]` |
| `resources.namespaces` | Namespaces to include | `[production, staging]` |
| `resources.names` | Specific resource names | `[my-pod-*]` (supports wildcards) |
| `resources.selector.matchLabels` | Label selectors | `{app: nginx}` |
| `resources.annotations` | Annotation selectors | `{backup: "true"}` |
| `subjects` | Who is making the request | `[{kind: User, name: admin}]` |
| `roles` | RBAC roles of the requestor | `[cluster-admin]` |
| `clusterRoles` | RBAC cluster roles | `[admin]` |

### Any vs All

```yaml
match:
  any:           # OR logic -- resource matches if ANY condition is true
    - resources:
        kinds: [Pod]
    - resources:
        kinds: [Deployment]

match:
  all:           # AND logic -- resource must match ALL conditions
    - resources:
        kinds: [Pod]
    - resources:
        namespaces: [production]
```

### Exclude Block

The `exclude` block exempts resources from the rule:

```yaml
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
```

From `kyverno/policies/generate-networkpolicy.yaml` -- this policy generates a NetworkPolicy for every new Namespace, **except** system namespaces.

### Hands-On: Resource Selection Examples

Examine the policies in this repo and identify their match criteria:

| Policy | Matches | Excludes |
|---|---|---|
| `require-labels.yaml` | All Pods | Nothing |
| `add-default-labels.yaml` | All Pods | Nothing |
| `disallow-latest-tag.yaml` | All Pods | Nothing |
| `require-requests-limits.yaml` | All Pods | Nothing |
| `generate-networkpolicy.yaml` | All Namespaces | kube-system, kube-public, kube-node-lease, kyverno |
| `cleanup-expired.yaml` | Pods with `ttl: expired` label in `sandbox` namespace | Nothing |

### Wildcard Matching

Kyverno supports wildcards in names and namespaces:

```yaml
match:
  any:
    - resources:
        kinds:
          - Pod
        names:
          - "test-*"           # Matches test-1, test-foo, etc.
        namespaces:
          - "dev-*"            # Matches dev-team1, dev-staging, etc.
```

---

## 3. Common Policy Settings for Kyverno Rules

### What You Need to Know

Several settings at the policy and rule level control how policies behave.

### `validationFailureAction`

The most important setting. Controls what happens when a resource violates the policy:

| Value | Behavior |
|---|---|
| `Enforce` | **Block** the resource from being created/updated |
| `Audit` | **Allow** the resource but record a violation in PolicyReport |

```yaml
spec:
  validationFailureAction: Enforce    # or Audit
```

**Enforce** is used when you want to prevent non-compliant resources. **Audit** is used when you want visibility without disruption (e.g., during rollout).

### Comparing Enforce vs Audit in This Repo

| Policy | Action | Effect |
|---|---|---|
| `require-labels.yaml` | Enforce | Blocks Pods without `team` label |
| `disallow-latest-tag.yaml` | Audit | Reports Pods using `:latest` but doesn't block |
| `require-requests-limits.yaml` | Audit | Reports Pods without resource limits but doesn't block |

### `background`

Controls whether Kyverno scans **existing** resources (not just new ones):

```yaml
spec:
  background: true     # Scan existing resources
```

| Value | Behavior |
|---|---|
| `true` | Evaluate existing resources periodically (creates PolicyReports) |
| `false` | Only evaluate resources at admission time (create/update) |

The `add-default-labels.yaml` policy has `background: false` because mutation only makes sense at admission time (you can't retroactively mutate existing resources via background scan).

### `mutateExistingOnPolicyUpdate`

For mutate policies, controls whether existing resources are mutated when the policy changes:

```yaml
spec:
  mutateExistingOnPolicyUpdate: true
```

### `schemaValidation`

Controls whether Kyverno validates the policy against the OpenAPI schema:

```yaml
spec:
  schemaValidation: false    # Disable schema validation for this policy
```

### `failurePolicy`

On the webhook level, controls what happens if Kyverno itself is unavailable:

| Value | Behavior |
|---|---|
| `Fail` | Requests are **denied** if Kyverno is unavailable (safer) |
| `Ignore` | Requests are **allowed** if Kyverno is unavailable (more available) |

### `generate.synchronize`

For generate rules, controls whether Kyverno keeps the generated resource in sync:

```yaml
generate:
  synchronize: true     # If the generated resource is deleted, recreate it
```

From `kyverno/policies/generate-networkpolicy.yaml`:

```yaml
generate:
  apiVersion: networking.k8s.io/v1
  kind: NetworkPolicy
  name: default-deny-ingress
  namespace: "{{request.object.metadata.name}}"
  synchronize: true           # Keep the NetworkPolicy in sync
  data:
    spec:
      podSelector: {}
      policyTypes:
        - Ingress
```

With `synchronize: true`, if someone deletes the generated NetworkPolicy, Kyverno will recreate it.

### `schedule` (Cleanup Policies)

Cleanup policies run on a cron schedule:

```yaml
spec:
  schedule: "*/5 * * * *"    # Every 5 minutes
```

From `kyverno/policies/cleanup-expired.yaml` -- this deletes Pods with `ttl: expired` label every 5 minutes.

---

## Exercises

1. **Apply and test enforcement**: Apply the `require-labels.yaml` policy and verify enforcement:
   ```bash
   kubectl apply -f policies/require-labels.yaml
   kubectl run fail-pod --image=nginx:1.27                      # Should fail
   kubectl run pass-pod --image=nginx:1.27 --labels="team=dev"  # Should succeed
   kubectl delete pod pass-pod
   ```

2. **Switch Enforce to Audit**: Edit `require-labels.yaml` to change `validationFailureAction` from `Enforce` to `Audit`. Re-apply and create a Pod without the label. Verify it's allowed but reported:
   ```bash
   kubectl apply -f policies/require-labels.yaml
   kubectl run audit-pod --image=nginx:1.27
   kubectl get policyreport -A
   ```

3. **Test the generate policy**: Create a new namespace and verify a NetworkPolicy is generated:
   ```bash
   kubectl apply -f policies/generate-networkpolicy.yaml
   kubectl create namespace test-generate
   kubectl get networkpolicy -n test-generate
   kubectl delete namespace test-generate
   ```

4. **Test synchronize**: After the generate policy creates a NetworkPolicy, delete it and verify Kyverno recreates it:
   ```bash
   kubectl create namespace test-sync
   kubectl get networkpolicy -n test-sync         # Should exist
   kubectl delete networkpolicy -n test-sync default-deny-ingress
   kubectl get networkpolicy -n test-sync         # Should be recreated
   kubectl delete namespace test-sync
   ```

5. **Background scanning**: Apply an Audit-mode policy with `background: true` and check PolicyReports for existing resources:
   ```bash
   kubectl apply -f policies/require-requests-limits.yaml
   # Wait a moment for background scan
   kubectl get policyreport -A
   kubectl describe policyreport -n default
   ```

6. **Exclude practice**: Modify the `require-labels.yaml` policy to exclude the `kube-system` namespace. Re-apply and verify.
