import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type Operation<T> = (directory: string) => Promise<T>;
export interface Workspace {
  run<T>(route: string, operation: Operation<T>): Promise<T>;
}
export function filesystem(directory: string): Workspace {
  let tail = Promise.resolve();
  return {
    run<T>(_route: string, operation: Operation<T>) {
      const next = tail.then(() => operation(directory));
      tail = next.then(
        () => {},
        () => {},
      );
      return next;
    },
  };
}

export async function isolated<T>(operation: Operation<T>) {
  const directory = await mkdtemp(join(tmpdir(), 'profolio-'));
  try {
    return await operation(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export type Tree = Map<string, string>;
export type Patch = Map<string, Buffer | null>;
export interface RevisionStore {
  head(branch: string): Promise<string | null>;
  tree(commit: string): Promise<Tree>;
  read(oid: string): Promise<Buffer>;
  create(branch: string, from: string): Promise<void>;
  commit(branch: string, expected: string, files: Patch, title: string): Promise<string>;
}
