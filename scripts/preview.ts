import { context } from 'esbuild';
import { existsSync } from 'node:fs';
const directory = process.argv.includes('--showcase') ? '_site' : 'dist';
if (!existsSync(directory + '/index.html')) throw Error('Build the site before previewing it.');
const contextServer = await context({ entryPoints: [], write: false, outdir: directory });
const { port } = await contextServer.serve({ host: '127.0.0.1', port: 4174, servedir: directory });
console.log('Profolio Kit · http://127.0.0.1:' + port + '/');
