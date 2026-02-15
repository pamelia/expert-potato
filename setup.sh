#!/usr/bin/env bash
set -euo pipefail

CLUSTER_NAME="expert-potato"
KYVERNO_CHART_VERSION="3.7.0"   # Chart version (helm search repo kyverno/kyverno)
KYVERNO_APP_VERSION="v1.17.0"   # App version (for display only)

# --- Colors ---
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

info()  { echo -e "${GREEN}[INFO]${NC} $*"; }
warn()  { echo -e "${YELLOW}[WARN]${NC} $*"; }
error() { echo -e "${RED}[ERROR]${NC} $*"; }

# --- Prerequisite Checks ---
check_command() {
  if ! command -v "$1" &> /dev/null; then
    error "$1 is not installed."
    echo "  Install: $2"
    return 1
  fi
}

info "Checking prerequisites..."
MISSING=0

check_command docker   "https://docs.docker.com/engine/install/"           || MISSING=1
check_command kind     "https://kind.sigs.k8s.io/docs/user/quick-start/"  || MISSING=1
check_command kubectl  "https://kubernetes.io/docs/tasks/tools/"           || MISSING=1
check_command helm     "https://helm.sh/docs/intro/install/"               || MISSING=1
check_command brew     "https://brew.sh/"                                  || MISSING=1
check_command node     "https://nodejs.org/ (LTS recommended)"             || MISSING=1
check_command npx      "Comes with Node.js: https://nodejs.org/"           || MISSING=1

if [ "$MISSING" -eq 1 ]; then
  error "One or more required tools are missing. Please install them and re-run."
  exit 1
fi

info "All prerequisites found."

# --- Kind Cluster ---
if kind get clusters 2>/dev/null | grep -q "^${CLUSTER_NAME}$"; then
  info "Kind cluster '${CLUSTER_NAME}' already exists, skipping creation."
else
  info "Creating kind cluster '${CLUSTER_NAME}'..."
  kind create cluster --name "${CLUSTER_NAME}"
fi

info "Setting kubectl context to kind-${CLUSTER_NAME}..."
kubectl cluster-info --context "kind-${CLUSTER_NAME}"

# --- Kyverno (Helm) ---
info "Adding Kyverno Helm repo..."
helm repo add kyverno https://kyverno.github.io/kyverno/ || true
helm repo update

if helm list -n kyverno 2>/dev/null | grep -q kyverno; then
  info "Kyverno is already installed, skipping Helm install."
else
  info "Installing Kyverno ${KYVERNO_APP_VERSION} (chart ${KYVERNO_CHART_VERSION}) via Helm..."
  helm install kyverno kyverno/kyverno \
    -n kyverno \
    --create-namespace \
    --version "${KYVERNO_CHART_VERSION}"
fi

info "Waiting for Kyverno pods to be ready (this may take a couple of minutes)..."
kubectl wait --for=condition=Ready pods --all -n kyverno --timeout=300s

# --- Kyverno CLI (Homebrew) ---
if command -v kyverno &> /dev/null; then
  info "Kyverno CLI is already installed: $(kyverno version 2>/dev/null || echo 'unknown version')"
else
  info "Installing Kyverno CLI via Homebrew..."
  brew install kyverno
fi

# --- Yarn / Corepack ---
# Backstage requires Yarn. Modern Node (v25+) ships without corepack,
# so we ensure it's available and enabled.
if ! command -v corepack &> /dev/null; then
  info "Installing corepack..."
  npm install -g corepack
fi
info "Enabling corepack (provides yarn)..."
corepack enable

# --- Backstage ---
info ""
info "=== Backstage Setup ==="
info "This will scaffold a new Backstage app interactively."
info "When prompted for an app name, you can use: backstage"
info ""

read -rp "Scaffold a Backstage app now? [y/N] " REPLY
if [[ "$REPLY" =~ ^[Yy]$ ]]; then
  info "Running npx @backstage/create-app@latest ..."
  npx @backstage/create-app@latest
else
  warn "Skipping Backstage scaffolding."
  warn "You can create it later with: npx @backstage/create-app@latest"
fi

# --- Summary ---
echo ""
info "========================================"
info "  Setup Complete!"
info "========================================"
info ""
info "Kind cluster:  ${CLUSTER_NAME}"
info "Kyverno:       ${KYVERNO_APP_VERSION} (chart ${KYVERNO_CHART_VERSION}) installed in 'kyverno' namespace"
info "Kyverno CLI:   $(command -v kyverno || echo 'not found')"
info ""
info "Next steps:"
info "  1. Explore Kyverno policies:  ls kyverno/policies/"
info "  2. Apply a policy:            kubectl apply -f kyverno/policies/require-labels.yaml"
info "  3. Test with Kyverno CLI:     kyverno test kyverno/tests/require-labels/"
info "  4. Check policy reports:      kubectl get policyreport -A"
info "  5. Start Backstage:           cd <backstage-app> && yarn start"
info ""
