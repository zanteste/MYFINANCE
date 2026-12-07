'use client';
import {useState} from 'react';
import {deleteAccount} from './auth/actions';

const errors:Record<string,string>={confirmation:'Inserisci la frase di conferma richiesta.',session:'Sessione non valida. Accedi di nuovo.',reauth:'Password non valida. La cancellazione non è stata eseguita.',delete:'Cancellazione non riuscita. Nessun dato è stato rimosso.'};
export function AccountDeletionPanel(){
 const [error,setError]=useState('');
 return <section className="card mb-4 border border-[#553330] p-5">
  <h2 className="text-sm font-medium text-[#ff9a91]">Elimina account e dati cloud</h2>
  <p className="mt-1 max-w-3xl text-xs leading-5 text-[#929292]">Operazione definitiva. Per confermarla, inserisci la password attuale e scrivi ELIMINA MYFINANCE. Il server verificherà di nuovo la tua identità. Backup JSON e dati locali già salvati sul dispositivo resteranno sul dispositivo.</p>
  {error&&<p role="alert" className="mt-3 text-xs text-[#ff9a91]">{errors[error]||errors.delete}</p>}
  <form action={async form=>{setError('');if(!window.confirm('Eliminare definitivamente l’account e tutti i dati cloud?'))return;const result=await deleteAccount(form);if(!result.ok)setError(result.reason||'delete')}} className="mt-4 grid max-w-xl gap-3 sm:grid-cols-2">
   <label className="block space-y-1.5 text-xs text-[#aaa]">Password attuale<input className="field" name="password" type="password" autoComplete="current-password" required/></label>
   <label className="block space-y-1.5 text-xs text-[#aaa]">Scrivi ELIMINA MYFINANCE<input className="field" name="confirmation" autoComplete="off" required/></label>
   <button className="btn border-[#70413c] text-[#ff9a91] sm:col-span-2">Elimina account e dati cloud</button>
  </form>
 </section>
}
