# Domain 3: Kyverno CLI (12%)

This domain covers the Kyverno command-line tool, which lets you test policies locally without a cluster, run structured test suites, and evaluate JMESPath expressions.

## Exam Objectives

- `apply`
- `test`
- `jp`
- Installing Kyverno CLI

---

## 1. Installing Kyverno CLI

### What You Need to Know

The Kyverno CLI is a standalone binary that runs outside the cluster. It is used for local policy development, testing, and debugging.

### Installation Methods

**Homebrew (macOS/Linux):**
```bash
brew install kyverno
```

**Go install:**
```bash
go install github.com/kyverno/kyverno/cmd/cli/kubectl-kyverno@latest
```

**Binary download:**
```bash
# Download from GitHub releases
# https://github.com/kyverno/kyverno/releases
```

### Verify Installation

```bash
kyverno version
```

The `setup.sh` script in this repo installs the CLI via Homebrew:

```bash
if command -v kyverno &> /dev/null; then
  info "Kyverno CLI is already installed"
else
  info "Installing Kyverno CLI via Homebrew..."
  brew install kyverno
fi
```

### CLI as kubectl Plugin

The Kyverno CLI can also be used as a `kubectl` plugin. When installed as `kubectl-kyverno`, you can run:

```bash
kubectl kyverno apply ...
kubectl kyverno test ...
```

Both `kyverno` and `kubectl kyverno` work identically.

---

## 2. `kyverno apply` -- Dry-Run Policies Against Resources

### What You Need to Know

`kyverno apply` evaluates a policy against one or more resources **locally**, without a cluster. This is essential for policy development and CI/CD pipelines.

### Basic Usage

```bash
kyverno apply <policy-file> --resource <resource-file>
```

### Hands-On: Test the require-labels Policy

```bash
cd kyverno

# Apply the require-labels policy against test resources
kyverno apply policies/require-labels.yaml \
  --resource tests/require-labels/resources.yaml
```

The `resources.yaml` file contains two Pods:

```yaml
# good-pod: has the 'team' label --> should PASS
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
# bad-pod: missing the 'team' label --> should FAIL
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

Expected output:
- `good-pod` -- **pass** (has `team: backend`)
- `bad-pod` -- **fail** (no `team` label)

### More Examples

```bash
# Test the disallow-latest-tag policy
kyverno apply policies/disallow-latest-tag.yaml \
  --resource tests/disallow-latest-tag/resources.yaml

# Test the require-requests-limits policy
kyverno apply policies/require-requests-limits.yaml \
  --resource tests/require-requests-limits/resources.yaml

# Generate a policy report (JSON output)
kyverno apply policies/require-requests-limits.yaml \
  --resource tests/require-requests-limits/resources.yaml \
  --policy-report
```

### Apply with Multiple Policies

```bash
# Apply all policies in a directory
kyverno apply policies/ --resource tests/require-labels/resources.yaml

# Apply multiple specific policies
kyverno apply policies/require-labels.yaml policies/disallow-latest-tag.yaml \
  --resource tests/require-labels/resources.yaml
```

### Key Flags

| Flag | Purpose |
|---|---|
| `--resource` | Path to resource YAML file(s) |
| `--policy-report` | Output results as a PolicyReport resource |
| `--cluster` | Fetch resources from a live cluster instead of files |
| `--namespace` | Set the namespace for namespaced resources |
| `-o` / `--output` | Output format (`json`, `yaml`, `table`) |

---

## 3. `kyverno test` -- Run Structured Test Suites

### What You Need to Know

`kyverno test` runs structured test suites that define expected outcomes. This is the primary way to test policies in CI/CD.

### Test File Format

A test suite is a directory containing:
1. A `kyverno-test.yaml` file (the test definition)
2. Resource files referenced by the test
3. Optionally, patched resource files (for mutation tests)

### Test Definition Structure

From `kyverno/tests/require-labels/kyverno-test.yaml`:

```yaml
apiVersion: cli.kyverno.io/v1alpha1
kind: Test
metadata:
  name: require-labels-test
policies:
  - ../../policies/require-labels.yaml       # Path to the policy
resources:
  - resources.yaml                           # Path to test resources
results:
  - policy: require-labels                   # Policy name
    rule: check-team-label                   # Rule name
    resources:
      - good-pod                             # Resource name
    kind: Pod
    result: pass                             # Expected outcome
  - policy: require-labels
    rule: check-team-label
    resources:
      - bad-pod
    kind: Pod
    result: fail                             # Expected outcome
```

### Hands-On: Run All Tests

```bash
cd kyverno

# Test the require-labels policy
kyverno test tests/require-labels/

# Test the disallow-latest-tag policy
kyverno test tests/disallow-latest-tag/

# Test the add-default-labels mutation policy
kyverno test tests/add-default-labels/

# Test the require-requests-limits policy
kyverno test tests/require-requests-limits/
```

### Expected Results for Each Test

**require-labels:**
| Resource | Rule | Expected |
|---|---|---|
| `good-pod` (has `team: backend`) | `check-team-label` | pass |
| `bad-pod` (no `team` label) | `check-team-label` | fail |

**disallow-latest-tag:**
| Resource | Rule | Expected |
|---|---|---|
| `tagged-pod` (`nginx:1.27`) | `require-image-tag` | pass |
| `tagged-pod` (`nginx:1.27`) | `validate-image-tag` | pass |
| `latest-pod` (`nginx:latest`) | `require-image-tag` | pass |
| `latest-pod` (`nginx:latest`) | `validate-image-tag` | fail |
| `no-tag-pod` (`nginx`) | `require-image-tag` | fail |
| `no-tag-pod` (`nginx`) | `validate-image-tag` | pass |

**add-default-labels (mutation):**
| Resource | Rule | Expected |
|---|---|---|
| `unlabeled-pod` | `add-labels` | pass (labels added) |
| `already-labeled-pod` | `add-labels` | skip (labels already present) |

**require-requests-limits:**
| Resource | Rule | Expected |
|---|---|---|
| `resourced-pod` (has requests/limits) | `validate-resources` | pass |
| `bare-pod` (no resources) | `validate-resources` | fail |

### Testing Mutations

Mutation tests verify that Kyverno correctly modifies resources. They use `patchedResources` to compare the actual output against an expected file.

From `kyverno/tests/add-default-labels/kyverno-test.yaml`:

```yaml
results:
  - policy: add-default-labels
    rule: add-labels
    resources:
      - unlabeled-pod
    kind: Pod
    patchedResources: patched-unlabeled-pod.yaml   # Expected output file
    result: pass
```

The `patched-unlabeled-pod.yaml` file shows the expected state after mutation:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: unlabeled-pod
  labels:
    app: nginx
    managed-by: kyverno        # Added by mutation
    environment: dev           # Added by mutation
spec:
  containers:
    - name: nginx
      image: nginx:1.27
```

### Test Result Values

| Result | Meaning |
|---|---|
| `pass` | Resource complies with the policy (validation passes, or mutation is applied) |
| `fail` | Resource violates the policy (validation fails) |
| `skip` | Rule doesn't apply to this resource (e.g., conditional anchor prevents mutation) |
| `warn` | Policy reports a warning but doesn't block |
| `error` | An error occurred during policy evaluation |

---

## 4. `kyverno jp` -- Evaluate JMESPath Expressions

### What You Need to Know

Kyverno uses **JMESPath** (JSON Matching Expression paths) for accessing and transforming data within policies. The `kyverno jp` command lets you test JMESPath expressions interactively.

### What is JMESPath?

JMESPath is a query language for JSON. Kyverno uses it for:
- Accessing fields in resource manifests
- Writing preconditions
- Transforming data in variables
- Conditional logic in policies

### Interactive Mode

```bash
# Start the interactive JMESPath evaluator
kyverno jp query
```

This opens an interactive shell where you can test expressions against JSON input.

### Command-Line Mode

```bash
# Evaluate a JMESPath expression against a JSON file
kyverno jp query -i pod.json "spec.containers[0].image"

# Parse a YAML resource and query it
kyverno jp query -i pod.yaml "metadata.labels"
```

### Common JMESPath Expressions Used in Kyverno

| Expression | Returns |
|---|---|
| `request.object.metadata.name` | The resource name |
| `request.object.metadata.labels.team` | Value of the `team` label |
| `request.object.spec.containers[].image` | Array of all container images |
| `request.object.metadata.namespace` | The resource namespace |
| `request.operation` | The operation type: `CREATE`, `UPDATE`, `DELETE` |
| `length(request.object.spec.containers)` | Number of containers |

### Kyverno JMESPath Functions

Kyverno extends standard JMESPath with additional functions:

| Function | Purpose | Example |
|---|---|---|
| `compare()` | Compare two strings | `compare('a', 'b')` |
| `contains()` | Check if string/array contains a value | `contains(spec.containers[].image, 'nginx')` |
| `regex_match()` | Regex matching | `regex_match('^nginx:.*', image)` |
| `split()` | Split a string | `split('nginx:1.27', ':')` |
| `time_since()` | Time since a timestamp | `time_since('', metadata.creationTimestamp, '')` |
| `label_match()` | Match labels against a selector | `label_match(metadata.labels, ...)` |

### Hands-On: Test JMESPath Expressions

```bash
# Create a test JSON file
cat > /tmp/pod.json << 'EOF'
{
  "apiVersion": "v1",
  "kind": "Pod",
  "metadata": {
    "name": "test-pod",
    "labels": {
      "app": "nginx",
      "team": "backend"
    }
  },
  "spec": {
    "containers": [
      {
        "name": "nginx",
        "image": "nginx:1.27"
      },
      {
        "name": "sidecar",
        "image": "envoy:v1.28"
      }
    ]
  }
}
EOF

# Query various fields
kyverno jp query -i /tmp/pod.json "metadata.name"
kyverno jp query -i /tmp/pod.json "metadata.labels"
kyverno jp query -i /tmp/pod.json "spec.containers[].image"
kyverno jp query -i /tmp/pod.json "spec.containers[?name=='nginx'].image"
kyverno jp query -i /tmp/pod.json "length(spec.containers)"
```

---

## Exercises

1. **Run all test suites**: Execute every test suite in the `kyverno/tests/` directory and verify they all pass:
   ```bash
   kyverno test tests/require-labels/
   kyverno test tests/add-default-labels/
   kyverno test tests/disallow-latest-tag/
   kyverno test tests/require-requests-limits/
   ```

2. **Apply with policy report**: Generate a policy report for the require-requests-limits policy:
   ```bash
   kyverno apply policies/require-requests-limits.yaml \
     --resource tests/require-requests-limits/resources.yaml \
     --policy-report
   ```
   Examine the output and identify which resources passed and failed.

3. **Write a new test**: Create a test suite for the `generate-networkpolicy.yaml` policy. Create a `tests/generate-networkpolicy/` directory with `kyverno-test.yaml` and `resources.yaml` files.

4. **JMESPath practice**: Use `kyverno jp query` to:
   - Extract all container image names from a Pod manifest
   - Check if a specific label exists
   - Count the number of containers in a Pod

5. **CI/CD simulation**: Write a shell script that runs all `kyverno test` commands and exits with a non-zero status if any test fails. This simulates a CI pipeline gate.

6. **Test a mutation**: Examine the `tests/add-default-labels/` test suite. Understand how `patchedResources` works by comparing `resources.yaml` with `patched-unlabeled-pod.yaml`.
