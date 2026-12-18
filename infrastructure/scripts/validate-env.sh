#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_EXAMPLE="${ROOT_DIR}/.env.example"

if [[ ! -f "${ENV_EXAMPLE}" ]]; then
  echo "ERROR: Missing ${ENV_EXAMPLE}" >&2
  exit 1
fi

REQUIRED_VARS=(
  "APP_ENV"
  "APP_BASE_URL"
  "API_PORT"
  "CORS_ORIGINS"
  "DATABASE_URL"
  "SUPABASE_URL"
  "SUPABASE_ANON_KEY"
  "SUPABASE_SERVICE_ROLE_KEY"
  "SUPABASE_JWT_SECRET"
  "JWT_ALGORITHM"
  "JWT_AUDIENCE"
  "REDIS_URL"
  "EMAIL_PROVIDER"
  "EMAIL_FROM_ADDRESS"
  "NEXT_PUBLIC_API_URL"
  "NEXT_PUBLIC_SUPABASE_URL"
  "NEXT_PUBLIC_SUPABASE_ANON_KEY"
)

OPTIONAL_VARS=(
  "SUPABASE_JWKS_URL"
  "DB_STATEMENT_CACHE_SIZE"
  "SMTP_HOST"
)

TEST_ONLY_VARS=(
  "TEST_RLS_DATABASE_URL"
)

for var_name in "${REQUIRED_VARS[@]}"; do
  if ! grep -Eq "^${var_name}=" "${ENV_EXAMPLE}"; then
    echo "ERROR: Required variable ${var_name} is missing from .env.example" >&2
    exit 1
  fi
done

for var_name in "${OPTIONAL_VARS[@]}" "${TEST_ONLY_VARS[@]}"; do
  if ! grep -Eq "^${var_name}=" "${ENV_EXAMPLE}"; then
    echo "ERROR: Documented optional/test variable ${var_name} is missing from .env.example" >&2
    exit 1
  fi
done

if grep -Eq "^NEXT_PUBLIC_.*(SERVICE_ROLE|JWT_SECRET|DATABASE_URL|SMTP_PASSWORD)" "${ENV_EXAMPLE}"; then
  echo "ERROR: Sensitive backend secret exposed via NEXT_PUBLIC_ prefix in .env.example" >&2
  exit 1
fi

echo "OK: .env.example documents required, optional, and test-only hybrid variables safely."
