# Set up a new synced portfolio

Use Node 24 and a current [Vercel CLI](https://vercel.com/docs/cli) with [storage commands](https://vercel.com/docs/cli/storage) on macOS, Linux or WSL. Run `vercel login` once. Copy your Hobby team ID from Vercel team settings. Choose a fresh project name, 2–40 lowercase letters, digits or hyphens, starting with a letter or digit.

From the repository root, preview the build offline by replacing the example name and team ID below.

```sh
node sync/setup.mjs my-portfolio team_REPLACE_ME
```

To create the resources and deploy, run the same command with `--apply`.

```sh
node sync/setup.mjs my-portfolio team_REPLACE_ME --apply
```

The command verifies the Hobby plan and creates a separate project without Git. It checks Vercel Authentication for previews and team OIDC. It creates private and public Blob stores in São Paulo and connects both to Preview using short-lived credentials. It deploys the public static files first, then the protected Studio. Save the site and Studio URLs printed in the terminal. Check the site alias under Domains in Vercel. Only editors should have access to the Preview.

A template clone alone does not grant access to your account. Run this command once on a trusted local checkout. Do not put it in a build script or expose the CLI session in project variables. The script uses the CLI session directly and never requests a token in the command line. [Hobby quotas](https://vercel.com/docs/plans/hobby) apply.

If setup stops, inspect the last project and store IDs printed by the command. Existing resources remain in the dashboard. The script never reuses an existing project or removes resources. Continue with [manual setup](README.md) for unfinished steps. Before editing, verify that a signed-out browser cannot open the Studio and that the public domain has no editor or API. Never promote the Studio preview to production.
