# Signal/Room — Netlify Deployment

This project includes a **Vite frontend** plus server-backed archive search and download routes. The included `netlify/functions/api.ts` adapter runs the existing tRPC search routes and `/api/download` proxy as a Netlify Function. The included `netlify.toml` rewrites `/api/*` requests to that function and serves the Vite single-page app from `dist/public`.

## Download delivery

Signal/Room downloads approved audio sources directly in the browser whenever the source exposes CORS access. This avoids Netlify Function response-size limits for larger 320kbps files. The `/api/download` route remains available for compatible smaller transfers, but normal downloads do not depend on sending the audio bytes through a serverless function.

## Use the supplied export ZIP

Extract the ZIP, then deploy the **project directory** through a Git repository or the Netlify CLI. **Do not use browser drag-and-drop/Netlify Drop for this app.** That route publishes the frontend files but does not deploy the required serverless API function, which causes the player to report an untransformable server response.

```bash
pnpm install
npx netlify-cli login
npx netlify-cli deploy --prod
```

The CLI reads `netlify.toml`, runs the configured build, and packages both `dist/public` and `netlify/functions/api.ts`. It will prompt you to create or select a site the first time. Alternatively, import the extracted directory into a Git provider and connect that repository in Netlify. Netlify will read `netlify.toml`; use `pnpm run build:netlify` as the build command and `dist/public` as the publish directory if the dashboard asks.

## Local verification

Use the following commands after extracting the ZIP to emulate the Netlify Functions locally:

```bash
npx netlify functions:build --src netlify/functions --functions .netlify/functions
npx netlify dev --offline --port 8888
```

The adapter was verified with local Netlify emulation and the generated function bundle: `GET /api/trpc/archive.search` returned a live archive response, while a valid JioSaavn audio URL passed through `/api/download` with `200`, an `audio/mp4` content type, an attachment disposition, and a 5.3 MB binary response.

The function configuration intentionally bundles Express and `serverless-http` into the function artifact. Do not add them as external modules in `netlify.toml`, because a deployed function must include those runtime dependencies.

## Included assets

The export ZIP places the Signal/Room artwork under `client/public/assets/`. `VITE_SIGNAL_ROOM_ASSET_BASE=/assets` is set in `netlify.toml`, so Netlify uses those exported images while the active hosted project continues to use its hosted asset URLs.

## Operational note

Netlify Functions have execution and payload limits. The download proxy already applies a 30 MB cap and a 25-second upstream timeout. For longer audio transfers or future background processing, use a dedicated backend rather than a serverless function.

## References

- [Netlify: Express on Netlify](https://docs.netlify.com/build/frameworks/framework-setup-guides/express/)
- [Netlify: Vite on Netlify](https://docs.netlify.com/build/frameworks/framework-setup-guides/vite/)
