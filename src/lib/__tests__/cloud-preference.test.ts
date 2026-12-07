import assert from 'node:assert/strict';
import {describe,it} from 'node:test';
import {createSessionRequestFence,hasChosenCloudArchive,rememberCloudArchiveChoice,shouldResumeCloudArchive} from '../cloud-preference.ts';

function memoryStorage(){
 const values=new Map<string,string>();
 return{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value)},values};
}
function cookieJar(values:Map<string,string>){return{
 getCookie:()=>[...values].map(([key,value])=>`${key}=${value}`).join('; '),
 setCookie:(raw:string)=>{const [pair]=raw.split(';'),index=pair.indexOf('=');values.set(pair.slice(0,index),pair.slice(index+1))}
}}

describe('persistenza della scelta dell’archivio cloud',()=>{
 it('ricorda la scelta dopo un refresh e la isola per UUID Supabase',()=>{
  const storage=memoryStorage();
  assert.equal(rememberCloudArchiveChoice(storage,'user-a'),true);
  assert.equal(storage.values.get('myfinance-cloud-active:user-a'),'active');
  // Re-reading the same persistent storage models a new page/app instance after refresh.
  assert.equal(hasChosenCloudArchive(storage,'user-a'),true);
  assert.equal(shouldResumeCloudArchive(storage,'user-a',true,false),true);
  assert.equal(hasChosenCloudArchive(storage,'user-b'),false);
  assert.equal(shouldResumeCloudArchive(storage,'user-b',true,false),false);
 });

 it('non riattiva il cloud senza sessione, senza riga remota o in modalità demo',()=>{
  const storage=memoryStorage();
  rememberCloudArchiveChoice(storage,'user-a');
  assert.equal(shouldResumeCloudArchive(storage,undefined,true,false),false);
  assert.equal(shouldResumeCloudArchive(storage,'user-a',false,false),false);
  assert.equal(shouldResumeCloudArchive(storage,'user-a',true,true),false);
 });

 it('sopravvive a logout/login e riapertura browser tramite cookie per UUID',()=>{
  const cookies=new Map<string,string>();
  assert.equal(rememberCloudArchiveChoice(undefined,'user-a',cookieJar(cookies)),true);
  // A new document/browser context sees the persistent cookie; logout does not remove this preference.
  const reopenedCookieJar=cookieJar(cookies),emptyLocalStorage=memoryStorage();
  assert.equal(hasChosenCloudArchive(emptyLocalStorage,'user-a',reopenedCookieJar),true);
  assert.equal(shouldResumeCloudArchive(emptyLocalStorage,'user-a',true,false,reopenedCookieJar),true);
  assert.equal(shouldResumeCloudArchive(emptyLocalStorage,'user-b',true,false,reopenedCookieJar),false);
 });

 it('ignora le letture tardive dopo refresh o cambio account',()=>{
  const fence=createSessionRequestFence();
  const first=fence.begin('user-a');
  const refreshed=fence.begin('user-a');
  assert.equal(fence.isCurrent(first,'user-a'),false);
  assert.equal(fence.isCurrent(refreshed,'user-a'),true);
  const switched=fence.begin('user-b');
  assert.equal(fence.isCurrent(refreshed,'user-a'),false);
  assert.equal(fence.isCurrent(switched,'user-b'),true);
  fence.invalidate();
  assert.equal(fence.isCurrent(switched,'user-b'),false);
 });
});
