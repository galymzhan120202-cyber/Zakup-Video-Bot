import fs from 'node:fs/promises';
import {AutomationStore} from '../src/automation-store.mjs';
const mode=process.argv[2];
if(!['restore','save'].includes(mode))throw new Error('Use restore or save');
const store=new AutomationStore();
if(mode==='restore'){
 await store.restore();
 if(process.env.GITHUB_ENV)await fs.appendFile(process.env.GITHUB_ENV,'STATE_RESTORED=true\n');
}else await store.save(JSON.parse(await fs.readFile('.automation/state.json','utf8')));
