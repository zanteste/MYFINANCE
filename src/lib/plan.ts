import {listPeriods,periodForDate} from './pay-period.ts';
import {nextOccurrence} from './recurring.ts';
import type {FinanceData,Tx} from './store.ts';

const day=(s:string)=>new Date(s+'T12:00:00');
const own=(t:Tx)=>t.shared?t.personalShare:t.amount;
const sum=(n:number[])=>n.reduce((a,b)=>a+b,0);
const perMonth={weekly:52/12,monthly:1,quarterly:1/3,annual:1/12};

/** Medie degli ultimi 3 periodi stipendiali conclusi che contengono movimenti. */
export function planBase(data:FinanceData,today:Date){
 const past=listPeriods(today,data.settings,4,3).slice(0,3).map(p=>data.transactions.filter(t=>day(t.date)>=p.start&&day(t.date)<=p.end)).filter(t=>t.length);
 const avg=(f:(t:Tx)=>number)=>past.length?sum(past.map(p=>sum(p.map(f))))/past.length:0;
 const emergencyAccount=data.accounts.find(a=>a.id===data.emergencyAccountId);
 return{
  months:past.length,
  income:avg(t=>t.type==='income'?t.amount:0),
  variable:avg(t=>t.type==='expense'&&!t.recurringPaymentId?own(t):0),
  fixed:sum(data.recurringPayments.filter(p=>p.active).map(p=>p.expectedAmount*perMonth[p.frequency])),
  debts:sum(data.debts.filter(d=>d.remaining>0).map(d=>d.installment)),
  plans:sum(data.plans.filter(p=>p.status==='Attivo').map(p=>p.amount)),
  emergency:emergencyAccount?.balance??0,
  free:sum(data.accounts.filter(a=>a.id!==data.emergencyAccountId).map(a=>a.balance)),
 };
}

/** Saldo stimato (fondo emergenza escluso) alla fine del periodo corrente e dei 12 successivi. */
export function forecast(data:FinanceData,today:Date,income:number,variable:number,setAside:number){
 const current=periodForDate(today,data.settings);
 const periods=listPeriods(today,data.settings,13);
 const pending=data.recurringPayments.filter(p=>p.active).map(p=>({...p}));
 const owed=data.debts.map(d=>({left:d.remaining,rate:d.installment}));
 let balance=planBase(data,today).free;
 return periods.map((p,i)=>{
  let bills=0;
  for(const r of pending)while(day(r.nextDue)<=p.end){bills+=r.expectedAmount;r.nextDue=nextOccurrence(r.nextDue,r.frequency)}
  const part=i?1:Math.max(0,(current.end.getTime()-today.getTime())/(current.end.getTime()-current.start.getTime()+86400000));
  let rates=0;
  if(i)for(const d of owed){const q=Math.min(d.left,d.rate);d.left-=q;rates+=q}
  const out=bills+rates+variable*part+(i?setAside:0);
  balance+=(i?income:0)-out;
  return{start:p.start,balance,out,bills};
 });
}

export function calmIndex(income:number,monthlyCost:number,emergency:number,debts:number){
 if(income<=0||monthlyCost<=0)return null;
 const months=emergency/monthlyCost,debtRatio=debts/income,saving=(income-monthlyCost)/income;
 const clamp=(n:number)=>Math.max(0,Math.min(1,n));
 const score=Math.round(50*clamp(months/6)+25*clamp(1-debtRatio/.4)+25*clamp(saving/.2));
 const next=saving<=0?'Le uscite superano le entrate: parti dalle spese variabili.':months<3?'Porta il fondo di emergenza ad almeno 3 mesi di spese.':debtRatio>.3?'Le rate pesano molto: evita nuovi finanziamenti.':months<6?'Continua a far crescere il fondo di emergenza fino a 6 mesi.':'Basi solide: puoi dare più spazio a obiettivi e investimenti.';
 return{score,months,debtRatio,saving,next};
}
