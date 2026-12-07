import {redirect} from 'next/navigation';
import {ArrowRight,ChartNoAxesCombined,LockKeyhole,ShieldCheck,Sparkles} from 'lucide-react';
import {signIn,signUp,requestPasswordReset} from '@/app/auth/actions';
import {isSupabaseConfigured} from '@/lib/supabase/config';
import {AuthPasswordInput,AuthSubmitButton} from './auth-form-controls';

const messages:Record<string,string>={
 credentials:'Email o password non corretti. Controlla i dati e riprova.',
 password:'La password deve contenere almeno 8 caratteri.',
 signup:'Non è stato possibile creare l’account. Controlla i dati e riprova.',
 recovery:'Non è stato possibile inviare il link. Verifica l’indirizzo e riprova.',
 callback:'Il link non è valido o è scaduto. Richiedine uno nuovo.',
 checkEmail:'Quasi fatto: controlla la posta per confermare il tuo indirizzo.',
 recoverySent:'Se l’indirizzo è registrato, riceverai un link per reimpostare la password.',
 accountDeleted:'Account e dati cloud eliminati. Le copie locali restano sul dispositivo.'
};

export default async function LoginPage({searchParams}:{searchParams:Promise<{error?:string;notice?:string}>}){
 if(!isSupabaseConfigured())redirect('/');
 const params=await searchParams;
 const notice=params.notice==='check-email'?messages.checkEmail:params.notice==='recovery-sent'?messages.recoverySent:params.notice==='account-deleted'?messages.accountDeleted:undefined;
 const error=params.error?messages[params.error]:undefined;

 return <main className="auth-screen">
  <div aria-hidden="true" className="auth-ambient auth-ambient-one"/>
  <div aria-hidden="true" className="auth-ambient auth-ambient-two"/>
  <div className="auth-shell">
   <section className="auth-intro" aria-label="MYFINANCE">
    <a className="auth-brand" href="/login" aria-label="MYFINANCE, pagina di accesso">
     <span className="auth-brand-mark"><ChartNoAxesCombined size={22} strokeWidth={2.2}/></span>
     <span className="auth-brand-name">MYFINANCE</span>
    </a>
    <div className="auth-intro-copy">
     <span className="auth-kicker"><Sparkles size={14}/> FINANZA, CON PIÙ CHIAREZZA</span>
     <h2>Il controllo delle tue finanze.</h2>
     <p>Un unico spazio per tenere sotto controllo spese, obiettivi e investimenti, con una visione sempre chiara.</p>
     <div className="auth-visual" aria-hidden="true">
      <div className="auth-visual-orbit orbit-outer"/><div className="auth-visual-orbit orbit-inner"/>
      <span className="auth-visual-core"><ChartNoAxesCombined size={29}/></span>
      <span className="auth-visual-chip chip-top"><i/> Spese sotto controllo</span>
      <span className="auth-visual-chip chip-bottom"><i/> Obiettivi, un passo alla volta</span>
     </div>
    </div>
    <div className="auth-intro-foot"><span className="auth-status-dot"/> Il tuo spazio finanziario, sempre con te</div>
   </section>

   <section className="auth-card" aria-labelledby="welcome-title">
    <div className="auth-card-heading">
     <span className="auth-card-eyebrow">ACCESSO PERSONALE</span>
     <h1 id="welcome-title">Bentornato</h1>
     <p>Accedi al tuo spazio MYFINANCE.</p>
    </div>

    {(notice||error)&&<p id="auth-feedback" className={`auth-feedback ${error?'is-error':'is-success'}`} role={error?'alert':'status'} aria-live="polite">{error||notice}</p>}

    <form action={signIn} className="auth-form">
     <label className="auth-label" htmlFor="login-email">Email</label>
     <input className="auth-input" id="login-email" name="email" type="email" autoComplete="email" placeholder="nome@esempio.it" required aria-describedby={error?'auth-feedback':undefined}/>
     <label className="auth-label" htmlFor="login-password">Password</label>
     <AuthPasswordInput id="login-password" name="password" autoComplete="current-password" placeholder="Inserisci la password" required/>
     <AuthSubmitButton className="auth-button auth-button-primary" pendingText="Accesso in corso…">Accedi <ArrowRight size={17}/></AuthSubmitButton>
    </form>
    <details className="auth-recovery"><summary>Password dimenticata?</summary><div className="auth-recovery-panel"><p>Inserisci la tua email e ti invieremo un link per reimpostare la password.</p><form action={requestPasswordReset}><label className="auth-label" htmlFor="recovery-email">Email</label><input className="auth-input" id="recovery-email" name="email" type="email" autoComplete="email" placeholder="nome@esempio.it" required/><AuthSubmitButton className="auth-button auth-button-secondary" pendingText="Invio in corso…">Invia link di recupero <ArrowRight size={16}/></AuthSubmitButton></form></div></details>

    <div className="auth-divider"><span>NUOVO SU MYFINANCE?</span></div>
    <section className="auth-signup" aria-labelledby="signup-title">
     <h2 id="signup-title">Crea il tuo account</h2>
     <p>Inizia a organizzare le tue finanze in pochi passaggi.</p>
     <form action={signUp} className="auth-form auth-signup-form">
      <label className="auth-label" htmlFor="signup-email">Email</label>
      <input className="auth-input" id="signup-email" name="email" type="email" autoComplete="email" placeholder="nome@esempio.it" required/>
      <label className="auth-label" htmlFor="signup-password">Password <span>· almeno 8 caratteri</span></label>
      <AuthPasswordInput id="signup-password" name="password" autoComplete="new-password" placeholder="Crea una password" minLength={8} required/>
      <AuthSubmitButton className="auth-button auth-button-secondary" pendingText="Creazione account…">Crea account <ArrowRight size={16}/></AuthSubmitButton>
     </form>
    </section>

    <div className="auth-privacy"><ShieldCheck size={17}/><p><strong>I tuoi dati restano tuoi.</strong> Le informazioni sono protette e visibili solo a te.</p></div>
    <div className="auth-secure-note"><LockKeyhole size={13}/> Connessione protetta · Spazio finanziario privato</div>
   </section>
  </div>
 </main>;
}
