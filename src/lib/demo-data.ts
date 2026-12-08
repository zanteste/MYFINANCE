import {defaultPaySettings,effectivePayday,periodForDate} from './pay-period.ts';
import type {Account,FinanceData,Tx} from './store.ts';
import {nextOccurrence,type RecurringOccurrence,type RecurringPayment} from './recurring.ts';

const iso=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const clampDay=(year:number,month:number,day:number)=>new Date(year,month,Math.min(day,new Date(year,month+1,0).getDate()),12);

/** A self-contained, synthetic 12-month sample. It never reads or mutates real records. */
export function createDemoData(anchor=new Date()):FinanceData{
 const today=new Date(anchor.getFullYear(),anchor.getMonth(),anchor.getDate(),12),settings={...defaultPaySettings,holidays:[],overrides:{}};
 const accounts:Account[]=[
  {id:'demo-main',name:'Conto principale · DEMO',type:'Conto corrente',openingBalance:1400,balance:1400,updatedAt:iso(today)},
  {id:'demo-secondary',name:'Conto secondario · DEMO',type:'Conto corrente',openingBalance:900,balance:900,updatedAt:iso(today)},
  {id:'demo-savings',name:'Conto risparmio · DEMO',type:'Risparmio',openingBalance:4700,balance:4700,updatedAt:iso(today)},
  {id:'demo-broker',name:'Conto investimenti · DEMO',type:'Broker',openingBalance:1100,balance:1100,updatedAt:iso(today)},
 ];
 const txs:Tx[]=[];let serial=0,emergencyBalance=3000,debtRemaining=8500,investmentPaid=0;
 const add=(input:Omit<Tx,'id'>)=>{const dateObj=new Date(`${input.date}T12:00:00`);if(dateObj>today)return false;txs.push({...input,id:`demo-tx-${++serial}`,periodKey:periodForDate(dateObj,settings).key});return true};
 const months=Array.from({length:12},(_,i)=>new Date(today.getFullYear(),today.getMonth()-11+i,1,12));
 const plans=[{id:'world',name:'Vanguard FTSE All-World UCITS ETF',amount:40,frequency:'Mensile',nextDate:'',status:'Attivo',paid:0},{id:'bonds',name:'iShares Core Global Aggregate Bond',amount:10,frequency:'Mensile',nextDate:'',status:'Attivo',paid:0},{id:'india',name:'iShares MSCI India UCITS ETF',amount:10,frequency:'Mensile',nextDate:'',status:'Attivo',paid:0}];
 const expenses=[
  {day:2,description:'Affitto appartamento',amount:760,category:'Casa',account:'demo-main',note:'Canone mensile',recurring:'monthly'},
  {day:4,description:'Spesa supermercato',amount:91,category:'Alimentari',account:'demo-main',note:'Spesa settimanale',recurring:'weekly'},
  {day:8,description:'Spesa supermercato',amount:86,category:'Alimentari',account:'demo-main',note:'Spesa settimanale',recurring:'weekly'},
  {day:12,description:'Spesa supermercato',amount:98,category:'Alimentari',account:'demo-main',note:'Spesa settimanale',recurring:'weekly'},
  {day:18,description:'Spesa supermercato',amount:82,category:'Alimentari',account:'demo-main',note:'Spesa settimanale',recurring:'weekly'},
  {day:5,description:'Utenze luce e gas',amount:118,category:'Bollette',account:'demo-main',note:'Addebito periodico',recurring:'monthly'},
  {day:7,description:'Abbonamento internet e telefono',amount:39.9,category:'Abbonamenti',account:'demo-main',note:'Addebito mensile',recurring:'monthly'},
  {day:10,description:'Trasporto pubblico',amount:52,category:'Trasporti',account:'demo-secondary',note:'Abbonamento mensile',recurring:'monthly'},
  {day:13,description:'Cena fuori',amount:64,category:'Ristoranti',account:'demo-main',note:'Cena del fine settimana',recurring:''},
  {day:16,description:'Palestra',amount:42,category:'Salute',account:'demo-secondary',note:'Quota mensile',recurring:'monthly'},
  {day:19,description:'Shopping e casa',amount:87,category:'Shopping',account:'demo-main',note:'Acquisto occasionale',recurring:''},
  {day:22,description:'Cinema e tempo libero',amount:38,category:'Tempo libero',account:'demo-secondary',note:'Uscita serale',recurring:''},
 ] as const;
 for(const [index,month] of months.entries()){
  const y=month.getFullYear(),m=month.getMonth(),payday=effectivePayday(y,m,settings),payDate=iso(payday);
  add({description:'Stipendio · demo',amount:index%4===2?2680:2550,date:payDate,type:'income',category:'Stipendio',account:'demo-main',note:'Entrata fittizia dimostrativa',shared:false,personalShare:index%4===2?2680:2550,recurring:'monthly'});
  if(m===3)add({description:'Premio aziendale variabile (PAV)',amount:780,date:iso(clampDay(y,m,15)),type:'income',category:'Entrate extra',account:'demo-main',note:'Importo dimostrativo',shared:false,personalShare:780});
  if(m===11)add({description:'Tredicesima',amount:2100,date:iso(clampDay(y,m,15)),type:'income',category:'Tredicesima',account:'demo-main',note:'Importo dimostrativo',shared:false,personalShare:2100});
  if(m===6)add({description:'Rimborso spese',amount:145,date:iso(clampDay(y,m,20)),type:'income',category:'Rimborsi',account:'demo-main',note:'Rimborso occasionale dimostrativo',shared:false,personalShare:145});
  for(const item of expenses){const amount=item.description==='Spesa supermercato'?item.amount+((index+item.day)%4)*3:item.amount;add({description:item.description,amount,date:iso(clampDay(y,m,item.day)),type:'expense',category:item.category,account:item.account,note:item.note,shared:false,personalShare:amount,recurring:item.recurring||undefined})}
  if(index%3===0)add({description:'Weekend fuori città',amount:265, date:iso(clampDay(y,m,24)),type:'expense',category:'Viaggi',account:'demo-main',note:'Soggiorno e trasporti · demo',shared:false,personalShare:265});
  if(index%2===0)add({description:'Visita e farmacia',amount:58,date:iso(clampDay(y,m,25)),type:'expense',category:'Salute',account:'demo-main',note:'Spesa sanitaria · demo',shared:false,personalShare:58});
  add({description:'Rata prestito personale',amount:242,date:iso(clampDay(y,m,6)),type:'debt',category:'Rate',account:'demo-main',note:'Quota capitale 210 € · interessi 32 €',shared:false,personalShare:32,principal:210,interest:32,recurring:'monthly'});
  if(add({description:'Accantonamento fondo emergenza',amount:220,date:iso(clampDay(y,m,20)),type:'transfer',category:'Fondo emergenza',account:'demo-main',toAccount:'demo-savings',note:'Trasferimento dimostrativo',shared:false,personalShare:220,recurring:'monthly'}))emergencyBalance=Math.min(6000,emergencyBalance+110);
  if(txs.some(t=>t.type==='debt'&&t.date===iso(clampDay(y,m,6))))debtRemaining=Math.max(0,debtRemaining-210);
  add({description:'Risparmio obiettivo vacanze',amount:65,date:iso(clampDay(y,m,21)),type:'transfer',category:'Fondo programmato',account:'demo-main',toAccount:'demo-savings',note:'Accantonamento mensile · demo',shared:false,personalShare:65,recurring:'monthly'});
  if(index%3===1)add({description:'Giroconto verso conto secondario',amount:180,date:iso(clampDay(y,m,23)),type:'transfer',category:'Trasferimento',account:'demo-main',toAccount:'demo-secondary',note:'Gestione liquidità · demo',shared:false,personalShare:180});
  for(const plan of plans)if(add({description:`PAC · ${plan.name}`,amount:plan.amount,date:iso(clampDay(y,m,11)),type:'investment',category:'ETF',account:'demo-broker',note:'Acquisto periodico dimostrativo',shared:false,personalShare:plan.amount,recurring:'monthly'})){plan.paid+=plan.amount;investmentPaid+=plan.amount}
 }
 txs.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 const signed=(accountId:string)=>txs.reduce((sum,t)=>sum+(t.type==='income'&&t.account===accountId?t.amount:t.type==='transfer'?(t.account===accountId?-t.amount:t.toAccount===accountId?t.amount:0):['expense','debt','investment','saving'].includes(t.type)&&t.account===accountId?-t.amount:0),0);
 for(const account of accounts)account.balance=Number((account.openingBalance+signed(account.id)).toFixed(2));
 const completedPayments=txs.filter(t=>t.type==='debt').length;
 const recurringDefinitions=[{id:'demo-rent',description:'Affitto appartamento',expectedAmount:760,category:'Casa',accountId:'demo-main',reminderDaysBefore:5},{id:'demo-utilities',description:'Utenze luce e gas',expectedAmount:118,category:'Bollette',accountId:'demo-main',reminderDaysBefore:3},{id:'demo-internet',description:'Abbonamento internet e telefono',expectedAmount:39.9,category:'Abbonamenti',accountId:'demo-main',reminderDaysBefore:3},{id:'demo-transit',description:'Trasporto pubblico',expectedAmount:52,category:'Trasporti',accountId:'demo-secondary',reminderDaysBefore:2},{id:'demo-gym',description:'Palestra',expectedAmount:42,category:'Salute',accountId:'demo-secondary',reminderDaysBefore:2},{id:'demo-loan-payment',description:'Rata prestito personale',expectedAmount:242,category:'Rate',accountId:'demo-main',reminderDaysBefore:3}];
 const recurringOccurrences:RecurringOccurrence[]=[],recurringPayments:RecurringPayment[]=[];
 for(const definition of recurringDefinitions){const last=txs.filter(t=>t.description===definition.description).at(-1);if(!last)continue;recurringOccurrences.push({id:`${definition.id}:${last.date}`,paymentId:definition.id,dueDate:last.date,expectedAmount:definition.expectedAmount,actualAmount:last.amount,transactionId:last.id,status:'confirmed',confirmedAt:last.date});recurringPayments.push({...definition,frequency:'monthly',nextDue:nextOccurrence(last.date,'monthly'),active:true})}
 const data:FinanceData={transactions:txs,accounts,settings,budget:1900,warningPercent:80,financialYearStartMonth:0,categoryBudgets:{Casa:700,Bollette:120,Alimentari:380,Trasporti:100,Ristoranti:120,Shopping:100,Salute:75,'Tempo libero':70,Viaggi:180,Abbonamenti:50,Rate:250},emergencyGoal:6000,emergencyBalance,emergencyAccountId:null,investmentValue:Number((investmentPaid*1.065).toFixed(2)),investmentPaid,plans,debts:[{id:'demo-loan',name:'Prestito personale · DEMO',initial:12000,remaining:debtRemaining,installment:242,tan:4.2,taeg:4.8,months:36,start:iso(clampDay(today.getFullYear()-1,today.getMonth(),1))}],funds:[{id:'demo-vacation',name:'Vacanze',goal:1800,balance:Math.min(850,completedPayments*72),due:iso(clampDay(today.getFullYear(),today.getMonth()+4,1))},{id:'demo-car',name:'Manutenzione auto',goal:900,balance:420,due:iso(clampDay(today.getFullYear(),today.getMonth()+7,1))}],recurringPayments,recurringOccurrences};
 return data;
}
