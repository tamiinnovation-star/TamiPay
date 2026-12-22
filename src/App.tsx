import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase, supabaseEndpointHost } from './supabase'

type WalletInfo = { status: string; currency: string } | null

export default function App() {
  const [language, setLanguage] = useState<'English' | 'Hausa'>('English')
  const [session, setSession] = useState<Session | null>(null)
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [wallet, setWallet] = useState<WalletInfo>(null)
  const [walletChecked, setWalletChecked] = useState(false)
  const [connectionStatus, setConnectionStatus] = useState('Checking Supabase connection…')
  const hausa = language === 'Hausa'

  useEffect(() => {
    if (!supabase) { setConnectionStatus('Supabase configuration is missing'); return }
    let active = true
    fetch('https://avkijxvwfrxjexvxzvfj.supabase.co/auth/v1/health', { headers: { apikey: 'sb_publishable_K0Q9pRTUEnQpRNDSH_q4vg_mA4yb_G0' } })
      .then(async response => { if (active) setConnectionStatus(response.ok ? 'Supabase reachable (HTTP ' + response.status + ')' : 'Supabase responded with HTTP ' + response.status) })
      .catch(error => { if (active) setConnectionStatus('Connection failed: ' + (error instanceof Error ? error.message : 'Network request failed')) })
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setNotice('')
      setError('')
    })
    return () => { active = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let active = true
    async function loadWallet() {
      if (!supabase || !session?.user) {
        setWallet(null)
        setWalletChecked(false)
        return
      }
      setWalletChecked(false)
      const { data, error: queryError } = await supabase.from('tamipay_wallets')
        .select('status,currency').eq('user_id', session.user.id).maybeSingle()
      if (!active) return
      if (queryError) {
        setError(hausa ? 'An shiga account, amma ba a iya karanta bayanan wallet ba. A duba database da RLS.' : 'Signed in, but wallet details could not be loaded. Please verify database schema and RLS.')
      } else setWallet(data)
      setWalletChecked(true)
    }
    void loadWallet()
    return () => { active = false }
  }, [session?.user.id, hausa])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError(''); setNotice('')
    try {
      if (mode === 'register') {
        const { data, error: authError } = await supabase.auth.signUp({ email: email.trim(), password })
        if (authError) throw authError
        setNotice(data.session ? (hausa ? 'An ƙirƙiri account ɗinka cikin nasara.' : 'Your account was created successfully.') : (hausa ? 'An aika maka da imel don tabbatar da rajista.' : 'Check your email to confirm your registration.'))
        if (!data.session) setMode('login')
      } else if (mode === 'reset') {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + window.location.pathname })
        if (authError) throw authError
        setNotice(hausa ? 'An aika hanyar sauya kalmar sirri zuwa imel ɗinka.' : 'Password reset instructions have been sent to your email.')
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (authError) throw authError
        setNotice(hausa ? 'Ka shiga account ɗinka.' : 'You are signed in.')
      }
    } catch (e) {
      setError(e instanceof TypeError && /fetch/i.test(e.message) ? (hausa ? `Ba a iya haɗuwa da Supabase (${supabaseEndpointHost}). A tabbatar project ɗin Active ne kuma URL ɗin ya dace.` : `Cannot reach Supabase (${supabaseEndpointHost}). The project URL is being contacted but no network response was received. Verify the project is Active and the URL belongs to TAMI CENTRAL.`) : e instanceof Error ? e.message : (hausa ? 'An samu matsala.' : 'Something went wrong.'))
    } finally { setBusy(false) }
  }

  async function signOut() {
    if (!supabase) return
    setBusy(true)
    const { error: authError } = await supabase.auth.signOut()
    setBusy(false)
    if (authError) setError(authError.message)
    else { setWallet(null); setNotice(hausa ? 'Ka fita daga account.' : 'You have signed out.') }
  }

  const services = [
    ['📶', hausa ? 'Siyan Data' : 'Buy Data', hausa ? 'Kunshin intanet' : 'Internet bundles'],
    ['📞', 'Airtime', hausa ? 'Cajin waya' : 'Mobile recharge'],
    ['📺', 'Cable TV', hausa ? 'Biyan kuɗin talabijin' : 'TV subscriptions'],
    ['💡', hausa ? 'Wutar Lantarki' : 'Electricity', hausa ? 'Biyan kuɗin wuta' : 'Power bills'],
    ['🧾', hausa ? 'Ma’amaloli' : 'Transactions', hausa ? 'Tarihin biyan kuɗi' : 'Payment history'],
    ['🤝', 'Referral', hausa ? 'Gayyato abokai' : 'Invite friends'],
  ]

  return <main className="page">
    <header className="topbar">
      <div className="brand"><img src={`${import.meta.env.BASE_URL}apple-touch-icon(1).png`} alt="TamiPay" /><div><b>TamiPay</b><small>Smart Digital Wallet</small></div></div>
      <select value={language} onChange={e => setLanguage(e.target.value as 'English' | 'Hausa')} aria-label="Language"><option>English</option><option>Hausa</option></select>
    </header>
    {!isSupabaseConfigured && <p className="notice">Supabase configuration is missing. Check GitHub Actions environment secrets.</p>}
    {!session ? <section className="auth-card">
      <p className="eyebrow">ONE VISION, MULTICRAFT INNOVATION</p>
      <h1>{mode === 'register' ? (hausa ? 'Ƙirƙiri account' : 'Create your account') : mode === 'reset' ? (hausa ? 'Sauya kalmar sirri' : 'Reset password') : (hausa ? 'Shiga TamiPay' : 'Sign in to TamiPay')}</h1>
      <p className="muted">{hausa ? 'Amintaccen wallet ɗin ayyukan dijital.' : 'Your secure digital services wallet.'}</p>
      <form onSubmit={submit}>
        <label htmlFor="email">{hausa ? 'Imel' : 'Email address'}</label>
        <input id="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" />
        {mode !== 'reset' && <><label htmlFor="password">{hausa ? 'Kalmar sirri' : 'Password'}</label><input id="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={6} required value={password} onChange={e => setPassword(e.target.value)} placeholder={hausa ? 'Aƙalla haruffa 6' : 'At least 6 characters'} /></>}
        <button className="primary" type="submit" disabled={busy || !isSupabaseConfigured}>{busy ? (hausa ? 'Ana aiki…' : 'Please wait…') : mode === 'register' ? (hausa ? 'Yi rajista' : 'Create account') : mode === 'reset' ? (hausa ? 'Aika hanyar sauyawa' : 'Send reset link') : (hausa ? 'Shiga' : 'Sign in')}</button>
      </form>
      <div className="auth-links">
        {mode === 'login' && <><button onClick={() => { setMode('register'); setError(''); setNotice('') }}>{hausa ? 'Ƙirƙiri sabon account' : 'Create an account'}</button><button onClick={() => { setMode('reset'); setError(''); setNotice('') }}>{hausa ? 'Na manta kalmar sirri' : 'Forgot password?'}</button></>}
        {mode !== 'login' && <button onClick={() => { setMode('login'); setError(''); setNotice('') }}>{hausa ? 'Komawa shiga account' : 'Back to sign in'}</button>}
      </div>
    </section> : <>
      <section className="welcome"><p className="eyebrow">ONE VISION, MULTICRAFT INNOVATION</p><h1>{hausa ? 'Barka da zuwa TamiPay' : 'Welcome to TamiPay'}</h1><p className="muted">{session.user.email}</p></section>
      <section className="balance"><div><span>{hausa ? 'Matsayin wallet' : 'Wallet status'}</span><h2>{!walletChecked ? '…' : wallet ? wallet.status.toUpperCase() : (hausa ? 'Ba a buɗe ba' : 'Not created')}</h2><small>{wallet ? wallet.currency : (hausa ? 'Ba a nuna ma’aunin kuɗi ba tukuna' : 'Balance is not available yet')}</small></div><button onClick={signOut} disabled={busy}>{hausa ? 'Fita' : 'Sign out'}</button></section>
      <h3>{hausa ? 'Ayyukan TamiPay' : 'TamiPay services'}</h3>
      <div className="service-notice">{hausa ? 'Ana haɗa masu samar da sabis da tsarin biyan kuɗi. Ba a karɓar kuɗi ko aiwatar da biyan kuɗi tukuna.' : 'Service providers and secure payment processing are still being connected. Payments are not available yet.'}</div><div className="grid">{services.map(([icon, name, desc]) => <div className="service service-disabled" key={name} aria-disabled="true"><span>{icon}</span><b>{name}</b><small>{desc}</small><small className="service-status">{hausa ? 'Yana jiran kunnawa' : 'Coming soon · Not active'}</small></div>)}</div>
    </>}
    <p className="notice" role="status">Connection check: {connectionStatus}</p>
    {notice && <p className="notice" role="status">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <footer>© 2026 TamiPay · A TAMI brand</footer>
  </main>
}
