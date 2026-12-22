import { z } from 'zod';
import type { RevisionStore, Patch } from '../../packages/storage/index.ts';
export const oid = z.string().regex(/^[a-f0-9]{40}$/);
const ref = z.object({ object: z.object({ sha: oid }) });
const directory = z.object({
  truncated: z.literal(false),
  tree: z.array(
    z.object({
      mode: z.string(),
      path: z.string(),
      sha: oid,
    }),
  ),
});
const blob = z.object({ encoding: z.literal('base64'), content: z.string() });
const committed = z.object({
  data: z.object({ createCommitOnBranch: z.object({ commit: z.object({ oid }) }) }),
});
const mutation = `mutation Publish($input:CreateCommitOnBranchInput!){
 createCommitOnBranch(input:$input){commit{oid}}
}`;

// Never cache authorization decisions, branch heads or credentials.
const cache = new Map<string, Buffer>();
let bytes = 0;
function remember(key: string, data: Buffer) {
  if (cache.has(key) || data.length > 4000000) return;
  cache.set(key, data);
  bytes += data.length;
  for (const [old, item] of cache) {
    if (bytes <= 16000000) break;
    bytes -= item.length;
    cache.delete(old);
  }
}

export async function connect(
  repo: string,
  owner: string,
  token: string,
  request = fetch,
): Promise<RevisionStore> {
  const root = '/repos/' + repo;
  async function call(path: string, body?: unknown, missing = false) {
    const response = await request('https://api.github.com' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        authorization: 'Bearer ' + token,
        accept: 'application/vnd.github+json',
        'user-agent': 'Profolio-Studio',
        'content-type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (missing && response.status === 404) return null;
    if (!response.ok)
      throw Error(
        [409, 422].includes(response.status)
          ? 'conflict'
          : response.status === 401
            ? 'auth'
            : 'github',
      );
    return response.json();
  }
  const user = await call('/user');
  if (String(user.id) !== owner) throw Error('auth');
  const info = await call(root);
  if (
    info.full_name.toLowerCase() !== repo.toLowerCase() ||
    info.private !== true ||
    info.is_template ||
    String(info.owner.id) !== owner ||
    !info.permissions?.push ||
    info.default_branch !== 'main'
  )
    throw Error('repository');
  return {
    async head(branch) {
      const result = await call(root + '/git/ref/heads/' + branch, undefined, true);
      return result === null ? null : ref.parse(result).object.sha;
    },
    async tree(commit) {
      const result = directory.parse(
        await call(root + '/git/trees/' + oid.parse(commit) + '?recursive=1'),
      );
      return new Map(result.tree.filter((e) => e.mode === '100644').map((e) => [e.path, e.sha]));
    },
    async read(id) {
      const key = info.id + '/' + oid.parse(id);
      const existing = cache.get(key);
      if (existing) return existing;
      const result = blob.parse(await call(root + '/git/blobs/' + id));
      const data = Buffer.from(result.content, 'base64');
      remember(key, data);
      return data;
    },
    async create(branch, from) {
      await call(root + '/git/refs', { ref: 'refs/heads/' + branch, sha: oid.parse(from) });
    },
    async commit(branch, expected, files: Patch, title) {
      const additions = [],
        deletions = [];
      let size = 0;
      for (const [path, data] of files) {
        if (data === null) deletions.push({ path });
        else {
          size += data.length;
          additions.push({ path, contents: data.toString('base64') });
        }
      }
      if (!files.size || size > 28000000) throw Error('size');
      const result = await call('/graphql', {
        query: mutation,
        variables: {
          input: {
            branch: { repositoryNameWithOwner: repo, branchName: branch },
            expectedHeadOid: oid.parse(expected),
            message: { headline: title },
            fileChanges: { additions, deletions },
          },
        },
      });
      if (result.errors?.length)
        throw Error(
          result.errors.some((e: { message: string }) =>
            /expected|head oid|out of date/i.test(e.message),
          )
            ? 'conflict'
            : 'github',
        );
      return committed.parse(result).data.createCommitOnBranch.commit.oid;
    },
  };
}
