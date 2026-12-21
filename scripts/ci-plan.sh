#!/usr/bin/env bash
# Decides what the macOS job has to build, so macOS minutes are spent only on what changed.
# Inputs (env): BASE = commit to diff against, ONLY = single app name from a manual run.
# Outputs (GITHUB_OUTPUT): apps (space separated), kit, template, any.
set -euo pipefail

all_apps() {
  find apps -mindepth 1 -maxdepth 1 -type d -exec basename {} \; | sort | tr '\n' ' '
}

apps=""
kit=false
template=false

if [ -n "${ONLY:-}" ]; then
  if [ ! -d "apps/$ONLY" ]; then
    echo "No such app: apps/$ONLY" >&2
    exit 1
  fi
  apps="$ONLY"
elif [ -z "${BASE:-}" ] || [[ "$BASE" =~ ^0+$ ]] || ! git cat-file -e "$BASE^{commit}" 2>/dev/null; then
  apps="$(all_apps)"
  kit=true
  template=true
else
  changed="$(git diff --name-only "$BASE" HEAD)"
  if echo "$changed" | grep -qE '^(Packages/|\.github/workflows/ci\.yml|scripts/ci-)'; then
    apps="$(all_apps)"
    kit=true
    template=true
  else
    if echo "$changed" | grep -qE '^(templates/|scripts/new-app\.mjs|factory\.config\.json)'; then
      template=true
    fi
    for app in $(echo "$changed" | sed -n 's#^apps/\([^/]*\)/.*#\1#p' | sort -u); do
      if [ -d "apps/$app" ]; then
        apps="$apps$app "
      fi
    done
  fi
fi

apps="$(echo "$apps" | xargs)"
any=false
if [ -n "$apps" ] || [ "$kit" = true ] || [ "$template" = true ]; then
  any=true
fi

echo "apps=[$apps] kit=$kit template=$template any=$any"
{
  echo "apps=$apps"
  echo "kit=$kit"
  echo "template=$template"
  echo "any=$any"
} >> "${GITHUB_OUTPUT:-/dev/stdout}"
