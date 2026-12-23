import { useCallback, useRef, useState } from 'react'
import { supabase } from './supabase'

type ServiceKey = 'airtime_providers' | 'data_providers' | 'cable_providers' | 'electricity_providers'
type Provider = { name: string; category: string; slug: string; logo?: string }
type ApiResponse = { ok?: boolean; data?: { status?: string; data?: Provider[] }; error?: string }

const services: { key: ServiceKey; icon: string; title: string; description: string }[] = [
  { key: 'airtime_providers', icon: '📞', title: 'Airtime', description: 'MTN, Glo, Airtel and 9mobile recharge' },
  { key: 'data_providers', icon: '📶', title: 'Buy Data', description: 'Internet bundles from supported networks' },
  { key: 'cable_providers', icon: '📺', title: 'Cable TV', description: 'DStv, GOtv and StarTimes' },
  { key: 'electricity_providers', icon: '💡', title: 'Electricity', description: 'Supported electricity distribution companies' },
]

export default function PaybetaServices({ hausa }: { hausa: boolean }) {
  const [selected, setSelected] = useState<ServiceKey | null>(null)
  const [providers, setProviders] = useState<Record<string, Provider[]>>({})
  const [loading, setLoading] = useState<ServiceKey | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const inFlight = useRef(new Set<ServiceKey>())

  const loadProviders = useCallback(async (key: ServiceKey) => {
    if (!supabase || inFlight.current.has(key)) return
    inFlight.current.add(key)
    setLoading(key)
    setErrors(current => ({ ...current, [key]: '' }))
    try {
      const { data, error } = await supabase.functions.invoke<ApiResponse>('paybeta-sandbox', { body: { action: key } })
      if (error) throw error
      if (!data?.ok || data.data?.status !== 'successful' || !Array.isArray(data.data.data)) {
        throw new Error(data?.error || 'Provider list is temporarily unavailable.')
      }
      setProviders(current => ({ ...current, [key]: data.data!.data! }))
    } catch (err) {
      setErrors(current => ({ ...current, [key]: err instanceof Error ? err.message : 'Unable to load providers.' }))
    } finally {
      inFlight.current.delete(key)
      setLoading(current => current === key ? null : current)
    }
  }, [])

  return <>
    <div className="service-notice">
      {hausa
        ? 'An haɗa Paybeta Sandbox. Za ka iya duba kamfanonin sabis da ake samu. Ba a kunna saye ko cire kuɗi ba tukuna.'
        : 'Paybeta Sandbox is connected. You can view available providers. Purchases and wallet debits remain disabled.'}
    </div>
    <div className="grid">
      {services.map(service => (
        <button className={`service service-button ${selected === service.key ? 'service-selected' : ''}`} key={service.key}
          type="button" aria-expanded={selected === service.key}
          onClick={() => {
            if (selected === service.key) {
              setSelected(null)
              return
            }
            setSelected(service.key)
            if (!providers[service.key] && loading !== service.key) void loadProviders(service.key)
          }}>
          <span>{service.icon}</span><b>{hausa ? ({ airtime_providers: 'Cajin Waya', data_providers: 'Siyan Data', cable_providers: 'Cable TV', electricity_providers: 'Wutar Lantarki' }[service.key]) : service.title}</b>
          <small>{hausa ? 'Duba kamfanonin da ake da su' : service.description}</small>
          <small className="service-status">{hausa ? 'An haɗa · Duba masu bayarwa' : 'Connected · View providers'}</small>
        </button>
      ))}
      <div className="service service-disabled" aria-disabled="true"><span>🧾</span><b>{hausa ? 'Ma’amaloli' : 'Transactions'}</b><small>{hausa ? 'Tarihin biyan kuɗi' : 'Payment history'}</small><small className="service-status">{hausa ? 'Yana jiran tsarin ledger' : 'Coming soon'}</small></div>
      <div className="service service-disabled" aria-disabled="true"><span>🤝</span><b>Referral</b><small>{hausa ? 'Gayyato abokai' : 'Invite friends'}</small><small className="service-status">{hausa ? 'Yana jiran kunnawa' : 'Coming soon'}</small></div>
    </div>
    {selected && <section className="provider-panel" aria-live="polite">
      <div className="provider-heading"><h3>{services.find(item => item.key === selected)?.title} {hausa ? '— Masu bayarwa' : '— Providers'}</h3>
        <button type="button" className="text-button" onClick={() => setSelected(null)}>{hausa ? 'Rufe' : 'Close'}</button></div>
      {loading === selected && <p className="provider-message">{hausa ? 'Ana loda bayanai…' : 'Loading provider list…'}</p>}
      {errors[selected] && !providers[selected] && <div className="error"><p>{errors[selected]}</p><button type="button" className="retry-button" onClick={() => void loadProviders(selected)}>{hausa ? 'Sake gwadawa' : 'Try again'}</button></div>}
      {providers[selected] && <div className="provider-list">
        {providers[selected].map(provider => <div className="provider-item" key={provider.slug}>
          {provider.logo ? <img src={provider.logo} alt="" loading="lazy" /> : <span className="provider-fallback">✓</span>}
          <div><b>{provider.name}</b><small>{provider.slug}</small></div>
          <span className="provider-available">{hausa ? 'Akwai' : 'Available'}</span>
        </div>)}
      </div>}
      <p className="provider-footnote">{hausa
        ? 'Wannan jerin masu bayarwa ne kawai. Ba za a iya yin saye ba har sai an kammala tabbatar da farashi, wallet, kariyar ma’amala da reconciliation.'
        : 'Provider availability only. Purchases stay disabled until pricing, wallet authorization, transaction protection and reconciliation are fully implemented.'}</p>
    </section>}
  </>
}
