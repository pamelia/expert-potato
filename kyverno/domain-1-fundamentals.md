# Domain 1: Fundamentals of Kyverno (18%)

This domain covers the foundational concepts: what Kyverno is, how policies and rules work, YAML manifest format, admission controllers, and OCI image concepts.

## Exam Objectives

- Kyverno Policies & Rules
- YAML Manifests
- Admission Controllers
- OCI Images

---

## 1. Kyverno Policies & Rules

### What You Need to Know

**Kyverno** is a Kubernetes-native policy engine. It lets you validate, mutate, generate, and clean up Kubernetes resources using policies written in YAML -- no new programming language required.

### Policy Structure

A Kyverno policy contains one or more **rules**. Each rule has three parts:

1. **Match/Exclude** -- which resources the rule applies to
2. **Action** -- what to do (validate, mutate, generate, or verify images)
3. **Additional settings** -- failure action, background scanning, etc.

### ClusterPolicy vs Policy

| Resource | Scope | Applies To |
|---|---|---|
| `ClusterPolicy` | Cluster-wide | All namespaces |
| `Policy` | Namespaced | Only the namespace it's deployed in |

Most policies in this repo are `ClusterPolicy` resources since they should apply across the entire cluster.

### Hands-On: Examine a Policy

Look at `kyverno/policies/require-labels.yaml`:

```yaml
apiVersion: kyverno.io/v1
kind: ClusterPolicy
metadata:
  name: require-labels
  annotations:
    policies.kyverno.io/title: Require Team Label
    policies.kyverno.io/category: Best Practices
    policies.kyverno.io/severity: medium
    policies.kyverno.io/description: >-
      Requires all Pods to have a 'team' label for ownership tracking.
spec:
  validationFailureAction: Enforce       # Block non-compliant resources
  background: true                       # Also scan existing resources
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
              team: "?*"                 # Must have a non-empty 'team' label
```

Breaking this down:

| Field | Purpose |
|---|---|
| `apiVersion: kyverno.io/v1` | Kyverno API version |
| `kind: ClusterPolicy` | Cluster-scoped policy |
| `metadata.annotations` | Standard Kyverno policy metadata (title, category, severity) |
| `spec.validationFailureAction` | `Enforce` blocks resources; `Audit` only reports |
| `spec.background` | When `true`, scans existing resources (not just new ones) |
| `spec.rules[].match` | Which resources this rule targets |
| `spec.rules[].validate.pattern` | The expected structure of compliant resources |
| `"?*"` | Kyverno wildcard: matches any non-empty string |

### Policy Annotations

Kyverno has standard annotations for policy documentation:

| Annotation | Purpose |
|---|---|
| `policies.kyverno.io/title` | Human-readable policy title |
| `policies.kyverno.io/category` | Classification (Best Practices, Security, etc.) |
| `policies.kyverno.io/severity` | Impact level (low, medium, high, critical) |
| `policies.kyverno.io/description` | Detailed explanation |

---

## 2. YAML Manifests

### What You Need to Know

Kyverno policies are standard **Kubernetes YAML manifests**. They use the same structure as any Kubernetes resource:

```yaml
apiVersion: <api-group>/<version>
kind: <resource-type>
metadata:
  name: <unique-name>
  namespace: <namespace>        # Only for namespaced resources
  labels: { }
  annotations: { }
spec:
  <resource-specific-fields>
```

### Kyverno API Versions

| API Version | Used For |
|---|---|
| `kyverno.io/v1` | ClusterPolicy, Policy |
| `kyverno.io/v2` | CleanupPolicy, ClusterCleanupPolicy |
| `kyverno.io/v2beta1` | PolicyException, CleanupPolicy (beta features) |
| `cli.kyverno.io/v1alpha1` | Test definitions for the Kyverno CLI |

### Multi-Document YAML

A single YAML file can contain multiple resources separated by `---`. This is common for test resource files. See `kyverno/tests/require-labels/resources.yaml`:

```yaml
# First document
apiVersion: v1
kind: Pod
metadata:
  name: good-pod
  labels:
    team: backend
spec:
  containers:
    - name: nginx
      image: nginx:1.27
---
# Second document
apiVersion: v1
kind: Pod
metadata:
  name: bad-pod
  labels:
    app: nginx
spec:
  containers:
    - name: nginx
      image: nginx:1.27
```

---

## 3. Admission Controllers

### What You Need to Know

Kyverno operates as a **dynamic admission controller** in Kubernetes. Understanding the admission control flow is essential.

### Kubernetes API Request Flow

```
kubectl apply -f pod.yaml
        │
        ▼
  API Server receives request
        │
        ▼
  Authentication (who are you?)
        │
        ▼
  Authorization (are you allowed?)
        │
        ▼
  ┌─────────────────────────────────┐
  │  Mutating Admission Webhooks    │  <-- Kyverno mutate rules run here
  │  (can modify the resource)      │
  └─────────────────────────────────┘
        │
        ▼
  ┌─────────────────────────────────┐
  │  Validating Admission Webhooks  │  <-- Kyverno validate rules run here
  │  (can accept or reject)         │
  └─────────────────────────────────┘
        │
        ▼
  Resource persisted to etcd
        │
        ▼
  ┌─────────────────────────────────┐
  │  Kyverno Generate Controller    │  <-- Kyverno generate rules run here
  │  (creates additional resources) │
  └─────────────────────────────────┘
```

### How Kyverno Integrates

1. **Kyverno registers webhooks** with the Kubernetes API server during installation
2. When a resource is created/updated/deleted, the API server **sends the request to Kyverno** via the webhook
3. Kyverno evaluates all matching policies against the resource
4. For **mutate** rules: Kyverno returns a modified resource (JSON patch)
5. For **validate** rules: Kyverno returns allow/deny
6. For **generate** rules: Kyverno creates additional resources after the original is persisted

### Key Concepts

| Concept | Detail |
|---|---|
| **Webhook** | HTTP callback that the API server calls for admission decisions |
| **Mutating** | Runs first; can modify the resource before validation |
| **Validating** | Runs second; can only accept or reject |
| **Dynamic** | Kyverno's webhooks are registered/updated at runtime (not compiled into the API server) |
| **Fail-open vs Fail-closed** | Configurable: if Kyverno is unavailable, should requests be allowed or denied? |

### Viewing Kyverno Webhooks

```bash
# See the webhook configurations Kyverno has registered
kubectl get mutatingwebhookconfiguration | grep kyverno
kubectl get validatingwebhookconfiguration | grep kyverno

# Examine a webhook in detail
kubectl get mutatingwebhookconfiguration kyverno-resource-mutating-webhook-cfg -o yaml
```

---

## 4. OCI Images

### What You Need to Know

Kyverno can enforce policies about **container images**, including tag requirements, signature verification, and attestation checks. OCI (Open Container Initiative) is the standard for container image formats.

### Image Reference Format

```
registry/repository:tag
registry/repository@sha256:digest
```

Examples:
- `nginx:1.27` -- image `nginx` with tag `1.27` (from Docker Hub)
- `nginx:latest` -- mutable tag (not recommended)
- `nginx` -- no tag (defaults to `:latest`)
- `ghcr.io/org/app@sha256:abc123...` -- pinned by digest (immutable)

### Why Tag Policies Matter

| Risk | Policy Solution |
|---|---|
| `:latest` is mutable (content can change) | Block `:latest` tag |
| No tag defaults to `:latest` | Require an explicit tag |
| Tags can be overwritten | Require digest-based references |
| Untrusted images | Verify image signatures (cosign/sigstore) |

### Hands-On: Image Tag Policy

Examine `kyverno/policies/disallow-latest-tag.yaml`:

```yaml
apiVersion: kyverno.io/v1
kind: ClusterPolicy
metadata:
  name: disallow-latest-tag
spec:
  validationFailureAction: Audit
  background: true
  rules:
    # Rule 1: Require that every image has a tag (no bare "nginx")
    - name: require-image-tag
      match:
        any:
          - resources:
              kinds:
                - Pod
      validate:
        message: "An image tag is required."
        pattern:
          spec:
            containers:
              - image: "*:*"            # Must contain a colon (i.e., have a tag)

    # Rule 2: Block the ':latest' tag specifically
    - name: validate-image-tag
      match:
        any:
          - resources:
              kinds:
                - Pod
      validate:
        message: "Using a mutable image tag e.g. 'latest' is not allowed."
        pattern:
          spec:
            containers:
              - image: "!*:latest"      # Must NOT end with ':latest'
```

This policy has **two rules** in one ClusterPolicy:
1. `require-image-tag` -- ensures the image reference includes a tag (`*:*` matches `anything:anything`)
2. `validate-image-tag` -- ensures the tag is not `latest` (`!*:latest` means "not anything:latest")

### Kyverno Pattern Wildcards

| Pattern | Matches |
|---|---|
| `*` | Any string (including empty) |
| `?*` | Any non-empty string |
| `*:*` | Any string containing a colon |
| `!*:latest` | Anything that does NOT end with `:latest` |

### Image Verification (Advanced)

Kyverno can also **verify image signatures** using cosign/sigstore:

```yaml
rules:
  - name: verify-signature
    match:
      any:
        - resources:
            kinds:
              - Pod
    verifyImages:
      - imageReferences:
          - "ghcr.io/my-org/*"
        attestors:
          - entries:
              - keyless:
                  url: https://fulcio.sigstore.dev
                  roots: https://...
```

This is a more advanced topic but may appear on the exam. Know that `verifyImages` is the rule type for signature and attestation verification.

---

## Exercises

1. **Read all policies**: Read every file in `kyverno/policies/` and identify the rule type (validate, mutate, generate, cleanup) for each.

2. **Webhook inspection**: With the kind cluster running and Kyverno installed, list all webhook configurations:
   ```bash
   kubectl get mutatingwebhookconfiguration
   kubectl get validatingwebhookconfiguration
   ```

3. **Policy anatomy**: For `kyverno/policies/require-labels.yaml`, identify: the API version, the kind, the rule name, the match criteria, the validation action, and the pattern being checked.

4. **Image policy testing**: Apply the `disallow-latest-tag` policy and test it:
   ```bash
   kubectl apply -f kyverno/policies/disallow-latest-tag.yaml

   # This should succeed (specific tag)
   kubectl run test-good --image=nginx:1.27

   # This should be reported (Audit mode -- not blocked, but reported)
   kubectl run test-bad --image=nginx:latest

   # Clean up
   kubectl delete pod test-good test-bad
   ```

5. **Compare ClusterPolicy vs Policy**: The cleanup policy (`cleanup-expired.yaml`) uses `kind: CleanupPolicy` (namespaced). Why would it use a namespaced resource instead of a cluster-scoped one? Read the policy and explain.
