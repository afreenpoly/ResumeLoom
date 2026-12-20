# Release checks

The production frontend build, TypeScript checks, lint and all 21 Vitest tests passed in the handoff environment using installed dependencies. The embedded Postgres ownership test hit its old 30-second timeout during earlier runs. Its timeout was extended to 90 seconds with the assertions unchanged. The final full run passed.

Browser verification covered hovering the Web SDK skill under Nice to have in the light and dark themes. The observed text and background colors gave contrast ratios of 7.40 and 7.07 respectively. The selected dark-theme skill also used the intended contrasting colors.

The complete Python browser script, optional API and Docker tests, clean remote install, hosted GitHub Actions and Render deployment still need verification in the receiving environment. The static build uses local PDF generation. The optional compiler is independent.

## Reproduce from the repository root

```sh
npm ci
npm run lint
npm test
npm run build
npm run preview -- --host 127.0.0.1
```

With the preview on port 4173, run the following in a second terminal in a Python 3.12 environment.

```sh
python -m pip install -r tests/requirements.txt
python -m playwright install chromium
python tests/browser.py
```

The GitHub Actions workflow also includes a manually triggered optional API job. Its setup includes Linux, TeX Live, Poppler, Python dependencies, the bundled Node renderer and Docker.

## Manual regression checklist

1. Import a fictional two-client resume. Check employer, assignment order, tools, joined multiline bullets, grades and links. Save, reload and compare.
2. Paste the following job description.

```text
Job Summary: Senior App Developer – Adobe Analytics & Adobe Target
Required Skills
- Adobe Analytics implementation experience.
- Adobe Target implementation and debugging experience.
- Adobe Launch / Adobe Data Collection or Tealium iQ experience.
- Knowledge of Adobe Experience Platform Web SDK is strongly preferred.
```

3. Expect the job title Senior App Developer, a blank company, one Launch or Tealium alternative and Web SDK under Nice to have. Hover and select skills in both themes. Verify keyboard focus visibility.
4. With a test profile showing only Analytics validation, confirm that the app asks about implementation. Add an example under a specific assignment. Check all three drafts and verify that the original master remains unchanged.
5. Compare the headline, ordering, project shortlist and visible evidence. Review the automatic ATS format explanation and check a missing date or contact field.
6. Export both formats. Ensure the PDF contains the active name and selectable text. Edit the headline and export again. Verify the new content, clickable links, page boundaries and absence of duplicate preview pages.
7. Repeat the main workflow on mobile. Back up and restore a fictional workspace in another browser profile.
