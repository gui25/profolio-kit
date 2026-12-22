// Provision only fresh Hobby projects. No production access to draft stores.
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';

function cli(args, body, cwd) {
  const env = { ...process.env };
  delete env.VERCEL_PROJECT_ID;
  delete env.VERCEL_ORG_ID;
  const result = spawnSync('vercel', args, {
    cwd,
    env,
    input: body && JSON.stringify(body),
    encoding: 'utf8',
    timeout: 120000,
    stdio: ['pipe', 'pipe', 'inherit'],
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error('Vercel CLI failed during ' + args.slice(0, 2).join(' '));
  try {
    return JSON.parse(result.stdout);
  } catch {
    throw Error('Unexpected Vercel CLI output. Update the CLI and check your login.');
  }
}

function files(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => {
      const path = join(entry.parentPath, entry.name);
      const file = relative(dir, path).split(sep).join('/');
      if (!entry.isFile() || /(^|\/)\./.test(file))
        throw Error('Unexpected file in upload directory');
      return { file, encoding: 'base64', data: readFileSync(path, 'base64') };
    });
}

function bundle(root, publicID) {
  const dir = join(root, publicID ? 'website' : 'studio');
  execFileSync(process.execPath, [
    fileURLToPath(new URL('./package-site.mjs', import.meta.url)),
    dir,
  ]);
  if (!publicID) return files(dir);
  execFileSync(process.execPath, ['build.js'], {
    cwd: dir,
    env: { VERCEL_ENV: 'production', PUBLIC_STORE_NAME: publicID },
  });
  const upload = files(join(dir, 'public'));
  if (
    !upload.some((x) => x.file === 'index.html') ||
    upload.some((x) =>
      /^(api|designer|studio)(\/|$)|^(server|build|app)\.js$|^vercel\.json$/.test(x.file),
    )
  )
    throw Error('Unsafe static bundle');
  return upload;
}

export async function setup(argv, run = cli, log = console.log) {
  const [name, team, flag] = argv;
  if (
    argv.length < 2 ||
    argv.length > 3 ||
    !/^[a-z0-9][a-z0-9-]{1,39}$/.test(name) ||
    name.includes('---') ||
    !/^team_[A-Za-z0-9]+$/.test(team) ||
    (flag !== undefined && flag !== '--apply')
  )
    throw Error('Usage: node sync/setup.mjs new-project team_ID [--apply]');
  const root = mkdtempSync(join(tmpdir(), 'profolio-'));
  try {
    const preview = bundle(root);
    log(
      'New project ' +
        name +
        ' on ' +
        team +
        ' · protected Preview · private drafts and public publications in São Paulo · static production',
    );
    if (!flag) {
      const site = bundle(root, 'store_example');
      log(
        'Dry run · ' +
          site.length +
          ' public files and ' +
          preview.length +
          ' preview files. No Vercel requests. Add --apply to provision.',
      );
      return;
    }
    const owner = run(['api', '/v2/teams/' + team], undefined, root);
    if (
      owner.id !== team ||
      owner.billing?.plan !== 'hobby' ||
      !/^[a-z0-9][a-z0-9-]*$/.test(owner.slug)
    )
      throw Error('A verified Hobby team is required.');
    const scoped = (args, body) => run([...args, '--scope', owner.slug], body, root);
    const api = (path, body) =>
      scoped(['api', path, ...(body ? ['-X', 'POST', '--input', '-'] : [])], body);
    scoped(['storage', 'list', '--json']);
    const project = api('/v11/projects', {
      name,
      framework: null,
      publicSource: false,
      skipGitConnectDuringLink: true,
      oidcTokenConfig: { enabled: true, issuerMode: 'team' },
      ssoProtection: { deploymentType: 'all_except_custom_domains' },
    });
    if (
      !/^prj_[a-zA-Z0-9]+$/.test(project.id) ||
      project.accountId !== team ||
      project.name !== name ||
      project.link ||
      project.ssoProtection?.deploymentType !== 'all_except_custom_domains' ||
      project.oidcTokenConfig?.enabled !== true ||
      project.oidcTokenConfig.issuerMode !== 'team'
    )
      throw Error('Cannot verify team, project isolation, OIDC and Preview protection.');
    log('Created ' + project.id);
    function connect(access, prefix) {
      const result = scoped([
        'storage',
        'create',
        name + '-' + access,
        '--type',
        'blob',
        '--access',
        access,
        '--region',
        'gru1',
        '--json',
      ]);
      const store = result.store ?? result;
      if (!/^store_[A-Za-z0-9]+$/.test(store.id) || (store.access && store.access !== access))
        throw Error('Unexpected Blob store response.');
      log('Created ' + access + ' store ' + store.id);
      const connection = scoped([
        'storage',
        'connect',
        store.id,
        '--project',
        project.id,
        '--environment',
        'preview',
        '--auth',
        'oidc',
        '--prefix',
        prefix,
        '--yes',
        '--json',
      ]);
      if (connection.applied === false || connection.dryRun)
        throw Error('Connection was not applied.');
      return store.id;
    }
    const drafts = connect('private', 'BLOB');
    const published = connect('public', 'PUBLISHED');
    if (published === drafts) throw Error('Separate stores required.');
    async function deploy(production, upload) {
      let result = api('/v13/deployments', {
        name,
        project: project.id,
        files: upload,
        ...(production ? { target: 'production' } : {}),
        projectSettings: production
          ? { framework: null, buildCommand: '', installCommand: '', outputDirectory: '.' }
          : {
              framework: null,
              buildCommand: 'node build.js',
              installCommand: 'npm install',
              outputDirectory: 'public',
              nodeVersion: '24.x',
            },
      });
      const id = result.id;
      if (!/^dpl_[a-zA-Z0-9]+$/.test(id)) throw Error('Missing deployment ID.');
      for (let retry = 0; retry < 120; retry++) {
        const state = result.readyState ?? result.state;
        if (state === 'READY') {
          if (
            result.projectId !== project.id ||
            (production ? result.target !== 'production' : result.target != null) ||
            !/^[a-z0-9.-]+\.vercel\.app$/.test(result.url)
          )
            throw Error('Unexpected deployment target.');
          const url = production
            ? (result.alias?.find((a) => /^[a-z0-9-]+\.vercel\.app$/.test(a)) ?? result.url)
            : result.url;
          log(
            (production ? 'Site' : 'Studio') +
              ' · https://' +
              url +
              (production ? '/' : '/designer/'),
          );
          return;
        }
        if (['ERROR', 'CANCELED', 'CANCELLED'].includes(state)) break;
        await wait(3000);
        result = api('/v13/deployments/' + id);
      }
      throw Error('Check deployment ' + id + ' in Vercel.');
    }
    // The first deployment can become production. Send the static files first.
    await deploy(true, bundle(root, published));
    await deploy(false, preview);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

if (import.meta.main)
  setup(process.argv.slice(2)).catch((err) => {
    console.error(err.message);
    console.error('Review any created resources in the Vercel dashboard. Nothing was deleted.');
    process.exitCode = 1;
  });
