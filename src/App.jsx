import { useEffect, useMemo, useState } from 'react'
import { supabase, supabaseConfigError } from './lib/supabase'

const productInitial = {
  name: '',
  sku: '',
  category: '',
  price: '',
  stock: '',
  status: 'on_sale',
}

const customerInitial = {
  name: '',
  company: '',
  phone: '',
  city: '',
  status: 'active',
}

const orderInitial = {
  customer_id: '',
  product_id: '',
  quantity: 1,
  status: 'pending',
}

function formatMoney(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(Number(value || 0))
}

function formatTime(value) {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(value))
}

export default function App() {
  const [session, setSession] = useState(null)
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [products, setProducts] = useState([])
  const [customers, setCustomers] = useState([])
  const [orders, setOrders] = useState([])
  const [productForm, setProductForm] = useState(productInitial)
  const [customerForm, setCustomerForm] = useState(customerInitial)
  const [orderForm, setOrderForm] = useState(orderInitial)

  useEffect(() => {
    async function bootstrap() {
      if (!supabase) {
        setLoading(false)
        return
      }

      const {
        data: { session: currentSession },
      } = await supabase.auth.getSession()

      setSession(currentSession)
      if (currentSession) {
        await ensureSeeded()
        await refreshData()
      }
      setLoading(false)
    }

    bootstrap()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      setSession(nextSession)

      if (nextSession) {
        await ensureSeeded()
        await refreshData()
      } else {
        setCustomers([])
        setProducts([])
        setOrders([])
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  async function ensureSeeded() {
    if (!supabase) {
      return
    }

    const { error } = await supabase.rpc('seed_demo_workspace')

    if (error) {
      setMessage(error.message)
    }
  }

  async function refreshData() {
    if (!supabase) {
      return
    }

    const [{ data: customerRows, error: customerError }, { data: productRows, error: productError }, { data: orderRows, error: orderError }] =
      await Promise.all([
        supabase.from('customers').select('*').order('created_at', { ascending: false }),
        supabase.from('products').select('*').order('created_at', { ascending: false }),
        supabase
          .from('orders')
          .select('id, quantity, total_amount, status, ordered_at, customers(name, company), products(name, sku)')
          .order('ordered_at', { ascending: false }),
      ])

    if (customerError || productError || orderError) {
      setMessage(customerError?.message || productError?.message || orderError?.message || 'Failed to load data.')
      return
    }

    setCustomers(customerRows ?? [])
    setProducts(productRows ?? [])
    setOrders(orderRows ?? [])
  }

  const dashboard = useMemo(() => {
    const totalSales = orders.reduce((sum, item) => sum + Number(item.total_amount || 0), 0)
    const lowStock = products.filter((item) => item.stock <= 10).length
    const activeCustomers = customers.filter((item) => item.status === 'active').length

    return [
      { label: 'Revenue', value: formatMoney(totalSales), tone: 'gold' },
      { label: 'Products', value: String(products.length), tone: 'teal' },
      { label: 'Active Customers', value: String(activeCustomers), tone: 'coral' },
      { label: 'Low Stock', value: String(lowStock), tone: 'ink' },
    ]
  }, [customers, orders, products])

  const selectedProduct = products.find((item) => item.id === orderForm.product_id)
  const orderPreviewTotal = Number(selectedProduct?.price || 0) * Number(orderForm.quantity || 0)

  async function sendMagicLink(event) {
    event.preventDefault()
    if (!supabase) {
      setMessage(supabaseConfigError)
      return
    }

    setSaving(true)
    setMessage('')

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: window.location.origin,
      },
    })

    setSaving(false)
    setMessage(error ? error.message : 'Magic link sent to your email.')
  }

  async function createProduct(event) {
    event.preventDefault()
    if (!supabase) {
      setMessage(supabaseConfigError)
      return
    }

    if (!session) {
      setMessage('Sign in before creating products.')
      return
    }

    setSaving(true)
    const payload = {
      ...productForm,
      owner_id: session.user.id,
      price: Number(productForm.price),
      stock: Number(productForm.stock),
    }

    const { error } = await supabase.from('products').insert(payload)
    setSaving(false)

    if (error) {
      setMessage(error.message)
      return
    }

    setProductForm(productInitial)
    setMessage('Product created.')
    await refreshData()
  }

  async function createCustomer(event) {
    event.preventDefault()
    if (!supabase) {
      setMessage(supabaseConfigError)
      return
    }

    if (!session) {
      setMessage('Sign in before creating customers.')
      return
    }

    setSaving(true)
    const payload = {
      ...customerForm,
      owner_id: session.user.id,
    }

    const { error } = await supabase.from('customers').insert(payload)
    setSaving(false)

    if (error) {
      setMessage(error.message)
      return
    }

    setCustomerForm(customerInitial)
    setMessage('Customer created.')
    await refreshData()
  }

  async function createOrder(event) {
    event.preventDefault()
    if (!supabase) {
      setMessage(supabaseConfigError)
      return
    }

    if (!session) {
      setMessage('Sign in before creating orders.')
      return
    }

    if (!selectedProduct) {
      setMessage('Choose a product first.')
      return
    }

    setSaving(true)
    const { error } = await supabase.from('orders').insert({
      owner_id: session.user.id,
      customer_id: orderForm.customer_id,
      product_id: orderForm.product_id,
      quantity: Number(orderForm.quantity),
      total_amount: orderPreviewTotal,
      status: orderForm.status,
    })
    setSaving(false)

    if (error) {
      setMessage(error.message)
      return
    }

    setOrderForm(orderInitial)
    setMessage('Order created.')
    await refreshData()
  }

  async function deleteRow(table, id) {
    if (!supabase) {
      setMessage(supabaseConfigError)
      return
    }

    if (!session) {
      setMessage('Sign in before deleting records.')
      return
    }

    setSaving(true)
    const { error } = await supabase.from(table).delete().eq('id', id)
    setSaving(false)

    if (error) {
      setMessage(error.message)
      return
    }

    setMessage('Record deleted.')
    await refreshData()
  }

  async function signOut() {
    if (!supabase) {
      return
    }

    await supabase.auth.signOut()
    setMessage('Signed out.')
  }

  if (loading) {
    return <div className="screen center">Loading admin workspace...</div>
  }

  if (supabaseConfigError) {
    return (
      <div className="screen">
        <div className="shell">
          <main className="content">
            <section className="panel">
              <div className="panel-head">
                <div>
                  <p className="eyebrow">Deployment Setup</p>
                  <h3>Supabase environment variables are missing</h3>
                </div>
              </div>
              <p className="muted">
                This deployment needs the two Vite environment variables below in Vercel.
              </p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Key</th>
                      <th>Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <strong>VITE_SUPABASE_URL</strong>
                      </td>
                      <td>https://gudqtyxlnwddlbyhqava.supabase.co</td>
                    </tr>
                    <tr>
                      <td>
                        <strong>VITE_SUPABASE_PUBLISHABLE_KEY</strong>
                      </td>
                      <td>Use the same publishable key as your local .env</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="hint">
                After adding them in Vercel Project Settings &gt; Environment Variables, redeploy the site.
              </p>
            </section>
          </main>
        </div>
      </div>
    )
  }

  return (
    <div className="screen">
      <div className="shell">
        <aside className="sidebar">
          <div>
            <p className="eyebrow">By Supabase</p>
            <h1>Northline Admin</h1>
            <p className="muted">
              A demo admin dashboard with products, customers, and orders.
            </p>
          </div>

          <div className="login-card">
            <h2>Admin Access</h2>
            {session ? (
              <>
                <p className="muted small">Signed in as {session.user.email}</p>
                <button className="ghost-button" onClick={signOut}>
                  Sign out
                </button>
              </>
            ) : (
              <form onSubmit={sendMagicLink} className="stack">
                <input
                  type="email"
                  placeholder="Enter email for a magic link"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
                <button className="primary-button" disabled={saving}>
                  Send login link
                </button>
              </form>
            )}
            <p className="hint">Each signed-in user only sees their own records.</p>
          </div>
        </aside>

        <main className="content">
          <section className="hero">
            <div>
              <p className="eyebrow">Dashboard</p>
              <h2>Workspace Overview</h2>
            </div>
            {message ? <div className="toast">{message}</div> : null}
          </section>

          <section className="stats-grid">
            {dashboard.map((item) => (
              <article key={item.label} className={`stat-card tone-${item.tone}`}>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </article>
            ))}
          </section>

          <section className="panel-grid">
            <article className="panel">
              <div className="panel-head">
                <div>
                  <p className="eyebrow">Products</p>
                  <h3>Catalog</h3>
                </div>
              </div>

              <form className="form-grid" onSubmit={createProduct}>
                <input
                  placeholder="Product name"
                  value={productForm.name}
                  onChange={(event) => setProductForm({ ...productForm, name: event.target.value })}
                  required
                />
                <input
                  placeholder="SKU"
                  value={productForm.sku}
                  onChange={(event) => setProductForm({ ...productForm, sku: event.target.value })}
                  required
                />
                <input
                  placeholder="Category"
                  value={productForm.category}
                  onChange={(event) => setProductForm({ ...productForm, category: event.target.value })}
                  required
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Price"
                  value={productForm.price}
                  onChange={(event) => setProductForm({ ...productForm, price: event.target.value })}
                  required
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Stock"
                  value={productForm.stock}
                  onChange={(event) => setProductForm({ ...productForm, stock: event.target.value })}
                  required
                />
                <select
                  value={productForm.status}
                  onChange={(event) => setProductForm({ ...productForm, status: event.target.value })}
                >
                  <option value="on_sale">On sale</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
                <button className="primary-button" disabled={saving}>
                  Add product
                </button>
              </form>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Category</th>
                      <th>Price</th>
                      <th>Stock</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.length === 0 ? (
                      <tr>
                        <td colSpan="5">Sign in to seed and manage products.</td>
                      </tr>
                    ) : null}
                    {products.map((product) => (
                      <tr key={product.id}>
                        <td>
                          <strong>{product.name}</strong>
                          <span>{product.sku}</span>
                        </td>
                        <td>{product.category}</td>
                        <td>{formatMoney(product.price)}</td>
                        <td>{product.stock}</td>
                        <td>
                          <button className="text-button" onClick={() => deleteRow('products', product.id)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>

            <article className="panel">
              <div className="panel-head">
                <div>
                  <p className="eyebrow">Customers</p>
                  <h3>Accounts</h3>
                </div>
              </div>

              <form className="form-grid" onSubmit={createCustomer}>
                <input
                  placeholder="Customer name"
                  value={customerForm.name}
                  onChange={(event) => setCustomerForm({ ...customerForm, name: event.target.value })}
                  required
                />
                <input
                  placeholder="Company"
                  value={customerForm.company}
                  onChange={(event) => setCustomerForm({ ...customerForm, company: event.target.value })}
                  required
                />
                <input
                  placeholder="Phone"
                  value={customerForm.phone}
                  onChange={(event) => setCustomerForm({ ...customerForm, phone: event.target.value })}
                />
                <input
                  placeholder="City"
                  value={customerForm.city}
                  onChange={(event) => setCustomerForm({ ...customerForm, city: event.target.value })}
                />
                <select
                  value={customerForm.status}
                  onChange={(event) => setCustomerForm({ ...customerForm, status: event.target.value })}
                >
                  <option value="active">Active</option>
                  <option value="pending">Pending</option>
                  <option value="inactive">Inactive</option>
                </select>
                <button className="primary-button" disabled={saving}>
                  Add customer
                </button>
              </form>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Company</th>
                      <th>City</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.length === 0 ? (
                      <tr>
                        <td colSpan="4">Sign in to seed and manage customers.</td>
                      </tr>
                    ) : null}
                    {customers.map((customer) => (
                      <tr key={customer.id}>
                        <td>
                          <strong>{customer.name}</strong>
                          <span>{customer.phone || 'No phone'}</span>
                        </td>
                        <td>{customer.company}</td>
                        <td>{customer.city || '-'}</td>
                        <td>
                          <button className="text-button" onClick={() => deleteRow('customers', customer.id)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          </section>

          <section className="panel order-panel">
            <div className="panel-head">
              <div>
                <p className="eyebrow">Orders</p>
                <h3>Transactions</h3>
              </div>
            </div>

            <form className="form-grid order-form" onSubmit={createOrder}>
              <select
                value={orderForm.customer_id}
                onChange={(event) => setOrderForm({ ...orderForm, customer_id: event.target.value })}
                required
              >
                <option value="">Select customer</option>
                {customers.map((customer) => (
                  <option value={customer.id} key={customer.id}>
                    {customer.name} / {customer.company}
                  </option>
                ))}
              </select>
              <select
                value={orderForm.product_id}
                onChange={(event) => setOrderForm({ ...orderForm, product_id: event.target.value })}
                required
              >
                <option value="">Select product</option>
                {products.map((product) => (
                  <option value={product.id} key={product.id}>
                    {product.name} / {formatMoney(product.price)}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                value={orderForm.quantity}
                onChange={(event) => setOrderForm({ ...orderForm, quantity: event.target.value })}
                required
              />
              <select
                value={orderForm.status}
                onChange={(event) => setOrderForm({ ...orderForm, status: event.target.value })}
              >
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
                <option value="shipped">Shipped</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <div className="preview-box">Order total: {formatMoney(orderPreviewTotal)}</div>
              <button className="primary-button" disabled={saving}>
                Add order
              </button>
            </form>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Product</th>
                    <th>Qty</th>
                    <th>Total</th>
                    <th>Date</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan="6">Sign in to seed and manage orders.</td>
                    </tr>
                  ) : null}
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <strong>{order.customers?.name || 'Unknown'}</strong>
                        <span>{order.customers?.company || '-'}</span>
                      </td>
                      <td>
                        <strong>{order.products?.name || 'Unknown'}</strong>
                        <span>{order.products?.sku || '-'}</span>
                      </td>
                      <td>{order.quantity}</td>
                      <td>{formatMoney(order.total_amount)}</td>
                      <td>{formatTime(order.ordered_at)}</td>
                      <td>
                        <button className="text-button" onClick={() => deleteRow('orders', order.id)}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}
