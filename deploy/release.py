"""Deploy a locally loaded image or roll back to a compatible release."""

import argparse
import http.client
import json
import os
from pathlib import Path
import re
import subprocess
import time
from urllib.parse import urlsplit


def smoke(url):
    base = urlsplit(url)
    if base.scheme == "https":
        client = http.client.HTTPSConnection
    elif base.scheme == "http" and base.hostname in {"localhost", "127.0.0.1"}:
        client = http.client.HTTPConnection
    else:
        raise ValueError("Use HTTPS or a local HTTP address")

    def get(path):
        connection = client(base.hostname, base.port, timeout=10)
        try:
            connection.request("GET", path)
            response = connection.getresponse()
            if response.status != 200:
                raise RuntimeError(f"{path} returned HTTP {response.status}")
            return response.read()
        finally:
            connection.close()

    get("/up")
    if json.loads(get("/api/ready")).get("ready") is not True:
        raise RuntimeError("Database is not ready")
    if not isinstance(json.loads(get("/api/products")).get("data"), list):
        raise RuntimeError("Expected a paginated product list")
    asset = re.search(rb'/build/assets/[a-zA-Z0-9_.-]+\.js', get("/"))
    if not asset or not get(asset.group().decode()).strip():
        raise RuntimeError("Missing storefront JavaScript")
    print("Storefront, database and asset checks passed")


def release(action, revision):
    if action not in {"deploy", "rollback"} or not re.fullmatch("[0-9a-f]{40}", revision):
        raise ValueError("Expected deploy or rollback and a full commit SHA")
    image = f"cust:{revision}"
    env = dict(os.environ, STORE_IMAGE=image)
    directory = Path(__file__).resolve().parent

    def compose(*args, capture=False):
        return subprocess.run(
            ["docker", "compose", "--env-file", ".env", "-f", "compose.yaml", *args],
            cwd=directory, env=env, check=True, text=True, stdout=subprocess.PIPE if capture else None,
        ).stdout

    subprocess.run(["docker", "image", "inspect", image], check=True, stdout=subprocess.DEVNULL)
    compose("config", "--quiet")
    if action == "deploy":
        compose("run", "--rm", "--no-deps", "web", "migrate", "--force")
    compose("up", "-d", "--wait", "--wait-timeout", "150")
    url = compose("exec", "-T", "web", "printenv", "APP_URL", capture=True).strip()
    # The proxy can start before its first TLS certificate is available.
    for attempt in range(12):
        try:
            smoke(url)
            return
        except (OSError, http.client.HTTPException, RuntimeError):
            if attempt == 11:
                raise
            time.sleep(5)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["deploy", "rollback", "smoke"])
    parser.add_argument("target", help="Full commit SHA, or a URL for smoke")
    args = parser.parse_args()
    if args.action == "smoke":
        smoke(args.target)
    else:
        release(args.action, args.target)
