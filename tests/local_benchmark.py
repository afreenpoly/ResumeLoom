"""Measure startup, simultaneous requests and aggregate process RSS without storing candidate data."""

import concurrent.futures
import os
import subprocess
import sys
import time

import httpx
import psutil
from test_api import fixture

url = "http://127.0.0.1:8096"
start = time.monotonic()
server = subprocess.Popen(
    [
        sys.executable,
        "-m",
        "uvicorn",
        "api.main:app",
        "--port",
        "8096",
        "--no-access-log",
    ],
    env={**os.environ, "PROVIDERS": ""},
)
try:
    parent = psutil.Process(server.pid)
    with httpx.Client(base_url=url, trust_env=False, timeout=30) as c:
        for _ in range(150):
            try:
                if c.get("/health").status_code == 200:
                    break
            except httpx.ConnectError:
                time.sleep(0.1)
        else:
            raise RuntimeError("Health check failed")
        ready = time.monotonic()
        peak = 0
        with concurrent.futures.ThreadPoolExecutor() as pool:
            jobs = [pool.submit(c.post, "/compile", json=fixture(14)) for _ in range(2)]
            while not all(j.done() for j in jobs):
                rss = 0
                for p in [parent, *parent.children(recursive=True)]:
                    try:
                        rss += p.memory_info().rss
                    except psutil.NoSuchProcess:
                        pass
                peak = max(rss, peak)
                time.sleep(0.03)
            statuses = sorted(j.result().status_code for j in jobs)
            print(
                f"Health {ready - start:.2f}s, requests {time.monotonic() - ready:.2f}s, peak summed RSS {peak / 2**20:.1f} MiB, statuses {statuses}"
            )
            assert statuses == [200, 429]
finally:
    server.terminate()
    server.wait(timeout=5)
