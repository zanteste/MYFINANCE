'use client';
import {useState} from 'react';
import {deleteAccount} from './auth/actions';

export function AccountDeletionPanel(){
 const [error,setError]=useState(false);
 return <section className="card mb-4 border border-[#553330] p-5"><h2 className="text-sm font-medium text-[#ff9a91]">Elimina account e dati cloud</h2><p className="mt-1 max-w-3xl text-xs leading-5 text-[#929292]">Elimina l’account autenticato e tutti i dati cloud collegati. L’operazione è definitiva; i backup JSON e i dati locali già salvati sul dispositivo non vengono cancellati.</p>{error&&<p role="alert" className="mt-3 text-xs text-[#ff9a91]">Eliminazione non riuscita. Nessun dato è stato rimosso.</p>}<button className="btn mt-3 border-[#70413c] text-[#ff9a91]" onClick={async()=>{if(!confirm('Eliminare definitivamente l’account e tutti i dati cloud? I backup e l’archivio locale resteranno sul dispositivo.'))return;setError(false);const result=await deleteAccount();if(!result.ok)setError(true)}}>Elimina account</button></section>
}
