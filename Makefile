.PHONY: help setup dev dev-api dev-web test test-api test-web lint build format-check \
	db-check db-upgrade db-current supabase-link supabase-db-push \
	supabase-start supabase-stop supabase-status docker-up docker-down docker-config \
	validate-env check-secrets

help: ## Show available native hybrid development and verification commands
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-20s %s\n", $$1, $$2}'

setup: ## Install frontend and backend dependencies natively
	pnpm install
	cd services/api && uv sync --all-extras

dev: ## Start native FastAPI and Next.js development servers without Docker
	@bash -c 'trap "kill 0" EXIT; (cd services/api && uv run uvicorn app.main:app --reload --reload-dir app --host 127.0.0.1 --port 8000) & (pnpm --filter @careos-saathi/web dev) & wait'

dev-api: ## Run FastAPI backend natively with reload
	cd services/api && uv run uvicorn app.main:app --reload --reload-dir app --host 127.0.0.1 --port 8000

dev-web: ## Run Next.js frontend natively
	pnpm --filter @careos-saathi/web dev

test: test-api test-web ## Run backend and frontend unit/integration suites

test-api: ## Run FastAPI pytest suite
	cd services/api && uv run pytest -v

test-web: ## Run Next.js Vitest suite
	pnpm --filter @careos-saathi/web test

lint: ## Run Ruff, TypeScript, ESLint, and Prettier checks
	cd services/api && uv run ruff check . && uv run ruff format --check .
	pnpm --filter @careos-saathi/shared-types typecheck
	pnpm --filter @careos-saathi/web typecheck
	pnpm --filter @careos-saathi/web lint
	pnpm format:check

build: ## Build production Next.js bundle and verify shared types
	pnpm --filter @careos-saathi/shared-types typecheck
	pnpm --filter @careos-saathi/web build

format-check: ## Check formatting with Prettier
	pnpm format:check

db-check: ## Verify hosted PostgreSQL connectivity, Alembic revision, RLS, and Storage bucket
	cd services/api && uv run python ../../infrastructure/scripts/db-verify.py

db-upgrade: ## Apply Alembic schema migrations explicitly to configured DATABASE_URL
	cd services/api && uv run alembic upgrade head

db-current: ## Show current Alembic migration revision on configured DATABASE_URL
	cd services/api && uv run alembic current

supabase-link: ## Link workspace to hosted Supabase project (set SUPABASE_PROJECT_REF)
	@test -n "$(SUPABASE_PROJECT_REF)" || (echo "Set SUPABASE_PROJECT_REF=<project-ref>" && exit 1)
	npx supabase link --project-ref "$(SUPABASE_PROJECT_REF)"

supabase-db-push: ## Push supabase/migrations/ SQL policies and Storage config (non-destructive)
	npx supabase db push

validate-env: ## Validate .env.example required, optional, and test-only variables
	./infrastructure/scripts/validate-env.sh

check-secrets: ## Scan repository for prohibited secret files or patterns
	./infrastructure/scripts/check-secrets.sh

seed-schemes: ## Seed/verify public Maharashtra and Central welfare schemes catalog
	cd services/api && uv run python scripts/seed_demo.py --schemes-only

seed-demo: ## Seed synthetic development demo data (refuses APP_ENV=production)
	cd services/api && uv run python scripts/seed_demo.py --confirm-dev-seed

# --- Optional Containerized / Local Supabase Stack Commands (Not Required for Native Dev) ---

supabase-start: ## Optional: start local Docker-backed Supabase CLI stack
	npx supabase start

supabase-stop: ## Optional: stop local Supabase CLI stack
	npx supabase stop

supabase-status: ## Optional: show local Supabase endpoints and keys
	npx supabase status

docker-up: ## Optional: start containers via Docker Compose
	docker compose up --build -d

docker-down: ## Optional: stop Docker Compose services
	docker compose down

docker-config: ## Optional: validate Docker Compose YAML configuration
	docker compose config -q
