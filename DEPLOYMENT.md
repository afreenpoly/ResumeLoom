# Deploying ResumeLoom

## Default Render deployment

Use the GitHub repository named `ResumeLoom`. Connect the repository in Render and create a Blueprint from the root [render.yaml](render.yaml), or create one Static Site manually with the same settings. Use one method to avoid creating duplicate sites.

| Setting | Value |
| --- | --- |
| Service | Static Site |
| Name | resume, or an available unique name |
| Branch | main |
| Root directory | Leave blank when package.json is at the repository root |
| Build command | `npm ci && npm run build` |
| Publish directory | `dist` |
| Node version | `NODE_VERSION=24` |
| Dependency installation | `SKIP_INSTALL_DEPS=true` because the build runs npm ci |
| Routing | Rewrite `/*` to `/index.html` |
| Optional credentials | Leave unset |

Use a free static site only. Confirm the displayed plan, visibility and current workspace limits before creating anything. A private GitHub repository does not make its deployed website private. A public static site distributes its frontend assets, so use fictional examples only.

When the deploy succeeds, open the URL Render returns. Load the sample in a clean browser, test skill hover and selection in both themes, and download both formats. Make sure fonts, PDF.js workers and JavaScript load successfully. Set the GitHub repository homepage to this verified URL. For a rollback, redeploy a known good commit or revert the change on GitHub.

## Moving saved work

Open the original demo in the browser containing the saved master. Download a backup from Settings. On the new site, choose Restore JSON and inspect the preview. Use the merge option to retain existing work, or replace only if you intend to overwrite it. Verify the master and drafts before removing the backup. Keep the file private.

## Optional services

The release includes the optional API and sync code for future development. The static site needs neither. To run the separate API locally with Docker Compose, use `docker compose up --build`, check `http://127.0.0.1:8000/health`, and stop with `docker compose down`. The standard Export dialog always uses browser PDF generation. The API also exposes a separate compiler endpoint for structured profile data.

For enhanced suggestions, consult `.env.example`, `api/providers.py` and `src/Enhanced.tsx`. The API allowlist and UI provider list must agree. Restrict UI_ORIGINS to the intended origins. Provider calls can transmit content and incur charges. Keep them disabled for the default deployment.

For optional sync, first review `supabase/migrations/001_workspace.sql` and configure Google sign-in, redirect URLs and the public Supabase client settings. Test with separate users before enabling sync. Vite embeds VITE_ variables in the browser build. Never include private keys, service-role credentials or personal access tokens there.

[Render static sites](https://render.com/docs/static-sites) · [Blueprint specification](https://render.com/docs/blueprint-spec) · [Node versions](https://render.com/docs/node-version)
