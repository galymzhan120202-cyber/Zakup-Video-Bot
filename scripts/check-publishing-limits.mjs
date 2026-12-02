import fs from 'node:fs/promises';
import {config} from '../src/social/config.mjs';
import {checkPublishingLimits} from '../src/social/limits.mjs';
const report=await checkPublishingLimits(config(),new Date(Date.now()+10*60000).toISOString(),{needed:2});
await fs.mkdir('output',{recursive:true});await fs.writeFile('output/publishing-limits.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
