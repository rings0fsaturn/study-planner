---
name: docker-runtime
description: Use the docker-app lifecycle launcher and safe Docker Compose practices for the containerized full stack.
---

# Docker Runtime

Use `./docker-app` from the repository root for all containerized full-stack
lifecycle work: `start`, `stop`, `restart`, `status`, `logs`, and `config`.
The launcher resolves the env file (`--env-file PATH`, else `apps/app/.env.local`,
else `.env`) and delegates to `docker compose`.
`docker compose` remains available as the lower-level fallback.

Inspect `docker info`, `docker compose version`, and `./docker-app status` before
restarting or stopping containers.
Do not stop containers or kill port listeners until the owning process has been
identified.
The lifecycle manager `./full-app` owns the local development processes and the
two Compose dependencies they need: the GPU sidecar (:8200) and the Piston
sandbox (:2000).
It starts, stops, restarts, and reports those containers through the same
commands as the processes, so a plain `./full-app start full` yields a complete
working stack.
`./docker-app` remains the container-native path for the full product stack
(web + intelligence + ingestion-worker) and is not replaced by `./full-app`.

If a published port is unreachable, verify the service inside the container
(`docker compose exec -T intelligence ...`) before changing application code.

## When the docker client is absent from WSL

Some sessions run without WSL integration, so `docker` is not on `PATH` in this
distro and `/var/run/docker.sock` does not exist.
Docker Desktop is still reachable through its Windows client at
`/mnt/c/Program Files/Docker/Docker/resources/bin/docker.exe`.
Invoke that binary directly for `compose up`, `ps`, `logs`, and `images`, and do
not read the missing Linux client as a broken stack or as a reason to skip
containerized verification.
Published container ports are reachable from this distro on `127.0.0.1`, so a
host-run service keeps using `http://localhost:<port>` URLs (see [`54-gpu-inference-sidecar.agents.md`](54-gpu-inference-sidecar.agents.md) for the sidecar on
`:8200` and the Piston sandbox on `:2000` both behave this way).

Use public registries for all base images by default.
Keep corporate mirrors or private CA bundles as operator-local overrides: never
commit them, bake them into an image layer, or make disabled TLS verification the
default.
Override build args such as `PYTHON_IMAGE` and `UV_IMAGE` in the shell only.

Do not commit credentials.
The compose env file holds `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and the
optional HS256-only `SUPABASE_JWT_SECRET`; `.dockerignore` keeps `.env*` out of
image layers.

Verify the image build, container health, web endpoints (`/`, `/study/sign-in`),
service `/health`, the `/api/v1/` proxy, and host port access after container
changes.
