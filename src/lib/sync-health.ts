export type SyncFailureStatus='offline'|'error';

/** Classifies transport loss separately from server/auth/application errors. */
export function classifySyncFailure(error:unknown,online:boolean|undefined=true):SyncFailureStatus{
 if(online===false)return'offline';
 if(error instanceof TypeError)return'offline';
 const candidate=error as {name?:unknown;message?:unknown}|null;
 const name=typeof candidate?.name==='string'?candidate.name:'';
 const message=typeof candidate?.message==='string'?candidate.message:'';
 if(/AuthRetryableFetchError|FetchError/i.test(name)||/failed to fetch|network(?: request)?|offline|connection (?:lost|closed|reset|interrupted)|timed? ?out|load failed/i.test(message))return'offline';
 return'error';
}

export function payloadsMatch(local:unknown,remote:unknown){return JSON.stringify(local)===JSON.stringify(remote)}

export function statusForVerification(local:unknown,remote:unknown):'ready'|'syncing'{return payloadsMatch(local,remote)?'ready':'syncing'}
