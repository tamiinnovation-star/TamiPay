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
  const [phoneNumber, setPhoneNumber] = useState('')
  const [amountInput, setAmountInput] = useState('100')
  const [selectedPackage, setSelectedPackage] = useState<any>(null)
  const [validationDetails, setValidationDetails] = useState<any>(null)
  const [checkoutLoading, setCheckoutLoading] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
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
    const rawList = Array.isArray(data?.data) ? data.data : Array.isArray(data?.providers) ? data.providers : null
    if (!rawList) {
      setErrors(current => ({ ...current, [key]: 'Provider response format was not recognised.' }))
      return
    }
    // Paybeta provider display slugs are not always the service codes required by purchase APIs.
    // Airtime's provider response may omit slug entirely, so derive the documented biller code from its name.
    const list: Provider[] = rawList.filter((item: any) => item?.status !== false).map((item: any) => {
      const name = String(item?.name ?? '')
      let slug = String(item?.slug ?? '')
      if (key === 'airtime_providers') {
        const label = name.toLowerCase()
        slug = label.includes('mtn') ? 'mtn_vtu'
          : label.includes('glo') ? 'glo_vtu'
          : label.includes('airtel') ? 'airtel_vtu'
          : label.includes('9mobile') ? '9mobile_vtu' : ''
      } else if (key === 'data_providers') {
        slug = slug.replace(/-/g, '_')
      }
      return { ...item, slug }
    }).filter((item: Provider) => !!item.slug)
    if (!list.length) {
      setErrors(current => ({ ...current, [key]: 'No active providers with supported service codes were returned.' }))
      return
    }
    setProviders(current => ({ ...current, [key]: list }))
  }, [callApi])

  const loadOrders = useCallback(async () => {
    const client = supabase
    if (!client) return
    setOrdersLoading(true)
    try {
      const { data, error } = await client.from('tamipay_service_orders')
        .select('id,reference,service_type,biller,amount_kobo,payment_status,fulfillment_status,created_at')
        .order('created_at', { ascending: false }).limit(20)
      if (error) throw error
      const current = (data ?? []) as Order[]
      setOrders(current)
      const unresolved = current.filter(order =>
        order.payment_status === 'pending' ||
        (order.payment_status === 'successful' && ['processing', 'pending'].includes(order.fulfillment_status))
      )
      if (unresolved.length) {
        await Promise.all(unresolved.map(order =>
          client.functions.invoke('tamipay-order-status', { body: { reference: order.reference } })
        ))
        const refreshed = await client.from('tamipay_service_orders')
          .select('id,reference,service_type,biller,amount_kobo,payment_status,fulfillment_status,created_at')
          .order('created_at', { ascending: false }).limit(20)
        if (refreshed.error) throw refreshed.error
        setOrders((refreshed.data ?? []) as Order[])
      }
      setErrors(currentErrors => ({ ...currentErrors, orders: '' }))
    } catch (err) {
      setErrors(currentErrors => ({ ...currentErrors, orders: err instanceof Error ? err.message : 'Could not refresh order history.' }))
    } finally {
      setOrdersLoading(false)
    }
  }, [])

  useEffect(() => { void loadOrders() }, [loadOrders])

  useEffect(() => {
    const refreshOnReturn = () => {
      if (document.visibilityState === 'visible') void loadOrders()
    }
    window.addEventListener('focus', refreshOnReturn)
    document.addEventListener('visibilitychange', refreshOnReturn)
    return () => {
      window.removeEventListener('focus', refreshOnReturn)
      document.removeEventListener('visibilitychange', refreshOnReturn)
    }
  }, [loadOrders])

  useEffect(() => {
    const needsRefresh = orders.some(order =>
      order.payment_status === 'pending' ||
      order.fulfillment_status === 'pending' ||
      order.fulfillment_status === 'processing'
    )
    if (!needsRefresh) return
    const timer = window.setInterval(() => void loadOrders(), 15000)
    return () => window.clearInterval(timer)
  }, [orders, loadOrders])

  function chooseService(key: ServiceKey) {
    setSelected(key)
    setProvider(null)
    setResult(null)
    setMeterNumber('')
    setSmartCardNumber('')
    setPhoneNumber('')
    setAmountInput('100')
    setSelectedPackage(null)
    setValidationDetails(null)
    if (!providers[key]) void loadProviders(key)
  }

  const chosenTitle = services.find(item => item.key === selected)?.title ?? ''
  const dataAction = selected === 'data_providers' ? 'data_bundles' : ''
  const cableAction = selected === 'cable_providers' ? 'cable_bouquets' : ''
  const validateAction = selected === 'electricity_providers' ? 'electricity_validate' : selected === 'cable_providers' ? 'cable_validate' : ''

  const catalogItems: any[] = (() => {
    const value: any = result
    const data = value?.data ?? value
    if (Array.isArray(data)) return data
    if (Array.isArray(data?.packages)) return data.packages
    if (Array.isArray(data?.bundles)) return data.bundles
    if (Array.isArray(data?.items)) return data.items
    return []
  })()

  async function startCheckout() {
    if (!supabase || !provider || !selected) return
    setCheckoutLoading(true)
    setCheckoutError('')
    const type = selected === 'airtime_providers' ? 'airtime' : selected === 'data_providers' ? 'data' : selected === 'electricity_providers' ? 'electricity' : 'cable'
    const price = type === 'airtime' || type === 'electricity' ? Number(amountInput) : Number(selectedPackage?.price)
    const identifier = type === 'airtime' || type === 'data' ? phoneNumber.trim() : type === 'electricity' ? meterNumber.trim() : smartCardNumber.trim()
    if (!Number.isFinite(price) || price < 100 || !identifier) {
      setCheckoutError(hausa ? 'Duba lambar abokin ciniki da kuɗin da aka shigar. Mafi ƙarancin kuɗi ₦100 ne.' : 'Check the customer number and amount. Minimum checkout amount is ₦100.')
      setCheckoutLoading(false)
      return
    }
    const purchase_payload: Record<string, unknown> = { service: provider.slug }
    if (type === 'airtime') Object.assign(purchase_payload, { phoneNumber: identifier, amount: price })
    if (type === 'data') Object.assign(purchase_payload, { phoneNumber: identifier, code: selectedPackage?.code, amount: price })
    if (type === 'electricity') Object.assign(purchase_payload, { meterNumber: identifier, meterType, customerName: validationDetails?.customerName, customerAddress: validationDetails?.customerAddress, amount: price })
    if (type === 'cable') Object.assign(purchase_payload, { smartCardNumber: identifier, packageCode: selectedPackage?.code, customerName: validationDetails?.customerName, amount: price })
    try {
      const { data, error } = await supabase.functions.invoke('tamipay-checkout', {
        body: { action: 'create_checkout', service_type: type, biller: provider.name, customer_identifier: identifier, amount_kobo: Math.round(price * 100), purchase_payload }
      })
      if (error || !data?.ok || !data?.checkout_url) {
        setCheckoutError(data?.error || error?.message || 'Could not start secure checkout.')
        await loadOrders()
        return
      }
      window.location.assign(data.checkout_url)
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Could not connect to secure checkout. Check your order history before trying again.')
      await loadOrders()
    } finally {
      setCheckoutLoading(false)
    }
  }

  return <>
    <div className="service-notice">
      {hausa
        ? 'An haɗa Paybeta Sandbox. Za ka iya duba kamfanoni, kunshe-kunshe da tantance bayanai. Ana iya gwada Checkout na Sandbox; ba a kunna sayen sabis na gaske ko aika recharge ba tukuna.'
        : 'Paybeta Sandbox is connected. Browse providers, bundles and validate customer details. Test checkout is available; live payments and automatic service fulfillment remain disabled.'}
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
          onClick={() => { setProvider(item); setResult(null); setSelectedPackage(null); setValidationDetails(null); setCheckoutError('') }}>
          {item.logo ? <img src={item.logo} alt="" loading="lazy" /> : <span className="provider-fallback">✓</span>}
          <span className="provider-copy"><b>{item.name}</b><small>{item.slug}</small></span>
          <span className="provider-available">{provider?.slug === item.slug ? (hausa ? 'An zaɓa' : 'Selected') : (hausa ? 'Zaɓa' : 'Select')}</span>
        </button>)}
      </div>}

      {provider && selected === 'data_providers' && <div className="service-action">
        <h4>{hausa ? 'Kunshin Data' : 'Data bundles'}</h4>
        <p>{hausa ? 'Duba kunshin da wannan kamfani ke bayarwa.' : 'Load available packages for this network.'}</p>
        <button className="secondary-action" disabled={!!loading} onClick={() => { setSelectedPackage(null); void callApi(dataAction, { service: provider.slug }) }}>
          {loading === dataAction ? 'Loading…' : (hausa ? 'Duba kunshe-kunshe' : 'Load bundles')}
        </button>
      </div>}

      {provider && selected === 'cable_providers' && <div className="service-action">
        <h4>{hausa ? 'Kunshin Cable TV' : 'Cable bouquets'}</h4>
        <button className="secondary-action" disabled={!!loading} onClick={() => { setSelectedPackage(null); void callApi(cableAction, { service: provider.slug }) }}>
          {loading === cableAction ? 'Loading…' : (hausa ? 'Duba kunshe-kunshe' : 'Load bouquets')}
        </button>
      </div>}

      {provider && selected === 'electricity_providers' && <div className="service-action">
        <h4>{hausa ? 'Tantance mitar wuta' : 'Validate electricity meter'}</h4>
        <label>{hausa ? 'Lambar meter' : 'Meter number'}</label>
        <input value={meterNumber} onChange={e => setMeterNumber(e.target.value)} inputMode="numeric" maxLength={30} placeholder="Enter meter number" />
        <label>{hausa ? 'Nau’in meter' : 'Meter type'}</label>
        <select value={meterType} onChange={e => setMeterType(e.target.value)}><option value="prepaid">Prepaid</option><option value="postpaid">Postpaid</option></select>
        <button className="secondary-action" disabled={!!loading || meterNumber.trim().length < 5} onClick={async () => { const value = await callApi(validateAction, { service: provider.slug, meterNumber: meterNumber.trim(), meterType }); const d: any = value; setValidationDetails(d?.data ?? d) }}>
          {loading === validateAction ? 'Checking…' : (hausa ? 'Tantance meter' : 'Validate meter')}
        </button>
      </div>}

      {provider && selected === 'cable_providers' && <div className="service-action">
        <h4>{hausa ? 'Tantance Smartcard' : 'Validate smartcard'}</h4>
        <label>{hausa ? 'Lambar Smartcard' : 'Smartcard number'}</label>
        <input value={smartCardNumber} onChange={e => setSmartCardNumber(e.target.value)} inputMode="numeric" maxLength={30} placeholder="Enter smartcard number" />
        <button className="secondary-action" disabled={!!loading || smartCardNumber.trim().length < 5} onClick={async () => { const value = await callApi(validateAction, { service: provider.slug, smartCardNumber: smartCardNumber.trim() }); const d: any = value; setValidationDetails(d?.data ?? d) }}>
          {loading === validateAction ? 'Checking…' : (hausa ? 'Tantance Smartcard' : 'Validate smartcard')}
        </button>
      </div>}


      {(selected === 'airtime_providers' || selected === 'data_providers') && provider && <div className="service-action">
        <h4>{hausa ? 'Bayanan saye' : 'Purchase details'}</h4>
        <label>{hausa ? 'Lambar waya' : 'Phone number'}</label>
        <input value={phoneNumber} onChange={e => setPhoneNumber(e.target.value)} inputMode="numeric" maxLength={11} placeholder="08012345678" />
        {selected === 'airtime_providers' ? <>
          <label>{hausa ? 'Adadin kuɗi (₦)' : 'Amount (₦)'}</label>
          <input value={amountInput} onChange={e => setAmountInput(e.target.value)} type="number" min="100" step="1" />
        </> : <>
          <label>{hausa ? 'Zaɓi kunshin Data' : 'Choose data bundle'}</label>
          <select value={selectedPackage?.code ?? ''} onChange={e => setSelectedPackage(catalogItems.find(x => String(x.code) === e.target.value) ?? null)}>
            <option value="">{hausa ? 'Zaɓi kunshi' : 'Select a bundle'}</option>
            {catalogItems.map((item, i) => <option key={String(item.code ?? i)} value={String(item.code)}>{item.description ?? item.name ?? item.code} — ₦{item.price}</option>)}
          </select>
        </>}
        <button className="secondary-action" disabled={checkoutLoading || (selected === 'data_providers' && !selectedPackage)} onClick={() => void startCheckout()}>
          {checkoutLoading ? (hausa ? 'Ana buɗe biyan kuɗi…' : 'Preparing checkout…') : (hausa ? 'Ci gaba zuwa biyan kuɗi' : 'Continue to payment')}
        </button>
      </div>}

      {selected === 'electricity_providers' && provider && validationDetails && <div className="service-action">
        <p><b>{validationDetails.customerName}</b><br />{validationDetails.customerAddress}</p>
        <label>{hausa ? 'Adadin kuɗin wuta (₦)' : 'Electricity amount (₦)'}</label>
        <input value={amountInput} onChange={e => setAmountInput(e.target.value)} type="number" min="100" step="1" />
        <button className="secondary-action" disabled={checkoutLoading} onClick={() => void startCheckout()}>
          {checkoutLoading ? '…' : (hausa ? 'Ci gaba zuwa biyan kuɗi' : 'Continue to payment')}
        </button>
      </div>}

      {selected === 'cable_providers' && provider && validationDetails && <div className="service-action">
        <p><b>{validationDetails.customerName}</b></p>
        <label>{hausa ? 'Zaɓi kunshin' : 'Choose bouquet'}</label>
        <select value={selectedPackage?.code ?? ''} onChange={e => setSelectedPackage(catalogItems.find(x => String(x.code) === e.target.value) ?? null)}>
          <option value="">{hausa ? 'Zaɓi kunshi' : 'Select a bouquet'}</option>
          {catalogItems.map((item, i) => <option key={String(item.code ?? i)} value={String(item.code)}>{item.description ?? item.name ?? item.code} — ₦{item.price}</option>)}
        </select>
        <button className="secondary-action" disabled={checkoutLoading || !selectedPackage} onClick={() => void startCheckout()}>
          {checkoutLoading ? '…' : (hausa ? 'Ci gaba zuwa biyan kuɗi' : 'Continue to payment')}
        </button>
      </div>}
      {checkoutError && <p className="error">{checkoutError}</p>}

      {errors[dataAction] && <p className="error">{errors[dataAction]}</p>}
      {errors[cableAction] && <p className="error">{errors[cableAction]}</p>}
      {errors[validateAction] && <p className="error">{errors[validateAction]}</p>}
      {result !== null && <div className="api-result"><b>{hausa ? 'Amsar Paybeta' : 'Paybeta response'}</b><pre>{JSON.stringify(result, null, 2)}</pre></div>}
      <p className="provider-footnote">{hausa
        ? 'Ana amfani da Sandbox ne kawai domin gwajin Checkout. Ba a kunna ciniki da kuɗin gaske ko aika recharge ta atomatik ba.'
        : 'Sandbox checkout testing only. Live payments and automatic airtime, data, electricity or cable fulfillment are not enabled.'}</p>
    </section>}

    <section className="orders-panel">
      <div className="provider-heading"><h3>{hausa ? 'Tarihin odarka' : 'Your order history'}</h3>
        <button type="button" className="text-button" onClick={() => void loadOrders()}>{ordersLoading ? '…' : (hausa ? 'Sabunta' : 'Refresh')}</button></div>
      {errors.orders && <p className="error">{errors.orders}</p>}
      {ordersLoading ? <p className="provider-message">{hausa ? 'Ana loda odar…' : 'Loading orders…'}</p> :
        orders.length === 0 ? <p className="provider-message">{hausa ? 'Ba ka da oda tukuna.' : 'No orders yet.'}</p> :
        <div className="order-list">{orders.map(order => <article className="order-item" key={order.id}>
          <div><b>{order.service_type.toUpperCase()} · {order.biller}</b><small>{order.reference}</small><small>{new Date(order.created_at).toLocaleString()}</small></div>
          <div className="order-meta"><b>{money(order.amount_kobo)}</b><small>{hausa ? ({ pending: 'Ana jira', successful: 'An biya', failed: 'Ya gaza', expired: 'Lokaci ya ƙare' }[order.payment_status] ?? order.payment_status) : (labels[order.payment_status] ?? order.payment_status)}</small><small>{hausa ? ({ not_started: 'Ba a fara ba', processing: 'Ana aiwatarwa', pending: 'Ana jira', successful: 'An kammala', failed: 'Ya gaza' }[order.fulfillment_status] ?? order.fulfillment_status) : (labels[order.fulfillment_status] ?? order.fulfillment_status)}</small></div>
        </article>)}</div>}
    </section>
  </>
}
