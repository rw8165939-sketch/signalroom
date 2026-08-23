# Connect Signal/Room from GitHub to Netlify

This export is ready for Git-based Netlify deployment. **Use this route instead of browser ZIP drag-and-drop** so Netlify builds and deploys the included search and download function.

## 1. Create a GitHub repository

1. Download and extract `signal-room-github-netlify.zip`.
2. In GitHub, select **New repository**. A private repository is fine.
3. Give it a name such as `signal-room-player` and create it without adding a README, `.gitignore`, or license.
4. Open the new repository, choose **Add file → Upload files**, and upload the **contents of the extracted `radio-saavn-player` folder**. Ensure `netlify.toml`, `package.json`, `client`, `server`, and `netlify` sit at the repository root.
5. Select **Commit changes**.

## 2. Import the repository in Netlify

1. In Netlify, choose **Add new project → Import an existing project**.
2. Select **GitHub**, authorize Netlify if prompted, and choose the new repository.
3. Leave the repository base directory empty.
4. Netlify reads the included `netlify.toml`. If the UI asks, use:

   | Setting | Value |
   |---|---|
   | Build command | `pnpm run build:netlify` |
   | Publish directory | `dist/public` |
   | Functions directory | `netlify/functions` |
   | Node version | `22` |

5. Select **Deploy**.

## 3. Confirm the deployment

After the first deploy completes, open the site and search for a song. The deployment should now include `/api/trpc` for archive search and `/api/download` for transfers. Future GitHub commits automatically create a new Netlify deploy.

> Do not use Netlify Drop for updates to this project. Update the GitHub repository instead so Netlify rebuilds the function.
