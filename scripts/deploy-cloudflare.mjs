// Deploy GhostSlot to your own Cloudflare account (Workers + D1), no ChatGPT Sites needed.
//
//   node scripts/deploy-cloudflare.mjs --database-id <D1 database id>
//
// Optional: --database-name (default ghostslot-db), --name (Worker name, default ghostslot), --dry-run, --pages [--project getghostslot] [--skip-cron],
//           --skip-build, --skip-migrations.
// Prerequisite: `npx wrangler login` once, and `npx wrangler d1 create ghostslot-db`.
// Secrets are never read or written by this script; set them with `npx wrangler secret put`.
import {spawnSync} from 'node:child_process';
import {cpSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import os from 'node:os';

const root=fileURLToPath(new URL('../',import.meta.url));
const args=process.argv.slice(2);
const flag=name=>args.includes('--'+name);
const value=(name,fallback)=>{const i=args.indexOf('--'+name);return i>=0&&args[i+1]?args[i+1]:fallback;};
const databaseId=value('database-id',process.env.CF_D1_DATABASE_ID);
const databaseName=value('database-name','ghostslot-db');
const workerName=value('name','ghostslot');
if(!databaseId||!/^[0-9a-f-]{36}$/i.test(databaseId)){
 console.error('Pass your D1 database id: --database-id <id> (from `npx wrangler d1 create ghostslot-db`).');
 process.exit(1);
}

function run(command,commandArgs,{cwd=root,allowFailure=false}={}){
 console.log('\n> '+[command,...commandArgs].join(' '));
 const result=spawnSync(command,commandArgs,{cwd,stdio:'inherit',shell:process.platform==='win32'});
 if(result.status!==0&&!allowFailure)process.exit(result.status||1);
 return result.status===0;
}
const wranglerArgs=[`--import=${pathToFileURL(path.join(root,'scripts','sites-env.mjs')).href}`,path.join(root,'node_modules','wrangler','bin','wrangler.js')];
const wrangler=(...rest)=>run(process.execPath,[...wranglerArgs,...rest]);

if(!flag('skip-build'))run('npm',['run','build']);

const built=path.join(root,'dist','server','wrangler.json');
const config=JSON.parse(readFileSync(built,'utf8'));
config.name=workerName;config.topLevelName=workerName;
config.d1_databases=[{binding:'DB',database_name:databaseName,database_id:databaseId,migrations_dir:path.join(root,'drizzle')}];
const deployConfig=path.join(root,'dist','server','wrangler.deploy.json');
writeFileSync(deployConfig,JSON.stringify(config,null,1));
const relativeConfig=path.relative(root,deployConfig);

if(flag('dry-run')){wrangler('deploy','--dry-run','--config',relativeConfig);console.log('\nDry run only: nothing was uploaded and no migrations ran.');process.exit(0);}
if(!flag('skip-migrations'))wrangler('d1','migrations','apply',databaseName,'--remote','--config',relativeConfig);
if(flag('pages')){
 // Cloudflare Pages (free <project>.pages.dev address): static files plus the server as an advanced-mode _worker.js.
 const project=value('project','getghostslot');
 // Built outside the project tree: Pages auto-discovers config by walking up folders and would find the Workers one.
 const out=path.join(os.tmpdir(),'ghostslot-pages-deploy'),site=path.join(out,'site');
 rmSync(out,{recursive:true,force:true});
 // Never upload local secrets or tool files that the build copies next to the static assets.
 cpSync(path.join(root,'dist','client'),site,{recursive:true,filter:source=>{const name=path.basename(source);return name!=='.dev.vars'&&name!=='.assetsignore'&&!name.startsWith('.env');}});
 cpSync(path.join(root,'dist','server'),path.join(site,'_worker.js'),{recursive:true,filter:source=>!/wrangler(\.deploy)?\.json$/.test(source)});
 writeFileSync(path.join(site,'_routes.json'),JSON.stringify({version:1,include:['/*'],exclude:['/_next/static/*','/images/*','/favicon.svg','/GhostSlot-demo.mp4','/DepositRescue-demo.mp4','/demo-poster.jpg','/social-preview.png','/robots.txt']}));
 writeFileSync(path.join(out,'wrangler.json'),JSON.stringify({name:project,pages_build_output_dir:'./site',compatibility_date:config.compatibility_date,compatibility_flags:config.compatibility_flags,d1_databases:[{binding:'DB',database_name:databaseName,database_id:databaseId}]},null,1));
 run(process.execPath,[wranglerArgs[1],'pages','project','create',project,'--production-branch','main'],{cwd:out,allowFailure:true});
 run(process.execPath,[wranglerArgs[1],'pages','deploy','--project-name',project,'--branch','main','--commit-dirty=true','--no-bundle'],{cwd:out});
 console.log(`\nDeployed to Pages: https://${project}.pages.dev (set APP_URL with: npx wrangler pages secret put APP_URL --project-name ${project}).`);
 // Background timer: Pages has no cron triggers, so a tiny Worker pings /api/internal/tick every minute.
 if(!flag('skip-cron')){
  run(process.execPath,[wranglerArgs[1],'deploy','--config','wrangler.json','--var',`GHOSTSLOT_URL:https://${project}.pages.dev`],{cwd:path.join(root,'cron-worker')});
  console.log('Background timer deployed: Worker ghostslot-cron runs every minute.');
 }
 process.exit(0);
}
wrangler('deploy','--config',relativeConfig);
console.log('\nDeployed. If this is the first deploy, set APP_URL to the workers.dev URL above (see DEPLOY.md).');
