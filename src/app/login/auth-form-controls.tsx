'use client';

import {useState,type ReactNode} from 'react';
import {Eye,EyeOff,LoaderCircle} from 'lucide-react';
import {useFormStatus} from 'react-dom';

type PasswordInputProps={id:string;name:string;autoComplete:string;placeholder:string;required?:boolean;minLength?:number};

export function AuthPasswordInput({id,name,autoComplete,placeholder,required,minLength}:PasswordInputProps){
 const [visible,setVisible]=useState(false);
 return <span className="auth-password-wrap">
  <input className="auth-input auth-password-input" id={id} name={name} type={visible?'text':'password'} autoComplete={autoComplete} placeholder={placeholder} required={required} minLength={minLength}/>
  <button className="auth-password-toggle" type="button" onClick={()=>setVisible(value=>!value)} aria-label={visible?'Nascondi password':'Mostra password'} aria-pressed={visible} aria-controls={id}>
   {visible?<EyeOff size={17}/>:<Eye size={17}/>}
  </button>
 </span>;
}

export function AuthSubmitButton({children,className,pendingText}:{children:ReactNode;className:string;pendingText:string}){
 const {pending}=useFormStatus();
 return <button className={className} type="submit" disabled={pending} aria-busy={pending}>
  {pending?<><LoaderCircle className="auth-spinner" size={17}/>{pendingText}</>:children}
 </button>;
}
