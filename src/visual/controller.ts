import { get } from '../ui/dom.ts';
import { mountPlayer } from './player.ts';
import { mountAssembly } from './assembly.ts';
import { mountSource } from './source.ts';

export function mountDemo() {
  const scene = get('.demo');
  mountPlayer(scene);
  mountAssembly(scene);
  mountSource();
}
