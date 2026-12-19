const phases = Object.freeze({
  qualify: Object.freeze(['compiler-verified','compiled-parity','acuity-offline','turn-taking-qualified','migration-copy','rollback-rehearsed']),
  privateCanary: Object.freeze(['main-matches','identity-preserved','private-dm','private-restart','scope-and-stop']),
  pausedGuild: Object.freeze(['canary-reviewed','guild-identity','one-channel','starts-paused','operator-stop']),
});
const commit = /^[a-f0-9]{40}$/;

/**
 * A planning gate, not a deployment or approval mechanism.
 * The caller must authenticate each outcome against actual immutable receipts;
 * strings from a model, room, or draft are not authenticated observations.
 */
export function nextRolloutStep({artifact,reports,halt=false}={}){
  if(halt===true)return {action:'stop-and-rollback',missing:[]};
  if(!commit.test(typeof artifact==='string'?artifact:'')||!Array.isArray(reports)||typeof halt!=='boolean')
    return {action:'hold',missing:['valid-artifact-and-evidence']};

  const allowed = new Set(Object.values(phases).flat());
  const seen=new Map();
  for(const r of reports){
    if(!r||r.artifact!==artifact||!allowed.has(r.check)||!['pass','fail'].includes(r.result)||seen.has(r.check))
      return {action:'hold',missing:['unambiguous-pinned-evidence']};
    if(r.result==='fail')return {action:'hold-or-rollback',missing:[r.check]};
    seen.set(r.check,r.result);
  }
  const missing=name=>phases[name].filter(x=>!seen.has(x));
  const q=missing('qualify');
  if(q.length)return {action:'continue-offline',missing:q};
  const c=missing('privateCanary');
  if(c.length)return {action:'main-and-private-canary-only',missing:c};
  const g=missing('pausedGuild');
  if(g.length)return {action:'existing-bot-paused-one-channel-only',missing:g};
  return {action:'eligible-for-observed-one-channel-pilot',missing:[]};
}
