"""Run with the built preview on 4173."""

import io
import os
import zipfile

from playwright.sync_api import expect, sync_playwright
from reportlab.pdfgen.canvas import Canvas


def fixture(ext):
    out = io.BytesIO()
    lines = [
        "Alex Nguyen",
        "Engineer",
        "Professional Experience",
        "Pineworks",
        "Consultant | Jan 2020 - Present",
        "Client: Atlas | UI Engineer | React",
        "- Built a React app.",
        "Client: Cedar | QA Analyst | SQL",
        "- Tested forms.",
    ]
    if ext == "docx":
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr(
                "word/document.xml",
                '<w:document xmlns:w="test"><w:body>'
                + "".join(
                    "<w:p><w:r><w:t>" + line + "</w:t></w:r></w:p>" for line in lines
                )
                + "</w:body></w:document>",
            )
    else:
        pdf = Canvas(out)
        if ext == "pdf":
            for i, line in enumerate(lines):
                pdf.drawString(55, 785 - 22 * i, line)
            pdf.showPage()
            pdf.drawString(55, 780, "Education")
            pdf.drawString(55, 750, "Fictional College")
        else:
            pdf.rect(50, 50, 70, 80)
        pdf.save()
    return out.getvalue()


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM"), args=["--no-sandbox"]
    )
    page = browser.new_page(
        viewport={"width": 1366, "height": 850}, reduced_motion="reduce"
    )
    page.set_default_timeout(6500)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    page.on(
        "request",
        lambda r: (
            errors.append(r.url) if "supabase" in r.url or "/enhance" in r.url else None
        ),
    )

    def btn(name):
        return page.get_by_role("button", name=name, exact=True)

    def click(name):
        btn(name).first.click()

    def label(name):
        return page.get_by_label(name, exact=True)

    def title(name):
        page.get_by_title(name, exact=True).first.click()

    def text(name):
        return page.get_by_text(name, exact=True).first

    def saved():
        expect(text("Saved locally")).to_be_visible()

    page.goto("http://127.0.0.1:4173/")
    try:
        click("Start from scratch")
        label("Full name").fill("Ava Ellis")
        label("Email").fill("ava@example.org")
        page.get_by_role("combobox", name="New section or entry").select_option(
            "Education"
        )
        click("Add entry")
        label("Institution").fill("Oak College")
        label("Qualification").fill("BSc")
        page.get_by_role("combobox", name="New section or entry").select_option(
            "Projects / Open-Source"
        )
        click("Add entry")
        label("Title").fill("Library Portal")
        btn("Add bullet").last.click()
        label("Bullet 1").fill("Built a React website for a student library")
        click("Done")
        label("Job description").fill(
            "Frontend Engineer at Cedar\nRequired: React or Angular\nPreferred: TypeScript"
        )
        click("Review job")
        skill = btn("TypeScript")
        skill.hover()
        assert skill.evaluate("(el) => getComputedStyle(el).color !== getComputedStyle(el).backgroundColor")
        click("Continue to experience")
        click("Generate three resumes")
        expect(text("Role fit")).to_be_visible()
        click("Show all (2)")
        page.locator(".criterion").filter(has_text="React or Angular").click()
        expect(page.locator("article mark").first).to_have_text("React")
        title("Version history")
        click("Save checkpoint")
        click("Close")
        click("Edit")
        label("Headline").fill("Frontend Developer")
        saved()
        page.reload()
        expect(text("Frontend Developer")).to_be_visible()
        title("Version history")
        page.locator("summary").filter(has_text="Saved draft").first.click()
        click("Restore checkpoint")
        expect(text("Frontend Developer")).not_to_be_visible()
        print(
            "PASS guest profile, alternatives, highlight, three drafts, reload and restore",
            flush=True,
        )
        click("Review")
        click("Reject")
        title("Undo")
        click("Accept edit")
        title("Undo")
        click("Lock")
        click("Regenerate")
        click("Unlock")
        click("Compare")
        click("Education")
        click("Close")
        print("PASS reject, undo, accept, lock, regenerate, copy", flush=True)
        click("Export")
        with page.expect_download() as f:
            click("Download .tex")
        assert "Library Portal" in f.value.path().read_text()
        expect(btn("Download PDF")).to_be_visible(timeout=35000)
        expect(page.get_by_role("dialog").locator("canvas")).to_have_count(0)
        with page.expect_download() as f:
            click("Download PDF")
        assert f.value.path().read_bytes().startswith(b"%PDF-")
        click("Close")
        click("Edit")
        label("Headline").fill("Updated")
        click("Export")
        expect(btn("Download PDF")).to_be_visible(timeout=15000)
        with page.expect_download() as changed:
            click("Download .tex")
        assert "Updated" in changed.value.path().read_text()
        page.context.set_offline(True)
        click("Close")
        label("Headline").fill("Offline changes")
        expect(text("Offline · Saved locally")).to_be_visible()
        page.context.set_offline(False)
        page.reload()
        expect(text("Offline changes")).to_be_visible()
        print(
            "PASS TeX, local PDF, compact export, refreshed export and offline save",
            flush=True,
        )
        title("New resume")
        click("Edit profile")
        click("Import resume")
        for ext in ["bad", "scan", "docx", "pdf"]:
            content = b"broken" if ext == "bad" else fixture(ext)
            page.locator("[role=dialog] input[type=file]").set_input_files(
                {
                    "name": "test." + ("docx" if ext == "docx" else "pdf"),
                    "mimeType": "application/octet-stream",
                    "buffer": content,
                }
            )
            if ext in ["bad", "scan"]:
                expect(page.get_by_role("alert")).to_contain_text(
                    "do not match" if ext == "bad" else "No readable", timeout=10000
                )
            else:
                expect(btn("Map text to fields")).to_be_enabled(timeout=15000)
                expect(text("Reviewed · save master")).to_be_visible(timeout=10000)
                expect(
                    page.locator(".editor summary").filter(has_text="Pineworks")
                ).to_have_count(1)
                if ext == "docx":
                    page.locator(".editor summary").filter(has_text="Pineworks").click()
                    expect(label("Client description")).to_have_count(2)
                else:
                    expect(
                        page.locator(".editor summary").filter(
                            has_text="Fictional College"
                        )
                    ).to_have_count(1)
        label("Full name").fill("Alex N.")
        click("Reviewed · save master")
        expect(text("Alex N.")).to_be_visible()
        print(
            "PASS malformed and scan fallback, DOCX assignments, two-page PDF correction",
            flush=True,
        )
        click("Create a general resume")
        expect(text("Job match")).not_to_be_visible()
        for w in [1366, 820, 390, 320]:
            page.set_viewport_size({"width": w, "height": 844})
            for mode in ["Dark mode", "Light mode"]:
                title(mode)
                assert page.evaluate(
                    "document.documentElement.scrollWidth<=innerWidth"
                ), w
                if w < 761:
                    click("Resume")
                    expect(page.locator("article")).to_be_visible()
                    click("Review")
                title("Settings")
                page.keyboard.press("Escape")
                expect(page.get_by_role("dialog")).to_have_count(0)
        print(
            "PASS general resume, themes, phone, tablet, desktop, keyboard Escape",
            flush=True,
        )
        assert not errors, errors
    except Exception:
        print(page.locator("body").inner_text()[-1250:], errors)
        page.screenshot(path="/tmp/failed.png")
        raise
    finally:
        browser.close()
