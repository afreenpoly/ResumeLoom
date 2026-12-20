import json
import os
import resource
import subprocess
import time
import unittest
from io import BytesIO
from unittest.mock import AsyncMock, patch

import httpx
from fastapi.testclient import TestClient
from pypdf import PdfReader

from api.main import app

client = TestClient(app)


def fixture(count):
    def part(i):
        return dict(
            id=str(i),
            name="Client " + str(i),
            role="Developer",
            tools="React, SQL",
            bullets=[
                dict(
                    id=str(i),
                    text="Built accessible navigation for the office and reduced duplicate entries by 25%.",
                    manual=False,
                    evidence="",
                    locked=False,
                )
            ],
        )

    def entry(i):
        return dict(
            **part(i),
            section="Professional Experience",
            location="Chennai",
            start="2023",
            end="Present",
            url="",
            note="",
            hidden=False,
            locked=False,
            assignments=[],
        )

    entries = [entry(i) for i in range(count)]
    entries[0].update(
        name="A & B $50 #1",
        assignments=[part(99), part(98)],
        url="https://example.org/" + ("link_" * 35) + "?a=1&b=two#section",
    )
    entries.append(
        dict(
            entry(90),
            name="Languages",
            section="Skills",
            tools="",
            role="Java, Python, C++",
            bullets=[],
        )
    )
    return dict(
        name="René Cole",
        headline="Engineer",
        email="alex@example.org",
        phone="+1 415 555 0122",
        links="Portfolio | https://example.org/",
        location="Delhi",
        summary="Research & development with 100% focus on quality.",
        entries=entries,
    )


class TestAPI(unittest.TestCase):
    def test_compile(self):
        for entries, pages in [(1, 1), (14, 2), (38, 3)]:
            start = time.monotonic()
            r = client.post("/compile", json=fixture(entries))
            print(
                "entries",
                entries,
                "seconds",
                round(time.monotonic() - start, 2),
                "max child KiB",
                resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss,
                "status",
                r.status_code,
                "pages",
                r.headers.get("X-Pages"),
                flush=True,
            )
            if pages > 2:
                self.assertEqual(r.status_code, 422)
                self.assertIn("pages", r.json()["detail"])
            else:
                self.assertEqual(
                    r.status_code, 200, r.text[:120] if not r.is_success else ""
                )
                self.assertEqual(int(r.headers["X-Pages"]), pages)
                self.assertTrue(all(json.loads(r.headers["X-Checks"]).values()))
                text = subprocess.check_output(
                    ["pdftotext", "-raw", "-", "-"], input=r.content
                ).decode()
                self.assertIn("René".lower(), " ".join(text.lower().split()))
                self.assertLess(text.index("Client 99"), text.index("Client 98"))
                self.assertLess(text.index("Languages"), text.index("Java, Python"))
                links = [
                    a.get_object()["/A"]["/URI"]
                    for a in PdfReader(BytesIO(r.content)).pages[0]["/Annots"]
                ]
                self.assertIn(fixture(entries)["entries"][0]["url"], links)

    def test_contract(self):
        self.assertEqual(
            client.post("/compile", json={"source": "plain"}).status_code, 422
        )
        self.assertEqual(
            client.post(
                "/compile",
                json=fixture(1),
                headers={"Origin": "https://invalid.example"},
            ).status_code,
            403,
        )
        p = fixture(1)
        p["summary"] = "x" * 380
        self.assertEqual(client.post("/compile", json=p).status_code, 422)
        self.assertTrue(client.get("/health").json()["ok"])

    def test_provider(self):
        payload = dict(
            provider="OpenAI",
            mode="Rewrite",
            content="Built a tool.",
            instructions="",
            reply="",
            source="line-1",
        )
        headers = {"Authorization": "Bearer fictional-key-for-test"}
        with patch.dict(os.environ, {"PROVIDERS": ""}):
            self.assertEqual(
                client.post("/enhance", json=payload, headers=headers).status_code, 403
            )
        with patch.dict(
            os.environ,
            {"PROVIDERS": "OpenAI,Gemini", "GEMINI_MANAGED_PAID_ONLY": "true"},
        ):
            self.assertEqual(client.post("/enhance", json=payload).status_code, 401)
            for status in [401, 429, 200]:
                with patch(
                    "httpx.AsyncClient.post",
                    new=AsyncMock(
                        return_value=httpx.Response(
                            status,
                            request=httpx.Request("POST", "https://example.com"),
                            json={},
                        )
                    ),
                ):
                    r = client.post("/enhance", json=payload, headers=headers)
                    self.assertEqual(r.status_code, 502 if status == 200 else status)
                    self.assertNotIn("fictional-key", r.text)
            for provider in ["OpenAI", "Gemini"]:
                payload["provider"] = provider
                answer = json.dumps({"source": "line-1", "text": "Built a tool."})
                value = (
                    {"choices": [{"message": {"content": answer}}]}
                    if provider == "OpenAI"
                    else {"candidates": [{"content": {"parts": [{"text": answer}]}}]}
                )
                with patch(
                    "httpx.AsyncClient.post",
                    new=AsyncMock(
                        return_value=httpx.Response(
                            200,
                            request=httpx.Request("POST", "https://example.com"),
                            json=value,
                        )
                    ),
                ):
                    self.assertEqual(
                        client.post("/enhance", json=payload, headers=headers).json()[
                            "text"
                        ],
                        "Built a tool.",
                    )
            payload["content"] = "alex@example.org"
            self.assertEqual(
                client.post("/enhance", json=payload, headers=headers).status_code, 422
            )


if __name__ == "__main__":
    unittest.main()
