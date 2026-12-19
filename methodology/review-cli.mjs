import {readFileSync,statSync} from 'node:fs';
import {reviewRevision} from './review.mjs';
try{
 const a=process.argv.slice(2);
 if(a.length>1)throw new TypeError('usage: node methodology/review-cli.mjs [docket-and-ledgers.json]');
 const path=a[0]??new URL('./ava-synthetic-example.json',import.meta.url);
 if(statSync(path).size>524288)throw new RangeError('input too large');
 const {docket,baseline,candidate}=JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));
 const result=reviewRevision(docket,baseline,candidate);
 console.log(JSON.stringify(result,null,2));
 if(result.verdict==='WITHHOLD')process.exitCode=1;
}catch(e){console.error(e.message);process.exitCode=2;}
