# ResumeLoom

ResumeLoom turns one master resume and a job posting into three editable resume drafts. It keeps a consistent A4 layout across drafts and exports a selectable-text PDF or LaTeX source. The standard workflow runs in your browser without a login, an AI key or a backend.

[Live demo](https://resume-oitr.onrender.com/) · [Example PDF](examples/Maya-Bennett.pdf) · [Example LaTeX](examples/Maya-Bennett.tex) · [Deployment](DEPLOYMENT.md) · [Engineering notes](ENGINEERING.md) · [Testing](VERIFICATION.md)

## Quick start

Use Node.js 24 and npm from the directory containing `package.json`.

```sh
npm ci
npm run dev
```

Open the address Vite prints, usually [localhost:5173](http://localhost:5173). Choose **Try this example** to explore fictional data in a fresh browser profile. To use your own resume, choose **Import resume** or **Start from scratch**.

## How tailoring works

1. **Review your master.** Import a text-based PDF, DOCX or TXT file, or paste text. Check the detected fields against the source. Assignments, their tools and wrapped bullets stay under an employer. Each grade belongs to its school. Save once and reuse the profile.
2. **Review the job.** Paste a posting or upload a job file. Check the title and optional company. A specialization after a dash stays out of the company field. Select any detected skill to change its wording or importance, remove it or inspect its source.
3. **Fill real gaps.** ResumeLoom compares requirements with visible evidence. For example, validating Adobe Analytics tracking does not automatically establish implementation experience. If you also set up events, describe that work and pick the correct assignment. Confirmed examples appear in the three drafts for this application. Skip anything you have not done.
4. **Compare versions.** Edit, lock or restore content independently. Review the suggested language and verify claims, dates and project links. Regenerating an existing draft reranks its content. Start a new application for a fresh set from the current master.
5. **Export.** The workspace provides the live preview. Export offers PDF and `.tex` downloads for the active content without a second page viewer. Both formats use the same structured rows. Browser rendering and pdfLaTeX may wrap text differently.

| Draft | Emphasis |
| --- | --- |
| Role fit | Matching skills, relevant work examples and a two-project shortlist |
| Impact | Goals, outcomes, measured work and a three-project shortlist |
| Full profile | Original headline and all visible projects with relevant skills prioritized |

Shortlists keep extra projects when needed for essential evidence, locks or pins. Drafts can overlap if the source has few examples. Matching and rewrites use local rules. Review the results for unfamiliar terminology. Scores are internal estimates. The automatic ATS format check looks at contact fields, sections, dates and text readability. It cannot predict a hiring decision.

## Stack and source map

| Area | Implementation |
| --- | --- |
| Editor and preview | React 19, TypeScript, Vite, Tailwind CSS, Radix Dialog and Lucide icons in `src/` |
| Import | PDF.js, fflate and fast-xml-parser in `src/importer.ts`, with worker support in `src/worker.ts` |
| Matching and scores | `src/engine.ts`, `src/rules.json` and `src/Review.tsx` |
| Data and recovery | Zod schemas, IndexedDB via idb, version checkpoints and JSON backups |
| Export | `src/render.ts` for structured rows and LaTeX, `src/localPdf.ts` for local PDF generation, Latin Modern fonts under `public/fonts/` |
| Tests | Vitest, fake-indexeddb, PGlite, Python and Playwright |
| Optional services | FastAPI and Docker for the separate compiler and provider routes, Supabase for authentication and opt-in sync |

## Data and limits

Guest work belongs to the current browser profile and site origin. Clearing site data removes it. Choose **Settings → Download backup** before moving between hosts, then **Settings → Restore JSON** on the new host. Backups contain personal information and notes. Keep them outside the repository.

The importer accepts nonempty files up to 6 MiB, checks a 12-page limit for documents and accepts up to 60,000 characters. Scans require OCR or manual paste. Complex layouts and uncommon headings may need correction. The PDF renderer has a limited font repertoire. Check the final PDF, especially long lines and non-Latin names.

## Build and verify

```sh
npm run lint
npm test
npm run build
npm run preview
```

The test suite covers parsing, matching, draft generation, export and workspace ownership. For the browser workflow, follow the [Playwright setup](VERIFICATION.md) with the preview running on port 4173.

The build outputs `dist/`. The included [Render Blueprint](render.yaml) deploys only the static application from `main`. Standard PDF export needs no server. See [deployment instructions](DEPLOYMENT.md) for manual settings and optional integrations.

Third-party notices are in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt) and [the bundled font license](public/fonts/GUST-FONT-LICENSE.TXT).
