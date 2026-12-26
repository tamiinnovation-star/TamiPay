import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import PaybetaServices from './PaybetaServices'
import { isSupabaseConfigured, supabase, supabaseEndpointHost } from './supabase'

type WalletInfo = { status: string; currency: string } | null
type DepositAccount = { account_number: string; account_name: string; bank_name: string; bank_id: string; status: string }

export default function App() {
  const [language, setLanguage] = useState<'English' | 'Hausa'>('English')
  const [session, setSession] = useState<Session | null>(null)
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [bank, setBank] = useState('9PSB')
  const [depositAccount, setDepositAccount] = useState<DepositAccount | null>(null)
  const [accountBusy, setAccountBusy] = useState(false)
  const [profileSaved, setProfileSaved] = useState(false)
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
    const metadata = session?.user?.user_metadata ?? {}
    if (!session?.user) { setProfileSaved(false); return }
    const first = String(metadata.first_name ?? metadata.firstName ?? '')
    const last = String(metadata.last_name ?? metadata.lastName ?? '')
    const mobile = String(metadata.phone ?? session.user.phone ?? '')
    setFirstName(first)
    setLastName(last)
    setPhone(mobile)
    setProfileSaved(Boolean(first.trim() && last.trim() && mobile.trim()))
  }, [session?.user.id])

  useEffect(() => {
    let active = true
    async function loadDepositAccount() {
      if (!supabase || !session?.user) { setDepositAccount(null); return }
      const { data } = await supabase.from('tamipay_customer_bank_accounts').select('account_number,account_name,bank_name,bank_id,status').eq('user_id', session.user.id).maybeSingle()
      if (active && data) setDepositAccount(data)
    }
    void loadDepositAccount()
    return () => { active = false }
  }, [session?.user.id])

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
        const { data, error: authError } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { first_name: firstName.trim(), last_name: lastName.trim(), phone: phone.trim() } } })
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
        {mode === "register" && <><label htmlFor="firstName">{hausa ? "Suna na farko" : "First name"}</label><input id="firstName" required autoComplete="given-name" value={firstName} onChange={e => setFirstName(e.target.value)} /><label htmlFor="lastName">{hausa ? "Sunan ƙarshe" : "Last name"}</label><input id="lastName" required autoComplete="family-name" value={lastName} onChange={e => setLastName(e.target.value)} /><label htmlFor="phone">{hausa ? "Lambar waya" : "Phone number"}</label><input id="phone" type="tel" required autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="08012345678" /></>}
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

      <section className="deposit-card">
        <div className="deposit-heading"><div><p className="eyebrow">{hausa ? "AJIYAR KUƊI" : "WALLET FUNDING"}</p><h2>{hausa ? "Account Number ɗinka" : "Your dedicated account"}</h2></div><span>🏦</span></div>
        {depositAccount ? <div className="account-details">
          <small>{depositAccount.bank_name}</small><strong>{depositAccount.account_number}</strong><b>{depositAccount.account_name}</b>
          <button type="button" className="text-button" onClick={() => { void navigator.clipboard?.writeText(depositAccount.account_number).then(() => setNotice(hausa ? "An kwafi account number." : "Account number copied.")) }}>{hausa ? "Kwafi Account Number" : "Copy account number"}</button>
        </div> : <>
          <p className="muted">{hausa ? "Za a samar maka da account number na musamman domin ka riƙa tura kuɗi kai tsaye zuwa wallet ɗinka." : "Get a unique bank account to transfer money directly into your TamiPay wallet."}</p>
          <label htmlFor="depositBank">{hausa ? "Zaɓi banki" : "Choose bank"}</label>
          <select id="depositBank" value={bank} onChange={e => setBank(e.target.value)}>
            <option value="9PSB">9PSB</option><option value="SAFEHAVEN">Safehaven MFB</option><option value="PROVIDUS">Providus</option><option value="BANKLY">Bankly</option><option value="PALMPAY">PalmPay</option>
          </select>
          {wallet?.status !== "active" && <p className="service-notice">{hausa ? "Wallet ɗinka yana jiran kunnawa. Za a iya samar da account number, amma ba za a karɓi kuɗi ba har sai an kunna wallet." : "Your wallet is pending activation. You may reserve an account number, but deposits will not be credited until the wallet is activated."}</p>}
          {!profileSaved && <div className="profile-fields"><label htmlFor="depFirst">{hausa ? "Suna na farko" : "First name"}</label><input id="depFirst" autoComplete="given-name" value={firstName} onChange={e => setFirstName(e.target.value)} /><label htmlFor="depLast">{hausa ? "Sunan ƙarshe" : "Last name"}</label><input id="depLast" autoComplete="family-name" value={lastName} onChange={e => setLastName(e.target.value)} /><label htmlFor="depPhone">{hausa ? "Lambar waya" : "Phone number"}</label><input id="depPhone" type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} /><button type="button" className="text-button" onClick={async () => { if (!supabase || !firstName.trim() || !lastName.trim() || !phone.trim()) { setError(hausa ? "Cika suna da lambar waya." : "Enter first name, last name and phone number."); return; } const { error: profileError } = await supabase.auth.updateUser({ data: { first_name:firstName.trim(), last_name:lastName.trim(), phone:phone.trim() } }); if (profileError) setError(profileError.message); else { setProfileSaved(true); setNotice(hausa ? "An adana bayanan customer." : "Customer profile saved."); } }}>{hausa ? "Ajiye bayanan customer" : "Save customer details"}</button></div>}
          <button type="button" className="primary" disabled={accountBusy || !wallet} onClick={async () => {
            if (!supabase) return;
            setAccountBusy(true); setError(""); setNotice("");
            try {
              const { data, error: invokeError } = await supabase.functions.invoke("tamipay-create-deposit-account", { body: { bank } });
              if (invokeError) throw invokeError;
              if (data?.account) { setDepositAccount(data.account); setNotice(hausa ? "An samar da account number ɗinka." : "Your dedicated account has been created."); }
              else throw new Error(data?.error || "Unable to create your account.");
            } catch (e) { setError(e instanceof Error ? e.message : "Unable to create your account."); }
            finally { setAccountBusy(false); }
          }}>{accountBusy ? (hausa ? "Ana samarwa…" : "Creating account…") : (hausa ? "Samar min da Account Number" : "Create my account number")}</button>
        </>}
        <small className="deposit-note">{hausa ? "Za a nuna account ɗinka ne kawai a cikin account ɗinka na TamiPay." : "Your account details are visible only inside your signed-in TamiPay account."}</small>
      </section>
      <h3>{hausa ? "Ayyukan TamiPay" : "TamiPay services"}</h3>
      <PaybetaServices hausa={hausa} />
    </>}
    <p className="notice" role="status">Connection check: {connectionStatus}</p>
    {notice && <p className="notice" role="status">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <footer>© 2026 TamiPay · A TAMI brand</footer>
  </main>
}
