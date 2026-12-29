'use client';
import {useEffect,useState} from 'react';
import {Area,AreaChart,CartesianGrid,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {calmIndex,forecast,planBase} from '@/lib/plan';
import type {FinanceData} from '@/lib/store';

const money=(n:number)=>new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}).format(n);
const month=(d:Date)=>new Intl.DateTimeFormat('it-IT',{month:'short',year:'2-digit'}).format(d);
type Choices={income?:number;variable?:number;emergency?:number;goals?:number;invest?:number};

export function PlanPage({data,userId,demo}:{data:FinanceData;userId?:string;demo:boolean}){
 const today=new Date(),base=planBase(data,today),key=`myfinance-plan:${demo?'demo':userId||'local'}`;
 const [choices,setChoices]=useState<Choices>({});
 useEffect(()=>{try{setChoices(JSON.parse(localStorage.getItem(key)||'{}'))}catch{setChoices({})}},[key]);
 const set=(k:keyof Choices,v:string)=>setChoices(c=>{const next={...c,[k]:v===''?undefined:Math.max(0,Number(v))};try{localStorage.setItem(key,JSON.stringify(next))}catch{}return next});
 const income=choices.income??Math.round(base.income),variable=choices.variable??Math.round(base.variable);
 const gap=Math.max(0,data.emergencyGoal-base.emergency);
 const room=Math.max(0,income-base.fixed-base.debts-variable);
 const emergency=choices.emergency??Math.round(Math.min(gap,income*.1,room));
 const goals=choices.goals??0,invest=choices.invest??base.plans;
 const spendable=income-base.fixed-base.debts-emergency-goals-invest;
 const calm=calmIndex(income,base.fixed+base.debts+variable,base.emergency,base.debts);
 const rows=forecast(data,today,income,variable,emergency+invest).map(r=>({...r,name:month(r.start)}));
 const tight=rows.filter(r=>r.balance<r.out*.5);
 const input=(label:string,k:keyof Choices,value:number)=><label className="flex items-center justify-between gap-3 py-2 text-sm"><span>{label}</span><input className="field !w-32 text-right" type="number" inputMode="decimal" min="0" value={choices[k]??Math.round(value)} onChange={e=>set(k,e.target.value)}/></label>;
 const line=(label:string,value:number)=><div className="row flex justify-between py-3 text-sm"><span>{label}</span><b>{money(value)}</b></div>;
 return <div className="space-y-4">
  <h1 className="text-2xl font-semibold">Piano</h1>
  <section className="card p-5"><h2 className="text-sm font-medium">Indice di tranquillità</h2>
   {calm?<><div className="mt-2 text-4xl font-bold">{calm.score}<span className="text-base font-normal"> / 100</span></div><div className="mt-2 h-2 rounded-full bg-[#eef1f7]"><div className="h-2 rounded-full bg-[#2f5bea]" style={{width:`${calm.score}%`}}/></div>
   <p className="mt-3 text-sm">{calm.months.toFixed(1)} mesi di autonomia · rate al {Math.round(calm.debtRatio*100)}% delle entrate · margine {Math.round(calm.saving*100)}%</p><p className="mt-2 text-sm font-medium">{calm.next}</p></>:<p className="mt-2 text-sm">Inserisci entrate e spese nel piano qui sotto per calcolarlo.</p>}
   {!data.emergencyAccountId&&<p className="mt-2 text-xs">Scegli il conto del fondo di emergenza nella sezione Risparmio, altrimenti conta zero.</p>}
  </section>
  <section className="card p-5"><h2 className="text-sm font-medium">Piano dello stipendio</h2><p className="mt-1 text-xs">{base.months?`Proposta basata su ${base.months} periodi conclusi.`:'Manca uno storico: inserisci tu i valori.'} Puoi modificare le cifre.</p>
   {input('Entrate del mese','income',income)}
   {line('Spese ricorrenti (media mensile)',base.fixed)}{line('Rate dei debiti',base.debts)}
   {input('Fondo di emergenza','emergency',emergency)}{input('Obiettivi','goals',goals)}{input('Investimenti','invest',invest)}
   <div className="mt-3 rounded-xl bg-[#eef1f7] p-4"><div className="text-sm">{spendable<0?'Mancano':'Puoi spendere in questo periodo'}</div><div className={`text-3xl font-bold ${spendable<0?'text-[#ff453a]':''}`}>{money(Math.abs(spendable))}</div></div>
  </section>
  <section className="card p-5"><h2 className="text-sm font-medium">Prossimi 12 mesi</h2><p className="mt-1 text-xs">Saldo stimato dei conti, fondo di emergenza escluso.</p>
   {input('Spese variabili al mese','variable',variable)}
   <div className="mt-3 h-56"><ResponsiveContainer width="100%" height="100%"><AreaChart data={rows}><CartesianGrid vertical={false} stroke="#e2e6ef"/><XAxis dataKey="name" tickLine={false} axisLine={false} tick={{fontSize:11}}/><YAxis width={44} tickLine={false} axisLine={false} tick={{fontSize:11}} tickFormatter={v=>new Intl.NumberFormat('it-IT',{notation:'compact'}).format(v)}/><Tooltip formatter={v=>money(Number(v))}/><ReferenceLine y={0} stroke="#d9463b"/><Area dataKey="balance" name="Saldo" stroke="#2f5bea" strokeWidth={3} fill="#2f5bea22"/></AreaChart></ResponsiveContainer></div>
   <p className="mt-3 text-sm font-medium">{tight.length?`Mesi a rischio: ${tight.map(r=>r.name).join(', ')}`:'Nessun mese a rischio con queste ipotesi.'}</p>
  </section>
  <p className="text-xs">Stime basate sui dati inseriti e sulle tue ipotesi, non consulenza finanziaria.</p>
 </div>;
}
