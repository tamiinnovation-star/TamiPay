import { useState } from 'react'

const services = [
  ['📶', 'Buy Data', 'Internet bundles'],
  ['📞', 'Airtime', 'Mobile recharge'],
  ['📺', 'Cable TV', 'TV subscriptions'],
  ['💡', 'Electricity', 'Power bills'],
  ['➕', 'Fund Wallet', 'Add money'],
  ['🧾', 'Transactions', 'Payment history'],
]

export default function App() {
  const [language, setLanguage] = useState('English')
  const [notice, setNotice] = useState('')
  const hausa = language === 'Hausa'

  return <main className="page">
    <header className="topbar">
      <div className="brand">
        <img src="/TamiPay/Apple-touch-icon(1).png" alt="TamiPay" />
        <div><b>TamiPay</b><small>Smart Digital Wallet</small></div>
      </div>
      <select value={language} onChange={e => setLanguage(e.target.value)}>
        <option>English</option><option>Hausa</option>
      </select>
    </header>
    <section className="welcome">
      <p className="eyebrow">ONE VISION, MULTICRAFT INNOVATION</p>
      <h1>{hausa ? 'Barka da zuwa TamiPay' : 'Welcome to TamiPay'}</h1>
      <p>{hausa ? 'Wallet na ayyukan dijital.' : 'A smart wallet for everyday digital services.'}</p>
    </section>
    <section className="balance">
      <div><span>{hausa ? 'Ma’aunin wallet' : 'Wallet balance'}</span>
        <h2>₦0.00</h2><small>Demo balance — not real funds</small>
      </div>
      <button onClick={() => setNotice('Secure wallet funding is not enabled in this preview.')}>{hausa ? 'Cika wallet' : 'Fund wallet'}</button>
    </section>
    <h3>{hausa ? 'Ayyuka' : 'Services'}</h3>
    <div className="grid">
      {services.map(([icon, name, desc]) =>
        <button className="service" key={name} onClick={() => setNotice(name + ' is not enabled in this preview.')}>
          <span>{icon}</span><b>{name}</b><small>{desc}</small>
        </button>
      )}
    </div>
    {notice && <p className="notice">{notice}</p>}
    <footer>© 2026 TamiPay · A TAMI brand · Preview only</footer>
  </main>
}
