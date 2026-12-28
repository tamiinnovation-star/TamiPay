import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

type ServiceKey = 'airtime_providers' | 'data_providers' | 'cable_providers' | 'electricity_providers'
type Provider = { name: string; category?: string; slug: string; logo?: string }
type ApiResponse = { ok?: boolean; data?: any; error?: string; upstream_status?: number }
type Order = {
  id: string; reference: string; service_type: string; biller: string
  amount_kobo: number; payment_status: string; fulfillment_status: string; created_at: string
}
const services: { key: ServiceKey; icon: string; title: string; description: string }[] = [
  { key: 'airtime_providers', icon: '📞', title: 'Airtime', description: 'MTN, Glo, Airtel and 9mobile recharge' },
  { key: 'data_providers', icon: '📶', title: 'Buy Data', description: 'Internet bundles from supported networks' },
  { key: 'cable_providers', icon: '📺', title: 'Cable TV', description: 'DStv, GOtv and StarTimes' },
  { key: 'electricity_providers', icon: '💡', title: 'Electricity', description: 'Supported electricity distribution companies' },
]
const labels: Record<string, string> = {
  pending: 'Pending', successful: 'Successful', failed: 'Failed', expired: 'Expired',
  not_started: 'Not started', processing: 'Processing',
}
const money = (kobo: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(kobo / 100)

export default function PaybetaServices({ hausa }: { hausa: boolean }) {
  const [selected, setSelected] = useState<ServiceKey | null>(null)
  const [providers, setProviders] = useState<Record<string, Provider[]>>({})
  const [provider, setProvider] = useState<Provider | null>(null)
  const [loading, setLoading] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [result, setResult] = useState<unknown>(null)
  const [meterNumber, setMeterNumber] = useState('')
  const [meterType, setMeterType] = useState('prepaid')
  const [smartCardNumber, setSmartCardNumber] = useState('')
  const [orders, setOrders] = useState<Order[]>([])
  const [ordersLoading, setOrdersLoading] = useState(false)
  const inFlight = useRef(new Set<string>())

  const callApi = useCallback(async (action: string, fields: Record<string, string> = {}) => {
    if (!supabase || inFlight.current.has(action)) return
    inFlight.current.add(action)
    setLoading(action)
    setErrors(current => ({ ...current, [action]: '' }))
    setResult(null)
    try {
      const { data, error } = await supabase.functions.invoke<ApiResponse>('paybeta-sandbox', { body: { action, ...fields } })
      if (error) throw error
      if (!data?.ok) throw new Error(data?.error || `Paybeta request failed (${data?.upstream_status ?? 'unknown'})`)
      setResult(data.data ?? data)
      return data.data
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Request failed.'
      setErrors(current => ({ ...current, [action]: message }))
      return null
    } finally {
      inFlight.current.delete(action)
      setLoading(current => current === action ? '' : current)
    }
  }, [])

  const loadProviders = useCallback(async (key: ServiceKey) => {
    const data = await callApi(key)
    if (!data) return
    const list = Array.isArray(data?.data) ? data.data : Array.isArray(data?.providers) ? data.providers : null
    if (!list) {
      setErrors(current => ({ ...current, [key]: 'Provider response format was not recognised.' }))
      return
    }
    setProviders(current => ({ ...current, [key]: list }))
  }, [callApi])

  const loadOrders = useCallback(async () => {
    if (!supabase) return
    setOrdersLoading(true)
    const { data, error } = await supabase.from('tamipay_service_orders')
      .select('id,reference,service_type,biller,amount_kobo,payment_status,fulfillment_status,created_at')
      .order('created_at', { ascending: false }).limit(20)
    if (error) setErrors(current => ({ ...current, orders: error.message }))
    else setOrders((data ?? []) as Order[])
    setOrdersLoading(false)
  }, [])

  useEffect(() => { void loadOrders() }, [loadOrders])

  function chooseService(key: ServiceKey) {
    setSelected(key)
    setProvider(null)
    setResult(null)
    setMeterNumber('')
    setSmartCardNumber('')
    if (!providers[key]) void loadProviders(key)
  }

  const chosenTitle = services.find(item => item.key === selected)?.title ?? ''
  const dataAction = selected === 'data_providers' ? 'data_bundles' : ''
  const cableAction = selected === 'cable_providers' ? 'cable_bouquets' : ''
  const validateAction = selected === 'electricity_providers' ? 'electricity_validate' : selected === 'cable_providers' ? 'cable_validate' : ''

  return <>
    <div className="service-notice">
      {hausa
        ? 'An haɗa Paybeta Sandbox. Za ka iya duba kamfanoni, kunshin Data da tantance bayanan lantarki ko Cable. Ba a kunna saye ko biyan kuɗi ba tukuna.'
        : 'Paybeta Sandbox is connected. Browse providers, data bundles and validate meter or cable details. Purchases and payments are not enabled yet.'}
    </div>
    <div className="grid">
      {services.map(service => (
        <button className={`service service-button ${selected === service.key ? 'service-selected' : ''}`} key={service.key}
          type="button" aria-expanded={selected === service.key}
          onClick={() => selected === service.key ? setSelected(null) : chooseService(service.key)}>
          <span>{service.icon}</span><b>{hausa ? ({ airtime_providers: 'Cajin Waya', data_providers: 'Siyan Data', cable_providers: 'Cable TV', electricity_providers: 'Wutar Lantarki' }[service.key]) : service.title}</b>
          <small>{hausa ? 'Duba kamfanonin da ake da su' : service.description}</small>
          <small className="service-status">{hausa ? 'Duba masu bayarwa' : 'View providers'}</small>
        </button>
      ))}
    </div>

    {selected && <section className="provider-panel" aria-live="polite">
      <div className="provider-heading"><h3>{chosenTitle} {hausa ? '— Masu bayarwa' : '— Providers'}</h3>
        <button type="button" className="text-button" onClick={() => setSelected(null)}>{hausa ? 'Rufe' : 'Close'}</button></div>
      {loading === selected && <p className="provider-message">{hausa ? 'Ana loda bayanai…' : 'Loading provider list…'}</p>}
      {errors[selected] && <div className="error"><p>{errors[selected]}</p><button type="button" className="retry-button" onClick={() => void loadProviders(selected)}>{hausa ? 'Sake gwadawa' : 'Try again'}</button></div>}
      {providers[selected] && <div className="provider-list">
        {providers[selected].map(item => <button type="button" className={`provider-item provider-choice ${provider?.slug === item.slug ? 'provider-choice-active' : ''}`} key={item.slug}
          onClick={() => { setProvider(item); setResult(null) }}>
          {item.logo ? <img src={item.logo} alt="" loading="lazy" /> : <span className="provider-fallback">✓</span>}
          <span className="provider-copy"><b>{item.name}</b><small>{item.slug}</small></span>
          <span className="provider-available">{provider?.slug === item.slug ? (hausa ? 'An zaɓa' : 'Selected') : (hausa ? 'Zaɓa' : 'Select')}</span>
        </button>)}
      </div>}

      {provider && selected === 'data_providers' && <div className="service-action">
        <h4>{hausa ? 'Kunshin Data' : 'Data bundles'}</h4>
        <p>{hausa ? 'Duba kunshin da wannan kamfani ke bayarwa.' : 'Load available packages for this network.'}</p>
        <button className="secondary-action" disabled={!!loading} onClick={() => void callApi(dataAction, { service: provider.slug })}>
          {loading === dataAction ? 'Loading…' : (hausa ? 'Duba kunshe-kunshe' : 'Load bundles')}
        </button>
      </div>}

      {provider && selected === 'cable_providers' && <div className="service-action">
        <h4>{hausa ? 'Kunshin Cable TV' : 'Cable bouquets'}</h4>
        <button className="secondary-action" disabled={!!loading} onClick={() => void callApi(cableAction, { service: provider.slug })}>
          {loading === cableAction ? 'Loading…' : (hausa ? 'Duba kunshe-kunshe' : 'Load bouquets')}
        </button>
      </div>}

      {provider && selected === 'electricity_providers' && <div className="service-action">
        <h4>{hausa ? 'Tantance mitar wuta' : 'Validate electricity meter'}</h4>
        <label>{hausa ? 'Lambar meter' : 'Meter number'}</label>
        <input value={meterNumber} onChange={e => setMeterNumber(e.target.value)} inputMode="numeric" maxLength={30} placeholder="Enter meter number" />
        <label>{hausa ? 'Nau’in meter' : 'Meter type'}</label>
        <select value={meterType} onChange={e => setMeterType(e.target.value)}><option value="prepaid">Prepaid</option><option value="postpaid">Postpaid</option></select>
        <button className="secondary-action" disabled={!!loading || meterNumber.trim().length < 5} onClick={() => void callApi(validateAction, { service: provider.slug, meterNumber: meterNumber.trim(), meterType })}>
          {loading === validateAction ? 'Checking…' : (hausa ? 'Tantance meter' : 'Validate meter')}
        </button>
      </div>}

      {provider && selected === 'cable_providers' && <div className="service-action">
        <h4>{hausa ? 'Tantance Smartcard' : 'Validate smartcard'}</h4>
        <label>{hausa ? 'Lambar Smartcard' : 'Smartcard number'}</label>
        <input value={smartCardNumber} onChange={e => setSmartCardNumber(e.target.value)} inputMode="numeric" maxLength={30} placeholder="Enter smartcard number" />
        <button className="secondary-action" disabled={!!loading || smartCardNumber.trim().length < 5} onClick={() => void callApi(validateAction, { service: provider.slug, smartCardNumber: smartCardNumber.trim() })}>
          {loading === validateAction ? 'Checking…' : (hausa ? 'Tantance Smartcard' : 'Validate smartcard')}
        </button>
      </div>}

      {errors[dataAction] && <p className="error">{errors[dataAction]}</p>}
      {errors[cableAction] && <p className="error">{errors[cableAction]}</p>}
      {errors[validateAction] && <p className="error">{errors[validateAction]}</p>}
      {result !== null && <div className="api-result"><b>{hausa ? 'Amsar Paybeta' : 'Paybeta response'}</b><pre>{JSON.stringify(result, null, 2)}</pre></div>}
      <p className="provider-footnote">{hausa
        ? 'Wannan matakin duba bayanai da tantancewa ne kawai. Ba a karɓi kuɗi ko aika recharge ba.'
        : 'This stage only browses catalog data and validates customer details. No payment or recharge is made.'}</p>
    </section>}

    <section className="orders-panel">
      <div className="provider-heading"><h3>{hausa ? 'Tarihin odarka' : 'Your order history'}</h3>
        <button type="button" className="text-button" onClick={() => void loadOrders()}>{ordersLoading ? '…' : (hausa ? 'Sabunta' : 'Refresh')}</button></div>
      {errors.orders && <p className="error">{errors.orders}</p>}
      {ordersLoading ? <p className="provider-message">{hausa ? 'Ana loda odar…' : 'Loading orders…'}</p> :
        orders.length === 0 ? <p className="provider-message">{hausa ? 'Ba ka da oda tukuna.' : 'No orders yet.'}</p> :
        <div className="order-list">{orders.map(order => <article className="order-item" key={order.id}>
          <div><b>{order.service_type.toUpperCase()} · {order.biller}</b><small>{order.reference}</small><small>{new Date(order.created_at).toLocaleString()}</small></div>
          <div className="order-meta"><b>{money(order.amount_kobo)}</b><small>{labels[order.payment_status] ?? order.payment_status}</small><small>{labels[order.fulfillment_status] ?? order.fulfillment_status}</small></div>
        </article>)}</div>}
    </section>
  </>
}
