'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {Dispatch,SetStateAction} from 'react';
import type {FinanceData,StorageMode} from '@/lib/store';
import {createClient} from '@/lib/supabase/client';
import {isSupabaseConfigured} from '@/lib/supabase/config';
import {FinanceSyncConflict,loadRemoteFinanceState,saveRemoteFinanceState,type RemoteFinanceState} from '@/lib/finance-sync';
import {classifySyncFailure,payloadsMatch,statusForVerification} from '@/lib/sync-health';
import {createSessionRequestFence,rememberCloudArchiveChoice,shouldResumeCloudArchive} from '@/lib/cloud-preference';

export type SyncStatus='local'|'loading'|'choice'|'ready'|'syncing'|'checking'|'offline'|'error'|'conflict'|'demo';
function downloadBackup(data:FinanceData){const link=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));link.href=url;link.download=`myfinance-backup-${new Date().toISOString().slice(0,10)}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function online(){return typeof navigator==='undefined'?true:navigator.onLine}
function cloudPreferenceStorage(){try{return typeof window==='undefined'?undefined:window.localStorage}catch{return undefined}}
function cloudPreferenceCookies(){return typeof document==='undefined'?undefined:{getCookie:()=>document.cookie,setCookie:(value:string)=>{document.cookie=value}}}

export function useFinanceSync(userId:string|undefined,storageMode:StorageMode,data:FinanceData,setData:Dispatch<SetStateAction<FinanceData>>){
 const [status,setStatus]=useState<SyncStatus>(userId?(storageMode==='demo'?'demo':'loading'):'local');
 const [connected,setConnected]=useState(false),[cloudActive,setCloudActive]=useState(false);
 const [snapshot,setSnapshot]=useState<RemoteFinanceState|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0),[lastSyncedAt,setLastSyncedAt]=useState<string|null>(null);
 const revisionRef=useRef(0),queue=useRef<Promise<void>>(Promise.resolve()),writeEpoch=useRef(0);
 const requestFence=useRef(createSessionRequestFence());
 const lastSynced=useRef(''),currentData=useRef(data),conflict=useRef(false),skipSync=useRef(false),enabled=useRef(false);
 currentData.current=data;
 const enqueue=useCallback(<T,>(task:()=>Promise<T>)=>{
  const job=queue.current.then(task);
  queue.current=job.then(()=>undefined,()=>undefined);
  return job;
 },[]);
 const inspect=useCallback(async()=>{
  writeEpoch.current++;enabled.current=false;
  const request=requestFence.current.begin(userId);
  setConnected(false);setCloudActive(false);setSnapshot(null);setRevision(0);revisionRef.current=0;lastSynced.current='';setLastSyncedAt(null);setError('');enabled.current=false;
  if(!userId||storageMode==='demo'||!isSupabaseConfigured()){
   setStatus(storageMode==='demo'?'demo':'local');return;
  }
  setStatus('loading');
  try{
   const remote=await loadRemoteFinanceState(createClient());
   if(!requestFence.current.isCurrent(request,userId))return;
   setSnapshot(remote);revisionRef.current=remote?.revision||0;setRevision(revisionRef.current);
   if(remote&&shouldResumeCloudArchive(cloudPreferenceStorage(),userId,true,false,cloudPreferenceCookies())){
    lastSynced.current=JSON.stringify(remote.payload);skipSync.current=true;setData(remote.payload);setLastSyncedAt(remote.updatedAt);setConnected(true);setCloudActive(true);enabled.current=true;setStatus('ready');
   }else setStatus('choice');
  }catch(e){if(!requestFence.current.isCurrent(request,userId))return;setError(e instanceof Error?e.message:'Errore di connessione.');setStatus(classifySyncFailure(e,online()))}
 },[userId,storageMode,setData]);
 useEffect(()=>{const fence=requestFence.current;conflict.current=false;void inspect();return()=>fence.invalidate()},[inspect]);
 const chooseCloud=useCallback(()=>{
  if(!snapshot)return;
  if(!rememberCloudArchiveChoice(cloudPreferenceStorage(),userId,cloudPreferenceCookies())){setError('La copia cloud è disponibile, ma non è stato possibile ricordare la scelta su questo browser. Verifica le impostazioni di archiviazione e riprova.');return}
  writeEpoch.current++;conflict.current=false;skipSync.current=true;enabled.current=true;setCloudActive(true);
  lastSynced.current=JSON.stringify(snapshot.payload);setLastSyncedAt(new Date().toISOString());setData(snapshot.payload);setConnected(true);setError('');setStatus('ready');
 },[snapshot,setData,userId]);
 const importLocal=useCallback(async(local:FinanceData)=>{
  writeEpoch.current++;const epoch=writeEpoch.current;conflict.current=false;setError('');setStatus('syncing');
  try{
   const next=await enqueue(async()=>{
    if(epoch!==writeEpoch.current)throw new Error('Importazione annullata perché è stata scelta un’altra copia.');
    return saveRemoteFinanceState(createClient(),revisionRef.current,local);
   });
   if(epoch!==writeEpoch.current)return false;
   if(!rememberCloudArchiveChoice(cloudPreferenceStorage(),userId,cloudPreferenceCookies())){
    setSnapshot({payload:local,revision:next,updatedAt:new Date().toISOString()});setRevision(next);revisionRef.current=next;
    setError('I dati sono sul cloud, ma non è stato possibile ricordare la scelta su questo browser. Seleziona “usa cloud” per continuare.');setStatus('choice');return false;
   }
   revisionRef.current=next;setRevision(next);enabled.current=true;setCloudActive(true);
   lastSynced.current=JSON.stringify(local);setLastSyncedAt(new Date().toISOString());setSnapshot({payload:local,revision:next,updatedAt:new Date().toISOString()});
   setConnected(true);setStatus('ready');return true;
  }catch(e){setError(e instanceof Error?e.message:'Errore durante l’importazione.');setStatus(e instanceof FinanceSyncConflict?'conflict':classifySyncFailure(e,online()));if(e instanceof FinanceSyncConflict){conflict.current=true;enabled.current=false;writeEpoch.current++}return false}
 },[enqueue,userId]);
 const initializeEmpty=useCallback(async(initial:FinanceData)=>{
  const saved=await importLocal(initial);if(saved)setData(initial);
 },[importLocal,setData]);
 useEffect(()=>{
  if(!enabled.current||storageMode==='demo')return;
  if(skipSync.current){skipSync.current=false;return}
  const payload=data,epoch=writeEpoch.current;
  setStatus('syncing');setError('');
  const timer=setTimeout(()=>{
   void enqueue(async()=>{
    if(epoch!==writeEpoch.current||!enabled.current||conflict.current)return;
    try{
     const next=await saveRemoteFinanceState(createClient(),revisionRef.current,payload);
     revisionRef.current=next;setRevision(next);lastSynced.current=JSON.stringify(payload);setLastSyncedAt(new Date().toISOString());setStatus(JSON.stringify(currentData.current)===lastSynced.current?'ready':'syncing');setError('');
    }catch(e){
     if(e instanceof FinanceSyncConflict){conflict.current=true;enabled.current=false;writeEpoch.current++}
     setError(e instanceof Error?e.message:'Errore di sincronizzazione.');setStatus(e instanceof FinanceSyncConflict?'conflict':classifySyncFailure(e,online()));
    }
   });
  },650);
  return()=>clearTimeout(timer);
 },[data,storageMode,enqueue]);
 const verifyCloud=useCallback(async()=>{
  if(!enabled.current||conflict.current)return;
  const request=requestFence.current.begin(userId);
  const epoch=writeEpoch.current;
  setStatus('checking');
  try{
   const remote=await loadRemoteFinanceState(createClient());
   if(!requestFence.current.isCurrent(request,userId))return;
   if(!remote)throw new Error('Archivio cloud non disponibile.');
   const localPayload=currentData.current,localJson=JSON.stringify(localPayload),remoteJson=JSON.stringify(remote.payload);
   setSnapshot(remote);
   if(remote.revision>revisionRef.current){
    if(localJson===lastSynced.current){
     revisionRef.current=remote.revision;setRevision(remote.revision);lastSynced.current=remoteJson;skipSync.current=true;setData(remote.payload);setLastSyncedAt(new Date().toISOString());setStatus('ready');setError('');
    }else{
     conflict.current=true;enabled.current=false;writeEpoch.current++;
     setError('Un altro dispositivo ha aggiornato il cloud mentre hai modifiche locali. Nessun dato è stato sovrascritto.');setStatus('conflict');
    }
    return;
   }
   if(statusForVerification(localPayload,remote.payload)==='ready'){
    revisionRef.current=remote.revision;setRevision(remote.revision);lastSynced.current=remoteJson;setLastSyncedAt(new Date().toISOString());setStatus('ready');setError('');return;
   }
   if(remote.revision!==revisionRef.current){
    conflict.current=true;enabled.current=false;writeEpoch.current++;setError('La revisione cloud non coincide con quella locale. Rileggi prima di continuare.');setStatus('conflict');return;
   }
   setStatus('syncing');
   await enqueue(async()=>{
    if(!requestFence.current.isCurrent(request,userId)||epoch!==writeEpoch.current)return;
    const current=currentData.current;
    if(!enabled.current||conflict.current||JSON.stringify(current)===lastSynced.current)return;
    const next=await saveRemoteFinanceState(createClient(),revisionRef.current,current);
    if(!requestFence.current.isCurrent(request,userId)||epoch!==writeEpoch.current)return;
    revisionRef.current=next;setRevision(next);lastSynced.current=JSON.stringify(current);setLastSyncedAt(new Date().toISOString());setStatus(JSON.stringify(currentData.current)===lastSynced.current?'ready':'syncing');setError('');
   });
  }catch(e){
   if(!requestFence.current.isCurrent(request,userId))return;
   if(e instanceof FinanceSyncConflict){conflict.current=true;enabled.current=false;writeEpoch.current++;setStatus('conflict')}
   else setStatus(classifySyncFailure(e,online()));
   setError(e instanceof Error?e.message:'Verifica cloud non riuscita.');
  }
 },[enqueue,setData,userId]);
 useEffect(()=>{
  if(!cloudActive||!userId||storageMode==='demo')return;
  const timer=setInterval(()=>void verifyCloud(),30000);
  const onOffline=()=>{setStatus('offline');setError('Connessione internet interrotta. Le modifiche locali restano conservate.')};
  const onOnline=()=>void verifyCloud();
  window.addEventListener('offline',onOffline);window.addEventListener('online',onOnline);
  return()=>{clearInterval(timer);window.removeEventListener('offline',onOffline);window.removeEventListener('online',onOnline)};
 },[cloudActive,userId,storageMode,verifyCloud]);
 const reloadCloud=useCallback(async()=>{
  enabled.current=false;conflict.current=false;writeEpoch.current++;setConnected(false);setCloudActive(false);await inspect();
 },[inspect]);
 const visibleStatus=status==='ready'&&enabled.current&&storageMode!=='demo'&&JSON.stringify(data)!==lastSynced.current?'syncing':status;
 return{status:visibleStatus,connected,cloudActive,snapshot,error,revision,lastSyncedAt,chooseCloud,importLocal,initializeEmpty,reloadCloud,backupLocal:downloadBackup};
}
