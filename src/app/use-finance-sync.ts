'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {Dispatch,SetStateAction} from 'react';
import type {FinanceData,StorageMode} from '@/lib/store';
import {createClient} from '@/lib/supabase/client';
import {isSupabaseConfigured} from '@/lib/supabase/config';
import {FinanceSyncConflict,loadRemoteFinanceState,saveRemoteFinanceState,type RemoteFinanceState} from '@/lib/finance-sync';

export type SyncStatus='local'|'loading'|'choice'|'ready'|'syncing'|'error'|'conflict'|'demo';
function downloadBackup(data:FinanceData){const link=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));link.href=url;link.download=`myfinance-backup-${new Date().toISOString().slice(0,10)}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
export function useFinanceSync(userEmail:string|undefined,storageMode:StorageMode,data:FinanceData,setData:Dispatch<SetStateAction<FinanceData>>){
 const [status,setStatus]=useState<SyncStatus>(userEmail?(storageMode==='demo'?'demo':'loading'):'local');
 const [connected,setConnected]=useState(false),[cloudActive,setCloudActive]=useState(false);
 const [snapshot,setSnapshot]=useState<RemoteFinanceState|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const revisionRef=useRef(0),queue=useRef<Promise<void>>(Promise.resolve()),writeEpoch=useRef(0);
 const lastSynced=useRef(''),currentData=useRef(data),conflict=useRef(false),skipSync=useRef(false),enabled=useRef(false);
 currentData.current=data;
 const enqueue=useCallback(<T,>(task:()=>Promise<T>)=>{
  const job=queue.current.then(task);
  queue.current=job.then(()=>undefined,()=>undefined);
  return job;
 },[]);
 const inspect=useCallback(async()=>{
  if(!userEmail||storageMode==='demo'||!isSupabaseConfigured()){setStatus(storageMode==='demo'?'demo':'local');return}
  setStatus('loading');setError('');
  try{
   const remote=await loadRemoteFinanceState(createClient());
   setSnapshot(remote);revisionRef.current=remote?.revision||0;setRevision(revisionRef.current);setStatus('choice');
  }catch(e){enabled.current=false;setError(e instanceof Error?e.message:'Errore di connessione.');setStatus('error')}
 },[userEmail,storageMode]);
 useEffect(()=>{enabled.current=false;conflict.current=false;void inspect()},[inspect]);
 const chooseCloud=useCallback(()=>{
  if(!snapshot)return;
  writeEpoch.current++;conflict.current=false;skipSync.current=true;enabled.current=true;setCloudActive(true);
  lastSynced.current=JSON.stringify(snapshot.payload);setData(snapshot.payload);setConnected(true);setError('');setStatus('ready');
 },[snapshot,setData]);
 const importLocal=useCallback(async(local:FinanceData)=>{
  writeEpoch.current++;const epoch=writeEpoch.current;conflict.current=false;setError('');setStatus('syncing');
  try{
   const next=await enqueue(async()=>{
    if(epoch!==writeEpoch.current)throw new Error('Importazione annullata perché è stata scelta un’altra copia.');
    return saveRemoteFinanceState(createClient(),revisionRef.current,local);
   });
   if(epoch!==writeEpoch.current)return false;
   revisionRef.current=next;setRevision(next);skipSync.current=true;enabled.current=true;setCloudActive(true);
   lastSynced.current=JSON.stringify(local);setSnapshot({payload:local,revision:next,updatedAt:new Date().toISOString()});
   setConnected(true);setStatus('ready');return true;
  }catch(e){enabled.current=false;setError(e instanceof Error?e.message:'Errore durante l’importazione.');setStatus(e instanceof FinanceSyncConflict?'conflict':'error');if(e instanceof FinanceSyncConflict){conflict.current=true;writeEpoch.current++}return false}
 },[enqueue]);
 const initializeEmpty=useCallback(async(initial:FinanceData)=>{
  const saved=await importLocal(initial);if(saved)setData(initial);
 },[importLocal,setData]);
 useEffect(()=>{
  if(!enabled.current||storageMode==='demo')return;
  if(skipSync.current){skipSync.current=false;return}
  const payload=data,epoch=writeEpoch.current;
  const timer=setTimeout(()=>{
   void enqueue(async()=>{
    if(epoch!==writeEpoch.current||!enabled.current||conflict.current)return;
    setStatus('syncing');
    try{
     const next=await saveRemoteFinanceState(createClient(),revisionRef.current,payload);
     revisionRef.current=next;setRevision(next);lastSynced.current=JSON.stringify(payload);setStatus('ready');
    }catch(e){
     enabled.current=false;writeEpoch.current++;
     if(e instanceof FinanceSyncConflict)conflict.current=true;
     setError(e instanceof Error?e.message:'Errore di sincronizzazione.');
     setStatus(e instanceof FinanceSyncConflict?'conflict':'error');
    }
   });
  },650);
  return()=>clearTimeout(timer);
 },[data,storageMode,enqueue]);
 useEffect(()=>{
  if(!cloudActive||!userEmail||storageMode==='demo')return;
  const timer=setInterval(async()=>{
   if(!enabled.current||conflict.current)return;
   try{
    const remote=await loadRemoteFinanceState(createClient());
    if(!remote||remote.revision<=revisionRef.current)return;
    const localJson=JSON.stringify(currentData.current);setSnapshot(remote);
    if(localJson===lastSynced.current){
     revisionRef.current=remote.revision;setRevision(remote.revision);lastSynced.current=JSON.stringify(remote.payload);setData(remote.payload);setStatus('ready');
    }else{
     conflict.current=true;enabled.current=false;writeEpoch.current++;
     setError('Un altro dispositivo ha aggiornato il cloud mentre hai modifiche locali. Nessun dato è stato sovrascritto.');setStatus('conflict');
    }
   }catch{/* Temporary polling failures do not affect the locally saved copy. */}
  },30000);
  return()=>clearInterval(timer);
 },[cloudActive,userEmail,storageMode,setData]);
 const reloadCloud=useCallback(async()=>{
  enabled.current=false;conflict.current=false;writeEpoch.current++;setConnected(false);setCloudActive(false);await inspect();
 },[inspect]);
 return{status,connected,cloudActive,snapshot,error,revision,chooseCloud,importLocal,initializeEmpty,reloadCloud,backupLocal:downloadBackup};
}
