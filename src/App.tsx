import { FormEvent, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, supabaseConfigured } from './supabase'

type Screen = 'login' | 'register' | 'forgot' | 'reset'
type Language = 'English' | 'Hausa'

const services = [
  ['📶', 'Buy Data', 'Internet bundles', 'Sayi Data', 'Kunshin intanet'],
  ['📞', 'Airtime', 'Mobile recharge', 'Sayi Airtime', 'Saka kati a waya'],
  ['📺', 'Cable TV', 'TV subscriptions', 'Cable TV', 'Biyan kuɗin talabijin'],
  ['💡', 'Electricity', 'Power bills', 'Wutar Lantarki', 'Biyan kuɗin wuta'],
  ['➕', 'Fund Wallet', 'Add money', 'Cika Wallet', 'Ƙara kuɗi'],
  ['🧾', 'Transactions', 'Payment history', 'Ma’amaloli', 'Tarihin biyan kuɗi'],
]

const copy = {
  English: {
    login: 'Sign in to TamiPay', register: 'Create your TamiPay account',
    forgot: 'Reset your password', reset: 'Choose a new password',
    intro: 'A smart wallet for everyday digital services.',
    name: 'Full name', email: 'Email address', password: 'Password',
    confirm: 'Confirm password', signIn: 'Sign in', signUp: 'Create account',
    send: 'Send reset link', save: 'Update password', back: 'Back to sign in',
    noAccount: "Don't have an account?", haveAccount: 'Already have an account?',
    forgotLink: 'Forgot password?', createLink: 'Create account',
    checkEmail: 'Check your email for a confirmation link, then sign in.',
    resetSent: 'If an account exists for that email, a password reset link has been sent.',
    resetDone: 'Your password has been updated. You can now sign in.',
    welcome: 'Welcome to TamiPay', balance: 'Wallet balance',
    demo: 'Demo balance — not real funds', services: 'Services',
    fund: 'Fund wallet', logout: 'Sign out', loading: 'Please wait…',
    config: 'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the app environment before using authentication.',
    mismatch: 'Passwords do not match.', short: 'Password must be at least 6 characters.',
    generic: 'Something went wrong. Please check your details and try again.',
    emailInvalid: 'Enter a valid email address.',
    notice: 'This service will be connected later.',
  },
  Hausa: {
    login: 'Shiga TamiPay', register: 'Buɗe asusun TamiPay',
    forgot: 'Sake saita kalmar sirri', reset: 'Sanya sabuwar kalmar sirri',
    intro: 'Wallet mai sauƙin amfani da ayyukan dijital na yau da kullum.',
    name: 'Cikakken suna', email: 'Adireshin imel', password: 'Kalmar sirri',
    confirm: 'Tabbatar da kalmar sirri', signIn: 'Shiga', signUp: 'Buɗe asusu',
    send: 'Aiko da hanyar sake saitawa', save: 'Sabunta kalmar sirri', back: 'Koma shafin shiga',
    noAccount: 'Ba ka da asusu?', haveAccount: 'Kana da asusu?',
    forgotLink: 'Ka manta kalmar sirri?', createLink: 'Buɗe asusu',
    checkEmail: 'Duba imel ɗinka domin tabbatar da asusu, sannan ka shiga.',
    resetSent: 'Idan akwai asusu da wannan imel, an aika hanyar sake saita kalmar sirri.',
    resetDone: 'An sabunta kalmar sirrinka. Yanzu za ka iya shiga.',
    welcome: 'Barka da zuwa TamiPay', balance: 'Ma’aunin wallet',
    demo: 'Ma’aunin gwaji ne — ba kuɗi na gaske ba', services: 'Ayyuka',
    fund: 'Cika Wallet', logout: 'Fita', loading: 'Ana jira…',
    config: 'Ba a saita Supabase ba tukuna. Sanya VITE_SUPABASE_URL da VITE_SUPABASE_ANON_KEY a muhallin manhajar kafin amfani da shiga.',
    mismatch: 'Kalmomin sirri ba su yi daidai ba.', short: 'Kalmar sirri ta kasance aƙalla haruffa 6.',
    generic: 'An samu matsala. Duba bayananka sannan ka sake gwadawa.',
    emailInvalid: 'Sanya ingantaccen adireshin imel.',
    notice: 'Za a haɗa wannan sabis daga baya.',
  },
}

export default function App() {
  const [language, setLanguage] = useState<Language>('English')
  const [session, setSession] = useState<Session | null>(null)
  const [screen, setScreen] = useState<Screen>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const t = copy[language]
  const hausa = language === 'Hausa'

  useEffect(() => {
    if (!supabase) return
    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) setSession(data.session)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return
      setSession(nextSession)
      if (event === 'PASSWORD_RECOVERY') setScreen('reset')
    })
    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [])

  function changeScreen(next: Screen) {
    setScreen(next)
    setError('')
    setNotice('')
    setPassword('')
    setConfirm('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!supabase) {
      setError(t.config)
      return
    }
    if (screen !== 'reset' && (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) {
      setError(t.emailInvalid)
      return
    }
    if ((screen === 'register' || screen === 'reset') && password.length < 6) {
      setError(t.short)
      return
    }
    if ((screen === 'register' || screen === 'reset') && password !== confirm) {
      setError(t.mismatch)
      return
    }

    setBusy(true)
    try {
      if (screen === 'register') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim() } },
        })
        if (authError) throw authError
        if (data.session) setSession(data.session)
        else setNotice(t.checkEmail)
      } else if (screen === 'login') {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(), password,
        })
        if (authError) throw authError
        setSession(data.session)
      } else if (screen === 'forgot') {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin,
        })
        if (authError) throw authError
        setNotice(t.resetSent)
      } else {
        const { error: authError } = await supabase.auth.updateUser({ password })
        if (authError) throw authError
        await supabase.auth.signOut()
        setSession(null)
        changeScreen('login')
        setNotice(t.resetDone)
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      setError(message || t.generic)
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    if (!supabase) return
    await supabase.auth.signOut()
    setSession(null)
    changeScreen('login')
  }

  if (!session || screen === 'reset') {
    const heading = screen === 'register' ? t.register : screen === 'forgot' ? t.forgot : screen === 'reset' ? t.reset : t.login
    return <main className="auth-page">
      <header className="topbar">
        <div className="brand">
          <img src="/Apple-touch-icon(1).png" alt="TamiPay" />
          <div><b>TamiPay</b><small>Smart Digital Wallet</small></div>
        </div>
        <select aria-label="Language" value={language} onChange={e => setLanguage(e.target.value as Language)}>
          <option>English</option><option>Hausa</option>
        </select>
      </header>
      <section className="auth-card">
        <div className="auth-mark">T</div>
        <p className="eyebrow">ONE VISION, MULTICRAFT INNOVATION</p>
        <h1>{heading}</h1>
        <p className="auth-intro">{t.intro}</p>
        {!supabaseConfigured && <p className="message error">{t.config}</p>}
        <form onSubmit={handleSubmit}>
          {screen === 'register' && <label>{t.name}
            <input autoComplete="name" value={name} onChange={e => setName(e.target.value)} required />
          </label>}
          {screen !== 'reset' && <label>{t.email}
            <input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
          </label>}
          {(screen === 'login' || screen === 'register' || screen === 'reset') && <label>{t.password}
            <input type="password" autoComplete={screen === 'login' ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)} minLength={6} required />
          </label>}
          {(screen === 'register' || screen === 'reset') && <label>{t.confirm}
            <input type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} minLength={6} required />
          </label>}
          {error && <p className="message error" role="alert">{error}</p>}
          {notice && <p className="message success" role="status">{notice}</p>}
          <button className="primary-button" type="submit" disabled={busy || !supabaseConfigured}>
            {busy ? t.loading : screen === 'register' ? t.signUp : screen === 'forgot' ? t.send : screen === 'reset' ? t.save : t.signIn}
          </button>
        </form>
        <div className="auth-links">
          {screen === 'login' && <>
            <button className="text-button" onClick={() => changeScreen('forgot')}>{t.forgotLink}</button>
            <p>{t.noAccount} <button className="text-button" onClick={() => changeScreen('register')}>{t.createLink}</button></p>
          </>}
          {screen === 'register' && <p>{t.haveAccount} <button className="text-button" onClick={() => changeScreen('login')}>{t.signIn}</button></p>}
          {(screen === 'forgot' || screen === 'reset') && <button className="text-button" onClick={() => changeScreen('login')}>{t.back}</button>}
        </div>
      </section>
      <footer>© 2026 TamiPay · A TAMI brand</footer>
    </main>
  }

  return <main className="page">
    <header className="topbar">
      <div className="brand">
        <img src="/Apple-touch-icon(1).png" alt="TamiPay" />
        <div><b>TamiPay</b><small>Smart Digital Wallet</small></div>
      </div>
      <div className="header-actions">
        <select aria-label="Language" value={language} onChange={e => setLanguage(e.target.value as Language)}>
          <option>English</option><option>Hausa</option>
        </select>
        <button className="signout-button" onClick={signOut}>{t.logout}</button>
      </div>
    </header>
    <section className="welcome">
      <p className="eyebrow">ONE VISION, MULTICRAFT INNOVATION</p>
      <h1>{t.welcome}</h1>
      <p>{session.user.email}</p>
    </section>
    <section className="balance">
      <div><span>{t.balance}</span><h2>₦0.00</h2><small>{t.demo}</small></div>
      <button onClick={() => setNotice(t.notice)}>{t.fund}</button>
    </section>
    <h3>{t.services}</h3>
    <div className="grid">
      {services.map(([icon, enName, enDesc, haName, haDesc]) =>
        <button className="service" key={enName} onClick={() => setNotice(t.notice)}>
          <span>{icon}</span><b>{hausa ? haName : enName}</b><small>{hausa ? haDesc : enDesc}</small>
        </button>
      )}
    </div>
    {notice && <p className="notice" role="status">{notice}</p>}
    <footer>© 2026 TamiPay · A TAMI brand</footer>
  </main>
}
