import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
const argv=process.argv.slice(2);
const mode=argv[0]??'';
if(argv.length>1||!['','--excuse','--silence'].includes(mode)){console.error('usage: node ophanim.mjs [--excuse|--silence]');process.exit(2);}
const replay=fileURLToPath(new URL('./replay.mjs',import.meta.url));
const run=(...args)=>{
 const p=spawnSync(process.execPath,[replay,...args],{encoding:'utf8',timeout:5000,maxBuffer:500000,windowsHide:true});
 if(p.error||![0,1].includes(p.status))throw Error('replay did not produce valid evidence');
 return JSON.parse(p.stdout);
};
try{
 const before=run('--mutant');
 const after=mode==='--excuse'?null:run(...(mode==='--silence'?['--mute']:[]));
 const row=before.rows.find(x=>x.case==='correction-noise');
 if(!row||row.pass||row.observed.status!=='release'||row.expected.status!=='withhold')
  throw Error('fixture no longer reproduces the release error');
 const matching=after?.rows?.find(x=>x.case===row.case);
 const retains=after?['base','fresh'].every(id=>{const r=after.rows.find(x=>x.case===id);return r?.pass&&r.observed.status==='release';}):false;
 const verdict=!after?'WITHHELD_UNVERIFIED':!matching?.pass||!isDeepStrictEqual(row.expected,matching.observed)||!retains||!after.ok?'WITHHELD_REGRESSION':'CLOSED_PROVEN';
 console.log(JSON.stringify({kind:'ophanim-correction-receipt',case:row.case,severity:'critical',falsified:'An unrelated edit cannot mask a source correction.',before:row.observed,expected:row.expected,after:matching?.observed??null,controlsRetained:retains,verdict,authority:'none'},null,2));
 if(verdict!=='CLOSED_PROVEN')process.exitCode=1;
}catch(e){console.error(e.message);process.exitCode=2;}
