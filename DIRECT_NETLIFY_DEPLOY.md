# Deploy this ZIP to Netlify with the CLI

The browser drag-and-drop uploader is suitable for static files, but Signal/Room requires its `netlify/functions/api.ts` function for live archive search and downloads. Use these exact steps after downloading and extracting the ZIP:

```bash
cd radio-saavn-player
pnpm install
npx netlify-cli login
npx netlify-cli deploy --prod
```

On the first deployment, select **Create & configure a new site** or choose your existing site. The included `netlify.toml` instructs the CLI to build the frontend, deploy `dist/public`, and package the function automatically.

> Do not upload the ZIP or `dist` folder through the browser deployment dropzone. That omits the required function and causes archive search to fail.

For a Git-based alternative, push the extracted directory to a repository and connect it in Netlify. The same `netlify.toml` will run during Netlify’s build.
