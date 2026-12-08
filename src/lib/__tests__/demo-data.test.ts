import {describe,it} from 'node:test';
import assert from 'node:assert/strict';
import {createDemoData} from '../demo-data.ts';
import {activateStorageMode,hasLegacyDataToMigrate,hasUserData,initialData,loadData,loadStorageMode,migrateLegacyDataToUser,removeDemoData,saveData} from '../store.ts';

const testAccount={id:"main",name:"Conto test",type:"Conto personale",openingBalance:0,balance:0,updatedAt:"2026-12-01"};

function withStorage<T>(run:()=>T):T{
 const values=new Map<string,string>(),originalWindow=Object.getOwnPropertyDescriptor(globalThis,'window'),originalStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'window',{configurable:true,value:{}});
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value),removeItem:(key:string)=>values.delete(key)}});
 try{return run()}finally{if(originalWindow)Object.defineProperty(globalThis,'window',originalWindow);else delete (globalThis as {window?:unknown}).window;if(originalStorage)Object.defineProperty(globalThis,'localStorage',originalStorage);else delete (globalThis as {localStorage?:unknown}).localStorage}
}

describe('ambiente dimostrativo isolato',()=>{
 it('crea dodici mesi di dati sintetici con tutte le aree principali',()=>{
  const data=createDemoData(new Date('2026-12-07T12:00:00'));
  assert.equal(data.accounts.length,4);
  assert.ok(data.accounts.every(a=>a.name.includes('DEMO')));
  assert.ok(data.transactions.length>100);
  assert.ok(new Set(data.transactions.map(t=>t.date.slice(0,7))).size>=11);
  assert.ok(['Casa','Alimentari','Bollette','Trasporti','Ristoranti','Viaggi','Shopping','Salute','Tempo libero'].every(c=>data.transactions.some(t=>t.category===c)));
  assert.equal(data.emergencyGoal,6000);
  assert.ok(data.emergencyBalance>3000&&data.emergencyBalance<6000);
  assert.equal(data.funds.length,2);
  assert.equal(data.plans.reduce((sum,p)=>sum+p.amount,0),60);
  assert.ok(data.debts[0].remaining<data.debts[0].initial);
  assert.ok(data.transactions.some(t=>t.type==='debt'&&t.principal&&t.interest));
  assert.ok(data.transactions.every(t=>t.date<='2026-12-07'));
 });
 it('mantiene saldi conto, versamenti PAC e debito coerenti con le transazioni',()=>{
  const data=createDemoData(new Date('2026-12-07T12:00:00'));
  const signed=(accountId:string)=>data.transactions.reduce((sum,t)=>sum+(t.type==='income'&&t.account===accountId?t.amount:t.type==='transfer'?(t.account===accountId?-t.amount:t.toAccount===accountId?t.amount:0):['expense','debt','investment','saving'].includes(t.type)&&t.account===accountId?-t.amount:0),0);
  for(const account of data.accounts)assert.equal(account.balance,Number((account.openingBalance+signed(account.id)).toFixed(2)));
  const investmentTotal=data.transactions.filter(t=>t.type==='investment').reduce((sum,t)=>sum+t.amount,0);
  assert.equal(data.investmentPaid,investmentTotal);
  assert.ok(data.investmentValue>data.investmentPaid);
  const payments=data.transactions.filter(t=>t.type==='debt');
  assert.equal(data.debts[0].remaining,8500-payments.reduce((sum,t)=>sum+(t.principal||0),0));
  assert.ok(data.accounts.every(a=>a.balance>0));
 });
 it('isola l’archivio demo e rimuove solo le chiavi dimostrative',()=>{
  const values=new Map<string,string>(),originalWindow=Object.getOwnPropertyDescriptor(globalThis,'window'),originalStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'window',{configurable:true,value:{}});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value),removeItem:(key:string)=>values.delete(key)}});
  try{
   const real={...initialData,accounts:[testAccount],transactions:[{id:'real-1',description:'DATO REALE',amount:12,date:'2026-12-01',type:'income' as const,category:'Altro',account:'main',note:'',shared:false,personalShare:12}]};
   saveData(real,'real');saveData(createDemoData(new Date('2026-12-07T12:00:00')),'demo');activateStorageMode('demo');
   assert.equal(loadStorageMode(),'demo');assert.equal(loadData('real').transactions[0].id,'real-1');assert.ok(loadData('demo').transactions.length>100);
   removeDemoData();assert.equal(loadStorageMode(),'real');assert.equal(loadData('real').transactions[0].id,'real-1');assert.equal(loadData('demo').transactions.length,0);
  }finally{
   if(originalWindow)Object.defineProperty(globalThis,'window',originalWindow);else delete (globalThis as {window?:unknown}).window;
   if(originalStorage)Object.defineProperty(globalThis,'localStorage',originalStorage);else delete (globalThis as {localStorage?:unknown}).localStorage;
  }
 });
 it('isola le copie reali quando cambia account',()=>withStorage(()=>{
  const accountA={...initialData,accounts:[testAccount],transactions:[{id:'a-only',description:'DATO ACCOUNT A',amount:12,date:'2026-12-01',type:'income' as const,category:'Altro',account:'main',note:'',shared:false,personalShare:12}]};
  const accountB={...initialData,accounts:[testAccount],transactions:[{id:'b-only',description:'DATO ACCOUNT B',amount:18,date:'2026-12-02',type:'income' as const,category:'Altro',account:'main',note:'',shared:false,personalShare:18}]};
  saveData(accountA,'real','auth-user-a');saveData(accountB,'real','auth-user-b');
  assert.equal(hasUserData('auth-user-a'),true);assert.equal(hasUserData('auth-user-c'),false);
  assert.equal(loadData('real','auth-user-a').transactions[0].id,'a-only');
  assert.equal(loadData('real','auth-user-b').transactions[0].id,'b-only');
  assert.equal(loadData('real','auth-user-c').transactions.length,0);
 }));
 it('migra la copia legacy solo dopo conferma, senza rimuoverla o riassegnarla ad altri account',()=>withStorage(()=>{
  const legacy={...initialData,accounts:[testAccount],transactions:[{id:'legacy-only',description:'ARCHIVIO PRECEDENTE',amount:23,date:'2026-12-03',type:'income' as const,category:'Altro',account:'main',note:'',shared:false,personalShare:23}]};
  saveData(legacy,'real');assert.equal(hasLegacyDataToMigrate('auth-user-a'),true);
  assert.equal(migrateLegacyDataToUser('auth-user-a',false).status,'confirmation-required');
  assert.equal(loadData('real','auth-user-a').transactions.length,0);
  const migrated=migrateLegacyDataToUser('auth-user-a',true);assert.equal(migrated.status,'migrated');
  assert.equal(loadData('real','auth-user-a').transactions[0].id,'legacy-only');
  assert.equal(loadData('real').transactions[0].id,'legacy-only');
  assert.equal(hasLegacyDataToMigrate('auth-user-b'),false);
  assert.equal(migrateLegacyDataToUser('auth-user-b',true).status,'belongs-to-another-account');
  assert.equal(loadData('real','auth-user-b').transactions.length,0);
 }));
 it('mantiene demo e archivi reali per utente separati anche dopo la migrazione legacy',()=>withStorage(()=>{
  const personal={...initialData,accounts:[testAccount],transactions:[{id:'personal-only',description:'ARCHIVIO ACCOUNT',amount:19,date:'2026-12-04',type:'income' as const,category:'Altro',account:'main',note:'',shared:false,personalShare:19}]};
  saveData(personal,'real','auth-user-a');saveData(createDemoData(new Date('2026-12-07T12:00:00')),'demo');activateStorageMode('demo');
  assert.equal(loadData('real','auth-user-a').transactions[0].id,'personal-only');
  assert.ok(loadData('demo').transactions.length>100);
  removeDemoData();assert.equal(loadData('real','auth-user-a').transactions[0].id,'personal-only');
 }));
});
