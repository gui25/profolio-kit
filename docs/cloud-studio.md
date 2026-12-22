# Private Studio on Vercel

Use this mode to edit your portfolio from a browser. The public website stays static. The online editor runs in a second Vercel project. Each owner controls their GitHub App, source, deployments and credentials. The template author has no role in your installation.

## 1. Make a private copy

If you used the [Deploy button](../README.md#deploy-to-vercel), reuse the repository Vercel created. Otherwise, [create a repository from the template](https://github.com/gui25/profolio-kit/generate). Check these settings before continuing.

- Your personal GitHub account owns the copy and has push access. Connect that account to Vercel.
- The repository is private, uses `main` as its default branch and is not marked as a template.
- Your GitHub account can push directly to `main`. The **Publish** action writes a commit to that branch.

Keep the repository private even after publication. Anyone with read access can see tracked drafts, uploaded files, trash and Git history.

For public forks, organizations, protected branches requiring pull requests or another hosting provider, use [Local Studio](studio.md) and publish through your normal review process.

## 2. Connect the website and Studio

If the website is already deployed, keep it and add only the Studio project. Otherwise, [deploy the website](deployment.md#vercel) first. In [Vercel](https://vercel.com/new), import the **same private repository** again under a different project name. Choose **Other**, use Node.js 24 and keep the build commands in each project's `vercel.json`. Allow access to files outside the root for the Studio build.

| Project | Root Directory  | Production access                       |
| ------- | --------------- | --------------------------------------- |
| Website | Repository root | Public domain                           |
| Studio  | `apps/studio`   | Vercel Authentication → All Deployments |

In the Studio project on Vercel, open **Settings → Deployment Protection** and enable **Vercel Authentication** for **All Deployments** before configuring credentials. Verify in a signed-out window that the production domain requires authentication. Do not enable public exceptions or share bypass links. Keep production deployments on trusted code. Both configurations skip automatic deployments for the reserved `profolio-studio` branch.

Sign in to Vercel and open the Studio production domain. The initial setup screen is expected until you add the credentials and redeploy. Use this stable domain throughout. A preview URL cannot open a production session.

## 3. Register your own GitHub App

From the setup screen on your production domain, choose **GitHub App**. Check the prefilled fields or [register manually](https://github.com/settings/apps/new).

- Set the homepage to your Studio origin and the redirect URI to that origin followed by `/api/studio`. Uncheck **Allow wildcard matching**. Verify that the URI matches your Studio domain exactly.
- Disable webhooks. Select **Only on this account**. Grant **Repository permissions → Contents → Read and write** and the implicit metadata permission. No workflow or administration permissions are needed.
- Use **Install App → Only select repositories** and select only your private copy. Verify the repository name before installing.
- Find the **Client ID** in the app settings. Under **Credentials**, create a client secret when you are ready to save it in Vercel. Copy the secret before you leave the page. Studio does not require a private signing key.
- Find your numeric user ID in the `id` field at `https://api.github.com/users/YOUR_LOGIN`.

## 4. Configure Studio production

Add all six variables to **Studio → Settings → Environment Variables → Production**. Choose **Secret** for `STUDIO_CLIENT_SECRET` and `STUDIO_SESSION_KEY`. Limit all six variables to the Studio production environment. Never put credentials in the website project, a public variable, the repository or a chat.

| Key                    | Example or source                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------- |
| `STUDIO_ORIGIN`        | `https://studio.example.org` without a trailing slash                               |
| `STUDIO_REPOSITORY`    | `your-login/your-private-copy`                                                      |
| `STUDIO_OWNER_ID`      | Your numeric GitHub user ID                                                         |
| `STUDIO_CLIENT_ID`     | GitHub App client ID                                                                |
| `STUDIO_CLIENT_SECRET` | GitHub App client secret                                                            |
| `STUDIO_SESSION_KEY`   | A random 32-byte key in hexadecimal, generated locally using `openssl rand -hex 32` |

Optionally set `STUDIO_SOURCE_LOCALE` to `pt-BR` before building for Portuguese source content. Browser translation and manual editing remain available. The hosted adapter disables local and external translation servers.

Redeploy Studio. Open the production domain and select **Sign in with GitHub**. The server exchanges the authorization code using PKCE and stores a one-hour encrypted session in a Secure, HttpOnly cookie. Each API request checks the user and repository. Use **Publish → Sign out** to clear the session. Revoke the app authorization at GitHub to invalidate access remotely. If you change the Studio domain, update the GitHub App homepage, redirect URI and `STUDIO_ORIGIN`, then redeploy Studio.

### If setup stalls

| What you see                                 | What to check                                                                                                                                        |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| The setup screen remains after configuration | Confirm all six variable names in the Studio production environment, then redeploy. Check that the session key is exactly 64 hexadecimal characters. |
| GitHub sign-in returns to the login page     | Use the stable Studio production domain, check the exact redirect URI and confirm the app installation includes your private copy.                   |
| The editor opens but publishing fails        | Check Contents write access, branch rules and the review screen. Verify whether a commit reached `main` before retrying.                             |

## 5. Try the publishing workflow

**Before publishing**, set any unfinished article or project to **Draft** in every language. Hiding a section removes it from navigation and listings, but its published entries can still be opened directly. A file shared with a published page can also remain public.

1. Save a new title under **Edit site**. Reopen the editor and verify your change. Check that the public site still has its old title.
2. Choose **Publish** and review the changed paths. A second confirmation writes one commit to `main`. A link opens that commit. The deployment itself can still fail, so check the website deployment in Vercel.
3. The website build excludes Studio, its API and documents marked **Draft**. Publishing syncs changed source files, including drafts and unreferenced uploads, to the private repository. The build only copies referenced media. Trash and translation fingerprints stay on the editor branch.
4. To undo a publication, revert its commit on GitHub. If Studio reports a conflict, compare the two branches before editing again. Reconcile competing content changes in Git and preserve a backup before resetting any outstanding drafts. Never merge the entire editor branch.

## Runtime and limits

The workspace reads immutable Git blobs by ID into a bounded cache. Each request gets a fresh temporary directory, removed in a finally block. A small journal records the original blob ID for each touched file. Profile and MDX version checks protect concurrent editors. Publication checks both reviewed revisions and uses GitHub's expected head check on the production branch.

Uploads are limited to 4 MB each. The JSON response cap is 4.2 MB, with at most 2,000 files and 24 MB of text per workspace. The Git adapter is intended for a personal portfolio. For larger libraries or extensive import jobs use Local Studio. GitHub and Vercel rate and usage limits still apply.

## Development

Use Node.js 24. Run `npm ci`, `npm run check`, `npm run build:studio` and `node scripts/verify-cloud.ts`. The output directories are `dist/` and `apps/studio/.vercel/output/`. Use Linux for the Vercel package to match Sharp's native binaries.

The test suite uses a temporary repository in memory. It never publishes to a real account.
