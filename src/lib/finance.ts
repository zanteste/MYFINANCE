// Use integer cents at formula boundaries to avoid binary floating point drift.
export type FinancialEntry={type:'income'|'expense'|'transfer'|'investment'|'saving'|'debt';amount:number;personalAmount?:number;interest?:number};
export function cents(value:number){return Math.round(value*100)}
export function euros(valueInCents:number){return valueInCents/100}
export function netWorth(cash:number,investments:number,debt:number){return cents(cash)+cents(investments)-cents(debt)}
export function savingsRate(income:number,expense:number){const i=cents(income);return i>0?Math.round(((i-cents(expense))/i)*10000)/100:0}
export function personalExpense(total:number,sharePercent:number){return euros(Math.round(cents(total)*sharePercent)/100)}
export function summarizeTransactions(entries:FinancialEntry[]){let income=0,expenses=0,investments=0,savings=0,debtInterest=0;for(const entry of entries){const amount=cents(entry.amount);switch(entry.type){case'income':income+=amount;break;case'expense':expenses+=cents(entry.personalAmount??entry.amount);break;case'investment':investments+=amount;break;case'saving':savings+=amount;break;case'debt':debtInterest+=cents(entry.interest??0);break;case'transfer':break;}}return{income:euros(income),expenses:euros(expenses+debtInterest),investments:euros(investments),savings:euros(savings),debtInterest:euros(debtInterest)}}
