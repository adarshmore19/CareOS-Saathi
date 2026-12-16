.PHONY: help setup dev-api dev-web test test-api test-web lint format-check \
	supabase-start supabase-stop supabase-status docker-up docker-down docker-config \
	validate-env check-secrets migrate-status

help: ## Show available targets
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-18s %s\n", $$1, $$2}'

setup: ## Install frontend and backend dependencies
	pnpm install
	cd services/api && uv sync --all-extras

dev-api: ## Run FastAPI backend locally with reload
	cd services/api && uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

dev-web: ## Run Next.js frontend locally
	pnpm --filter @careos-saathi/web dev

test: test-api test-web ## Run backend and frontend unit tests

test-api: ## Run FastAPI pytest suite
	cd services/api && uv run pytest

test-web: ## Run Next.js Vitest suite
	pnpm --filter @careos-saathi/web test

lint: ## Run Ruff, ESLint, TypeScript, and Prettier checks
	cd services/api && uv run ruff check . && uv run ruff format --check .
	pnpm --filter @careos-saathi/web typecheck
	pnpm --filter @careos-saathi/web lint
	pnpm format:check

format-check: ## Check formatting with Prettier
	pnpm format:check

supabase-start: ## Start local Supabase stack via Supabase CLI
	npx supabase start

supabase-stop: ## Stop local Supabase stack
	npx supabase stop

supabase-status: ## Show local Supabase endpoints and keys
	npx supabase status

docker-up: ## Start Redis, API, and Web containers via Docker Compose
	docker compose up --build -d

docker-down: ## Stop Docker Compose services
	docker compose down

docker-config: ## Validate Docker Compose configuration
	docker compose config -q

validate-env: ## Validate .env.example and environment variables
	./infrastructure/scripts/validate-env.sh

check-secrets: ## Scan repository for prohibited secret files or patterns
	./infrastructure/scripts/check-secrets.sh

migrate-status: ## Show current Alembic migration status
	cd services/api && uv run alembic current

