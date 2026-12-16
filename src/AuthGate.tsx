import { useEffect, useState } from 'react'
import type { ReactNode, FormEvent } from 'react'
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, setPersistence, browserLocalPersistence } from 'firebase/auth'
import { doc, onSnapshot } from 'firebase/firestore'
import { auth, db } from './firebase'
import './auth.css'

export function LogoutButton() {
  const [error, setError] = useState(false)
  return <button className="auth-logout" onClick={() => { void signOut(auth).catch(() => setError(true)) }}>{error ? 'Tentar sair novamente' : 'Sair'}</button>
}
export function AuthGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<'loading'|'login'|'allowed'|'denied'|'error'>('loading')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    let stopDoc: (() => void) | undefined
    const stopAuth = onAuthStateChanged(auth, user => {
      stopDoc?.()
      if (!user) { setStatus('login'); return }
      setStatus('loading')
      stopDoc = onSnapshot(doc(db, 'administradores', user.uid), { includeMetadataChanges: true }, snapshot => {
        const data = snapshot.data()
        if (snapshot.metadata.fromCache) { setStatus('loading'); return }
        setStatus(snapshot.exists() && data?.ativo === true && data?.cargo === 'proprietario' ? 'allowed' : 'denied')
      }, () => setStatus('error'))
    }, () => setStatus('error'))
    return () => { stopAuth(); stopDoc?.() }
  }, [])
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage('')
    try { await setPersistence(auth, browserLocalPersistence); await signInWithEmailAndPassword(auth, email.trim(), password); setPassword('') }
    catch { setMessage('Não foi possível entrar. Confira suas credenciais e conexão.') }
    finally { setBusy(false) }
  }
  async function reset() {
    if (!email.trim()) { setMessage('Informe seu e-mail para recuperar a senha.'); return }
    setBusy(true); setMessage('')
    try { await sendPasswordResetEmail(auth, email.trim()); setMessage('Se a conta estiver disponível, você receberá as instruções por e-mail.') }
    catch { setMessage('Não foi possível solicitar a recuperação. Confira o e-mail e tente novamente.') }
    finally { setBusy(false) }
  }
  if (status === 'allowed') return <>{children}</>
  return <main className="auth-screen"><section className="auth-card"><div className="auth-brand">Borali</div><p className="auth-caption">CENTRAL ADMINISTRATIVA</p>
    {status === 'login' ? <form onSubmit={login}><h1>Bem-vindo de volta</h1><p>Acesse sua central de gestão.</p><label htmlFor="admin-email">E-mail</label><input id="admin-email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)}/><label htmlFor="admin-password">Senha</label><input id="admin-password" type={visible?'text':'password'} autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)}/><button type="button" className="auth-link" onClick={() => setVisible(v => !v)}>{visible?'Ocultar senha':'Mostrar senha'}</button><button className="auth-primary" disabled={busy}>{busy?'Aguarde…':'Entrar no painel'}</button><button type="button" className="auth-link" disabled={busy} onClick={() => void reset()}>Esqueci minha senha</button></form> : <><h1>{status==='loading'?'Verificando acesso…':status==='denied'?'Acesso não autorizado':'Falha na verificação'}</h1><p>{status==='loading'?'Aguardando confirmação do servidor.':status==='denied'?'Esta conta não possui autorização ativa de proprietário.':'Confira a conexão e as regras do Firestore.'}</p><LogoutButton/><button className="auth-link" onClick={() => window.location.reload()}>Tentar novamente</button></>}
    {message && <p role="status">{message}</p>}<p className="auth-caption">Ambiente privado · Acesso restrito</p></section></main>
}
