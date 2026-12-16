#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${ROOT_DIR}"

FILES=$(git ls-files --cached --others --exclude-standard)

PROHIBITED_FILES=$(echo "${FILES}" | grep -E '(^package-lock\.json$|^\.env$|^\.env\.[^e]|\.pem$|\.key$|\.p12$|credentials.*\.json$|service-account.*\.json$)' || true)
if [[ -n "${PROHIBITED_FILES}" ]]; then
  echo "ERROR: Prohibited secret files are present in workspace:" >&2
  echo "${PROHIBITED_FILES}" >&2
  exit 1
fi

# Scan tracked and untracked (non-ignored) files for common secret patterns.
PATTERN='(BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY|AKIA[0-9A-Z]{16}|eyJhbGciOi[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)'
MATCHES=$(echo "${FILES}" | grep -v 'infrastructure/scripts/check-secrets.sh' | xargs -r grep -En "${PATTERN}" || true)
if [[ -n "${MATCHES}" ]]; then
  echo "ERROR: Potential hardcoded secret or JWT detected:" >&2
  echo "${MATCHES}" >&2
  exit 1
fi

echo "OK: No prohibited secret files or hardcoded secret patterns detected."
