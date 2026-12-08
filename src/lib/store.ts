import {defaultPaySettings,type PaySettings} from './pay-period.ts';
import type {RecurringOccurrence,RecurringPayment} from './recurring.ts';
export type Tx={id:string;description:string;amount:number;date:string;type:'income'|'expense'|'transfer'|'investment'|'saving'|'debt';category:string;account:string;toAccount?:string;note:string;shared:boolean;personalShare:number;periodKey?:string;recurring?:string;recurringPaymentId?:string;recurringDueDate?:string;expectedAmount?:number;principal?:number;interest?:number};
export type Account={id:string;name:string;type:string;openingBalance:number;balance:number;updatedAt:string};
export type Plan={id:string;name:string;amount:number;frequency:string;nextDate:string;status:string;paid:number;accountId?:string};
export type FinanceData={transactions:Tx[];accounts:Account[];settings:PaySettings;emergencyGoal:number;emergencyBalance:number;emergencyAccountId:string|null;budget:number;warningPercent:number;financialYearStartMonth:number;categoryBudgets:Record<string,number>;investmentValue:number;investmentPaid:number;plans:Plan[];debts:{id:string;name:string;initial:number;remaining:number;installment:number;tan:number;taeg:number;months:number;start:string}[];funds:{id:string;name:string;goal:number;balance:number;due:string}[];recurringPayments:RecurringPayment[];recurringOccurrences:RecurringOccurrence[]};
const today=()=>new Date().toISOString().slice(0,10);
export const initialData:FinanceData={transactions:[],accounts:[],settings:defaultPaySettings,emergencyGoal:6000,emergencyBalance:0,emergencyAccountId:null,budget:1800,warningPercent:80,financialYearStartMonth:0,categoryBudgets:{},investmentValue:0,investmentPaid:0,plans:[{id:'world',name:'MSCI World',amount:40,frequency:'Mensile',nextDate:'',status:'Attivo',paid:0},{id:'bonds',name:'Global Aggregate Bond',amount:10,frequency:'Mensile',nextDate:'',status:'Attivo',paid:0},{id:'india',name:'FTSE India',amount:10,frequency:'Mensile',nextDate:'',status:'Attivo',paid:0}],debts:[],funds:[],recurringPayments:[],recurringOccurrences:[]};
type JsonRecord=Record<string,unknown>;
const isRecord=(value:unknown):value is JsonRecord=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value);
const fail=(field:string):never=>{throw new Error(`Backup o dati cloud non validi: ${field}.`)};
function requiredString(value:unknown,field:string){if(typeof value!=='string'||value.trim()==='')fail(field);return value as string}
function validDate(value:unknown,field:string,allowEmpty=false){if(allowEmpty&&value==='')return '';if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))fail(field);const d=new Date(`${value}T12:00:00`);if(Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==value)fail(field);return value as string}
function numeric(value:unknown,field:string,min=-Infinity,max=Infinity,integer=false){if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||(integer&&!Number.isInteger(value)))fail(field);return value as number}
function record(value:unknown,field:string):JsonRecord{if(!isRecord(value))fail(field);return value as JsonRecord}
function array(value:unknown,field:string):unknown[]{if(!Array.isArray(value)||value.length>100000)fail(field);return value as unknown[]}
function parseAccount(value:unknown,index:number):Account{const x=record(value,`accounts[${index}]`);return{id:requiredString(x.id,`accounts[${index}].id`),name:requiredString(x.name,`accounts[${index}].name`),type:requiredString(x.type,`accounts[${index}].type`),openingBalance:numeric(x.openingBalance,`accounts[${index}].openingBalance`),balance:numeric(x.balance,`accounts[${index}].balance`),updatedAt:validDate(x.updatedAt,`accounts[${index}].updatedAt`)}}
const transactionTypes=new Set<Tx['type']>(['income','expense','transfer','investment','saving','debt']);
function parseTransaction(value:unknown,index:number):Tx{
 const x=record(value,`transactions[${index}]`);
 const type=requiredString(x.type,`transactions[${index}].type`) as Tx['type'];
 if(!transactionTypes.has(type))fail(`transactions[${index}].type`);
 const amount=numeric(x.amount,`transactions[${index}].amount`,0);
 const personalShare=numeric(x.personalShare,`transactions[${index}].personalShare`,0,amount);
 if(typeof x.shared!=='boolean')fail(`transactions[${index}].shared`);
 if(typeof x.note!=='string')fail(`transactions[${index}].note`);
 const optionalNumber=(key:'expectedAmount'|'principal'|'interest')=>x[key]===undefined?undefined:numeric(x[key],`transactions[${index}].${key}`,0);
 return{
  id:requiredString(x.id,`transactions[${index}].id`),
  description:requiredString(x.description,`transactions[${index}].description`),amount,
  date:validDate(x.date,`transactions[${index}].date`),type,
  category:requiredString(x.category,`transactions[${index}].category`),
  account:requiredString(x.account,`transactions[${index}].account`),
  toAccount:x.toAccount===undefined?undefined:requiredString(x.toAccount,`transactions[${index}].toAccount`),
  note:x.note as string,shared:x.shared as boolean,personalShare,
  periodKey:x.periodKey===undefined?undefined:requiredString(x.periodKey,`transactions[${index}].periodKey`),
  recurring:x.recurring===undefined?undefined:requiredString(x.recurring,`transactions[${index}].recurring`),
  recurringPaymentId:x.recurringPaymentId===undefined?undefined:requiredString(x.recurringPaymentId,`transactions[${index}].recurringPaymentId`),
  recurringDueDate:x.recurringDueDate===undefined?undefined:validDate(x.recurringDueDate,`transactions[${index}].recurringDueDate`),
  expectedAmount:optionalNumber('expectedAmount'),principal:optionalNumber('principal'),interest:optionalNumber('interest')
 };
}
function parsePayment(value:unknown,index:number):RecurringPayment{const x=record(value,`recurringPayments[${index}]`),frequency=requiredString(x.frequency,`recurringPayments[${index}].frequency`);if(!['weekly','monthly','quarterly','annual'].includes(frequency))fail(`recurringPayments[${index}].frequency`);if(typeof x.active!=='boolean')fail(`recurringPayments[${index}].active`);return{id:requiredString(x.id,`recurringPayments[${index}].id`),description:requiredString(x.description,`recurringPayments[${index}].description`),expectedAmount:numeric(x.expectedAmount,`recurringPayments[${index}].expectedAmount`,0.01),frequency:frequency as RecurringPayment['frequency'],nextDue:validDate(x.nextDue,`recurringPayments[${index}].nextDue`),accountId:requiredString(x.accountId,`recurringPayments[${index}].accountId`),category:requiredString(x.category,`recurringPayments[${index}].category`),reminderDaysBefore:numeric(x.reminderDaysBefore,`recurringPayments[${index}].reminderDaysBefore`,0,60,true),active:x.active as boolean}}
function parseOccurrence(value:unknown,index:number):RecurringOccurrence{const x=record(value,`recurringOccurrences[${index}]`);if(x.status!=='confirmed'&&x.status!=='skipped')fail(`recurringOccurrences[${index}].status`);const expectedAmount=numeric(x.expectedAmount,`recurringOccurrences[${index}].expectedAmount`,0.01),actualAmount=x.actualAmount===undefined?undefined:numeric(x.actualAmount,`recurringOccurrences[${index}].actualAmount`,0.01);if((x.status==='confirmed')!== (actualAmount!==undefined))fail(`recurringOccurrences[${index}].actualAmount`);return{id:requiredString(x.id,`recurringOccurrences[${index}].id`),paymentId:requiredString(x.paymentId,`recurringOccurrences[${index}].paymentId`),dueDate:validDate(x.dueDate,`recurringOccurrences[${index}].dueDate`),expectedAmount,actualAmount,transactionId:x.transactionId===undefined?undefined:requiredString(x.transactionId,`recurringOccurrences[${index}].transactionId`),status:x.status as RecurringOccurrence['status'],confirmedAt:validDate(x.confirmedAt,`recurringOccurrences[${index}].confirmedAt`)}}
export function parseFinanceData(value:unknown):FinanceData{
 if(!isRecord(value))fail('oggetto principale');
 const object=value as JsonRecord;
 if(new TextEncoder().encode(JSON.stringify(object)).byteLength>5_242_880)fail('dimensione massima 5 MB superata');
 for(const reserved of ['user_id','owner_id','userId','ownerId'])if(reserved in object)fail(`campo proprietario non ammesso (${reserved})`);
 const raw=object;
 if(!Array.isArray(raw.accounts)||!Array.isArray(raw.transactions))throw new Error('Backup non riconosciuto: mancano conti o movimenti.');
 const accounts=array(raw.accounts,'accounts').map(parseAccount);
 const transactions=array(raw.transactions,'transactions').map(parseTransaction);
 if(raw.settings!==undefined&&!isRecord(raw.settings))fail('settings');
 const settingsRaw=isRecord(raw.settings)?raw.settings:{};
 if(settingsRaw.holidays!==undefined&&!Array.isArray(settingsRaw.holidays))fail('settings.holidays');
 if(settingsRaw.overrides!==undefined&&!isRecord(settingsRaw.overrides))fail('settings.overrides');
 const settings:PaySettings={...defaultPaySettings,...settingsRaw,holidays:(settingsRaw.holidays??defaultPaySettings.holidays) as string[],overrides:(settingsRaw.overrides??defaultPaySettings.overrides) as Record<string,string>};
 numeric(settings.payDay,'settings.payDay',1,31,true);
 if(typeof settings.advanceWeekends!=='boolean'||typeof settings.advanceHolidays!=='boolean')fail('settings weekend/festività');
 settings.holidays.forEach((d,i)=>validDate(d,`settings.holidays[${i}]`));
 for(const [date,override] of Object.entries(settings.overrides)){validDate(date,'settings.overrides.data nominale');validDate(override,'settings.overrides.data effettiva')}
 const data={...initialData,...raw,accounts,transactions,settings,
  emergencyGoal:numeric(raw.emergencyGoal??initialData.emergencyGoal,'emergencyGoal',0),
  emergencyBalance:numeric(raw.emergencyBalance??initialData.emergencyBalance,'emergencyBalance',0),
  emergencyAccountId:raw.emergencyAccountId===undefined||raw.emergencyAccountId===null?null:requiredString(raw.emergencyAccountId,'emergencyAccountId'),
  budget:numeric(raw.budget??initialData.budget,'budget',0),
  warningPercent:numeric(raw.warningPercent??initialData.warningPercent,'warningPercent',1,100),
  financialYearStartMonth:numeric(raw.financialYearStartMonth??initialData.financialYearStartMonth,'financialYearStartMonth',0,11,true),
  investmentValue:numeric(raw.investmentValue??initialData.investmentValue,'investmentValue',0),
  investmentPaid:numeric(raw.investmentPaid??initialData.investmentPaid,'investmentPaid',0),
  recurringPayments:array(raw.recurringPayments??[],'recurringPayments').map(parsePayment),
  recurringOccurrences:array(raw.recurringOccurrences??[],'recurringOccurrences').map(parseOccurrence)} as FinanceData;
 const ids=new Set<string>();for(const account of accounts){if(ids.has(account.id))fail('ID conto duplicato');ids.add(account.id)}
 const transactionIds=new Set<string>();for(const tx of transactions){if(transactionIds.has(tx.id))fail('ID movimento duplicato');transactionIds.add(tx.id)}
 const budgetRecord=record(raw.categoryBudgets??initialData.categoryBudgets,'categoryBudgets');
 for(const [category,amount] of Object.entries(budgetRecord)){requiredString(category,'categoryBudgets.categoria');numeric(amount,`categoryBudgets.${category}`,0)}
 data.categoryBudgets=budgetRecord as Record<string,number>;
 const plans=array(raw.plans??initialData.plans,'plans');for(const [i,v] of plans.entries()){const p=record(v,`plans[${i}]`);for(const k of ['id','name','frequency','status'])requiredString(p[k],`plans[${i}].${k}`);validDate(p.nextDate,`plans[${i}].nextDate`,true);numeric(p.amount,`plans[${i}].amount`,0);numeric(p.paid,`plans[${i}].paid`,0)}
 const debts=array(raw.debts??initialData.debts,'debts');for(const [i,v] of debts.entries()){const d=record(v,`debts[${i}]`);requiredString(d.id,`debts[${i}].id`);requiredString(d.name,`debts[${i}].name`);for(const k of ['initial','remaining','installment','tan','taeg'])numeric(d[k],`debts[${i}].${k}`,0);numeric(d.months,`debts[${i}].months`,0,Number.MAX_SAFE_INTEGER,true);validDate(d.start,`debts[${i}].start`,true)}
 const funds=array(raw.funds??initialData.funds,'funds');for(const [i,v] of funds.entries()){const f=record(v,`funds[${i}]`);requiredString(f.id,`funds[${i}].id`);requiredString(f.name,`funds[${i}].name`);numeric(f.goal,`funds[${i}].goal`,0);numeric(f.balance,`funds[${i}].balance`,0);validDate(f.due,`funds[${i}].due`,true)}
 if(data.emergencyAccountId!==null&&!accounts.some(account=>account.id===data.emergencyAccountId))fail("conto fondo emergenza non trovato");

 for(const payment of data.recurringPayments)if(!accounts.some(account=>account.id===payment.accountId))fail(`conto pagamento ricorrente non trovato (${payment.id})`);
 const paymentIds=new Set<string>();for(const payment of data.recurringPayments){if(paymentIds.has(payment.id))fail('ID pagamento ricorrente duplicato');paymentIds.add(payment.id)}
 const occurrenceKeys=new Set<string>();for(const occurrence of data.recurringOccurrences){const key=`${occurrence.paymentId}:${occurrence.dueDate}`;if(occurrenceKeys.has(key))fail('ricorrenza duplicata per data');occurrenceKeys.add(key)}
 return data;
}
const KEY='myfinance-v1',USER_KEY_PREFIX='myfinance-v1:user:',LEGACY_OWNER_KEY='myfinance-v1:legacy-owner',DEMO_KEY='myfinance-demo-v1',MODE_KEY='myfinance-storage-mode';
export type StorageMode='real'|'demo';
const userKey=(userId:string)=>`${USER_KEY_PREFIX}${encodeURIComponent(userId)}`;
export function loadStorageMode():StorageMode{return typeof window!=='undefined'&&localStorage.getItem(MODE_KEY)==='demo'?'demo':'real'}
export function loadData(mode:StorageMode='real',userId?:string):FinanceData{if(typeof window==='undefined')return initialData;try{const key=mode==='demo'?DEMO_KEY:userId?userKey(userId):KEY,x=localStorage.getItem(key);return x?parseFinanceData(JSON.parse(x)):initialData}catch{return initialData}}
export function saveData(d:FinanceData,mode:StorageMode='real',userId?:string){const key=mode==='demo'?DEMO_KEY:userId?userKey(userId):KEY;localStorage.setItem(key,JSON.stringify(d));localStorage.setItem(MODE_KEY,mode)}
export function activateStorageMode(mode:StorageMode){localStorage.setItem(MODE_KEY,mode)}
export function removeDemoData(){localStorage.removeItem(DEMO_KEY);localStorage.setItem(MODE_KEY,'real')}
export function hasUserData(userId:string):boolean{return typeof window!=='undefined'&&Boolean(userId)&&localStorage.getItem(userKey(userId))!==null}
/** True when the old browser-wide archive exists and this account has no scoped copy. */
export function hasLegacyDataToMigrate(userId:string):boolean{if(typeof window==='undefined'||!userId||localStorage.getItem(KEY)===null||localStorage.getItem(userKey(userId))!==null)return false;const assignedOwner=localStorage.getItem(LEGACY_OWNER_KEY);return assignedOwner===null||assignedOwner===userId}
/** Copies (never moves) the unscoped archive after caller confirmation; refuses to overwrite an account archive. */
export function migrateLegacyDataToUser(userId:string,confirmed:boolean):{status:'migrated'|'missing'|'already-exists'|'confirmation-required'|'belongs-to-another-account';data?:FinanceData}{
 if(typeof window==='undefined'||!userId) return{status:'missing'};
 if(!confirmed)return{status:'confirmation-required'};
 const assignedOwner=localStorage.getItem(LEGACY_OWNER_KEY);if(assignedOwner!==null&&assignedOwner!==userId)return{status:'belongs-to-another-account'};
 const scopedKey=userKey(userId),existing=localStorage.getItem(scopedKey);
 if(existing!==null)return{status:'already-exists',data:parseFinanceData(JSON.parse(existing))};
 const legacy=localStorage.getItem(KEY);if(legacy===null)return{status:'missing'};
 const data=parseFinanceData(JSON.parse(legacy));
 localStorage.setItem(LEGACY_OWNER_KEY,userId);
 localStorage.setItem(scopedKey,JSON.stringify(data));
 return{status:'migrated',data};
}
export const expenseCategories=['Casa','Bollette','Alimentari','Trasporti','Auto','Salute','Shopping','Abbigliamento','Ristoranti','Tempo libero','Abbonamenti','Viaggi','Regali','Imprevisti','Rate','Altro'];
export const incomeCategories=['Stipendio','Tredicesima','Quattordicesima','Rimborsi','Entrate extra','Interessi','Altro'];
