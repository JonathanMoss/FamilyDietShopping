#!/usr/bin/env bash
set -euo pipefail
docker build -f Dockerfile.e2e -t family-diet-e2e .
docker run --rm --ipc=host family-diet-e2e
