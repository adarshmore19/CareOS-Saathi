"""Infrastructure configuration validation tests (Docker Compose, env, Supabase)."""

import tomllib
from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parents[3]


def test_env_example_documents_required_variables_and_protects_secrets() -> None:
    """Verify .env.example defines required vars and keeps backend secrets out of NEXT_PUBLIC_*."""
    env_file = REPO_ROOT / ".env.example"
    assert env_file.is_file()

    keys: dict[str, str] = {}
    for raw_line in env_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        keys[key.strip()] = val.strip()

    required = {
        "APP_ENV",
        "API_PORT",
        "CORS_ORIGINS",
        "DATABASE_URL",
        "SUPABASE_URL",
        "SUPABASE_ANON_KEY",
        "SUPABASE_SERVICE_ROLE_KEY",
        "SUPABASE_JWT_SECRET",
        "JWT_ALGORITHM",
        "JWT_AUDIENCE",
        "REDIS_URL",
        "NEXT_PUBLIC_API_URL",
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    }
    missing = required - set(keys)
    assert not missing, f"Missing keys in .env.example: {sorted(missing)}"

    for key in keys:
        if key.startswith("NEXT_PUBLIC_"):
            assert "SERVICE_ROLE" not in key
            assert "JWT_SECRET" not in key


def test_docker_compose_defines_expected_services_without_duplicate_postgres() -> None:
    """Verify docker-compose.yml runs redis, api, and web without duplicating PostgreSQL."""
    compose_path = REPO_ROOT / "docker-compose.yml"
    assert compose_path.is_file()

    compose = yaml.safe_load(compose_path.read_text(encoding="utf-8"))
    services = compose["services"]

    assert set(services.keys()) == {"redis", "api", "web"}
    assert "healthcheck" in services["redis"]
    assert "healthcheck" in services["api"]
    assert services["api"]["depends_on"]["redis"]["condition"] == "service_healthy"
    assert services["web"]["depends_on"]["api"]["condition"] == "service_healthy"


def test_supabase_config_toml_is_valid() -> None:
    """Verify supabase/config.toml parses cleanly and configures local Auth, DB, and Storage."""
    config_path = REPO_ROOT / "supabase" / "config.toml"
    assert config_path.is_file()

    parsed = tomllib.loads(config_path.read_text(encoding="utf-8"))
    assert parsed["project_id"] == "careos-saathi"
    assert parsed["api"]["port"] == 54321
    assert parsed["db"]["port"] == 54322
    assert parsed["auth"]["enabled"] is True
    assert parsed["storage"]["enabled"] is True
