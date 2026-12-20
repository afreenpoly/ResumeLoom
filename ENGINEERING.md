# Engineering notes

## Boundaries

| Module | Responsibility |
| --- | --- |
| src/model.ts | Product name, strict Zod contracts, defaults, month ranges, link validation, visible content and private field removal |
| src/useWork.ts and src/repo.ts | In-memory editing, bounded undo, IndexedDB schema v2, serialized local writes, merge and fork recovery, PDF cache |
| src/importer.ts and src/worker.ts | Local PDF.js extraction, DOCX streaming, text mapping, job analysis and worker messaging |
| src/engine.ts and src/rules.json | Criteria, evidence, achievement checks, scoring, ranking and measurement |
| src/Editor.tsx, src/Review.tsx and src/Manage.tsx | Forms, discovery, score inspection, comparison, checkpoints, backup and preferences |
| src/render.ts and src/Paper.tsx | Ordered row model for white paper preview and trusted LaTeX |
| src/Export.tsx, src/localPdf.ts, src/metrics.json | Browser PDF generation, embedded fonts, clickable links and two download options |
| api/main.py | Request bounds, single compile slot, disposable build directory, pdfLaTeX process limits and Poppler checks |
| src/sync.ts and supabase/migrations | Optional Google sessions, owner-scoped revision metadata and Postgres policies |
| src/Enhanced.tsx and api/providers.py | Per-action preview, conservative redaction, session-only provider key, fixed routes and response validation |

The SPA is React with TypeScript strict mode, Vite and Tailwind with local CSS tokens. Dialog focus management uses Radix. Icons use Lucide. The local DM Sans and Newsreader files are distributed through Fontsource. npm versions and integrity metadata live in package-lock.json. Production npm license declarations include MIT, ISC, Apache-2.0, 0BSD and OFL-1.1. See THIRD-PARTY-NOTICES.txt and the individual packages. The Python API dependency closure is pinned in api/requirements.txt. TeX Live, Latin Modern and Poppler use Debian packages with their own licenses. The sample output uses selectable Latin Modern in the Computer Modern style.

## Data lifecycle

The owner key is guest or the authenticated Supabase user UUID. A workspace contains its schema version, revision, last update, master revision, master snapshots, current job brief, preferences, groups and their three independent drafts. Entry, line and criterion IDs are stable. Evidence is attached to the line. A job criterion stores its source quotation and offset. A draft records its base revision, rules version, reason list, dismissals and immutable checkpoint snapshots. One job is shared by the three versions. Profile edits never propagate implicitly.

Data is written in a read-write IndexedDB transaction against the expected workspace revision. Simultaneous changes in another tab create a preserved fork for review. The offline queue is a compacted latest workspace with separate local and cloud revision markers. Updates compare the last cloud revision. Remote divergence is merged when local changes are pending. For simultaneous changes to the same application, a duplicate is kept. A divergent profile is recoverable from Master history. All remote dependent content lives in the same RLS-protected JSONB row. The server receives no raw uploads, backups or PDFs during sync.

PDF cache identity includes owner, version ID and revision. Before display, the UI checks the cached source against the freshly generated source. Standard export uses localPdf.ts and files under public/fonts. The optional stand-alone API compiler receives only the printable profile and validates its complete schema again. Each build uses a fixed command, no shell escape, restricted file access, process and file limits, and a temporary working directory. Node renders the same source used by the editor. Poppler checks page count, text order and words near margins. Compile logs are temporary. pdfLaTeX and the OS still require ordinary patch maintenance.

## Editing rules

1. Change src/rules.json and bump version. Keep the prior rule set in version control for reproducing old scores.
2. Add canonical concepts to phrases or aliases. Avoid overlapping short aliases. Add representative positive, negative and adjacent-word examples to tests/core.test.ts. Terms, job roles, responsibility openings, verbs, weak phrases, interview questions, templates, checks and weights are editable data. Complex rules live in src/engine.ts.
3. Keep the scoring weights in the order mandatory qualifications, responsibilities, preferred or contextual skills, achievements, ATS, writing, consistency. The default is 30, 20, 15, 15, 10, 5, 5. Exclude empty groups and pending requirements, normalize over applicable weights and round only for display. The ATS component runs on visible profile content before export. Its checks cover structure and field readability. Partial credit requires supporting evidence. Scores do not call a provider.
4. Ranking starts with relevance shares 0.8, 0.4 and 0.6. The rest is impact. Uncovered mandatory evidence has priority. Overlapping tool dates use distinct months and require explicit confirmation. Stable ties preserve source order. Initial project shortlists keep extra entries in the draft, marked hidden. They can be shown from Edit. Role and assignment labels remain separate.
5. Run npm test, npm run lint and npm run build. The CI file validates rule shape, names and weights, runs rendering and policy fixtures and defines browser checks. Rebuild both frontend and API when changing the canonical template or its schema.

## Runtime constraints

Resume files are capped at 6 MiB and text at 60,000 characters. PDF is limited to 12 pages. The DOCX reader checks reported pages, explicit page breaks, archive entries, streamed expanded bytes for consumed XML and XML validity. Job detection emits up to 80 candidate groups. Compile requests require a size header and at most 180,000 bytes. The API allows 20 POSTs per minute per single process by default. Each subprocess has a 16 second timeout. The Linux TeX and Poppler processes have a 320 MiB address-space cap and a 6 MiB file cap. The Node renderer has a 64 MiB old-space limit. The Compose configuration requests 512 MiB for the whole container.
