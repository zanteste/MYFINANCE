export interface CloudPreferenceStorage {
 getItem(key:string):string|null;
 setItem(key:string,value:string):void;
}
export interface CloudPreferenceCookies {
 getCookie():string;
 setCookie(value:string):void;
}

const preferenceKey=(userId:string)=>`myfinance-cloud-active:${encodeURIComponent(userId)}`;
const cookieKey=(userId:string)=>`myfinance_cloud_active_${encodeURIComponent(userId)}`;

function cookieHasChoice(cookies:CloudPreferenceCookies|undefined,userId:string):boolean{
 if(!cookies)return false;
 try{return cookies.getCookie().split(';').some(part=>{const [key,...value]=part.trim().split('=');return key===cookieKey(userId)&&value.join('=')==='active'})}catch{return false}
}

/** Local, per-account marker that the user explicitly selected the cloud archive. */
export function hasChosenCloudArchive(storage:CloudPreferenceStorage|undefined,userId:string|undefined,cookies?:CloudPreferenceCookies):boolean{
 if(!userId)return false;
 try{if(storage?.getItem(preferenceKey(userId))==='active')return true}catch{/* Fallback alla preferenza persistente in cookie. */}
 return cookieHasChoice(cookies,userId);
}

export function rememberCloudArchiveChoice(storage:CloudPreferenceStorage|undefined,userId:string|undefined,cookies?:CloudPreferenceCookies):boolean{
 if(!userId)return false;
 const key=preferenceKey(userId);
 let localStored=false;
 let cookieStored=false;

 try{
  if(storage){
   storage.setItem(key,'active');
   localStored=storage.getItem(key)==='active';
  }
 }catch{/* Verifica alternativa tramite cookie. */}

 try{
  if(cookies){
   const secure=typeof location!=='undefined'&&location.protocol==='https:'?'; Secure':'';
   cookies.setCookie(`${cookieKey(userId)}=active; Max-Age=31536000; Path=/; SameSite=Lax${secure}`);
   cookieStored=cookieHasChoice(cookies,userId);
  }
 }catch{/* Il salvataggio non è riuscito. */}

 return localStored||cookieStored;
}

/** Resume only after authentication, only in real mode, and only for an existing row. */
export function shouldResumeCloudArchive(storage:CloudPreferenceStorage|undefined,userId:string|undefined,hasRemoteArchive:boolean,isDemo:boolean,cookies?:CloudPreferenceCookies):boolean{
 return Boolean(userId&&hasRemoteArchive&&!isDemo&&hasChosenCloudArchive(storage,userId,cookies));
}

/** Fences async reads so an older auth session cannot update the current account's UI. */
export function createSessionRequestFence(){
 let generation=0;
 let identity:string|undefined;
 return{
  begin(nextIdentity:string|undefined){identity=nextIdentity;return++generation},
  invalidate(){identity=undefined;generation++},
  isCurrent(token:number,expectedIdentity:string|undefined){return token===generation&&identity===expectedIdentity}
 };
}
