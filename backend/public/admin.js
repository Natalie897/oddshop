'use strict'

let adminToken = ''
const $ = id => document.getElementById(id)
const setMessage = message => { $('message').textContent = message }

async function api(url, method = 'GET', body) {
  const response = await fetch(url, {
    method,
    headers: {
      'Authorization': `Bearer ${adminToken}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
  return data
}

const input = (value, type = 'text') => {
  const el = document.createElement('input')
  el.type = type
  el.value = value == null ? '' : String(value)
  return el
}
const textarea = value => {
  const el = document.createElement('textarea')
  el.value = value || ''
  el.rows = 3
  return el
}
const labeled = (title, control) => {
  const label = document.createElement('label')
  label.append(title, control)
  return label
}
const button = (label, handler, className = '') => {
  const el = document.createElement('button')
  el.type = 'button'
  el.textContent = label
  if (className) el.className = className
  el.addEventListener('click', async () => {
    el.disabled = true
    try { await handler(); setMessage('Сохранено') } catch (err) { setMessage(err.message) }
    finally { el.disabled = false }
  })
  return el
}

function productRow(product) {
  const root = document.createElement('article')
  root.className = 'product'
  const heading = document.createElement('h3')
  heading.textContent = product.name
  const subtitle = document.createElement('small')
  subtitle.textContent = product.id + ' · ' + product.sku
  const grid = document.createElement('div')
  grid.className = 'grid'
  const name = input(product.name)
  const category = input(product.category)
  const sku = input(product.sku)
  const description = textarea(product.description)
  const active = document.createElement('input')
  active.type = 'checkbox'; active.checked = product.active; active.style.width = 'auto'
  grid.append(labeled('Название', name), labeled('Категория', category), labeled('SKU товара', sku), labeled('Описание', description), labeled('Активен в каталоге', active))
  const images = textarea(product.images.join('\n'))
  images.className = 'photos'
  const actions = document.createElement('div')
  actions.className = 'actions'
  actions.append(
    button('Сохранить товар', async () => {
      await api(`/api/admin/products/${encodeURIComponent(product.id)}`, 'PATCH', { name: name.value, category: category.value, sku: sku.value, description: description.value, active: active.checked })
      await load()
    }),
    button('Сохранить фотографии', async () => {
      const urls = images.value.split('\n').map(v => v.trim()).filter(Boolean)
      await api(`/api/admin/products/${encodeURIComponent(product.id)}/images`, 'PUT', { images: urls })
      await load()
    }, 'secondary'),
  )
  root.append(heading, subtitle, grid, labeled('Фото: один путь на строку', images), actions)
  for (const variant of product.variants) {
    const v = document.createElement('div')
    v.className = 'variant'
    const label = document.createElement('h4')
    label.textContent = variant.size ?? 'Без размера'
    const row = document.createElement('div')
    row.className = 'row'
    const variantSku = input(variant.sku)
    const variantSize = input(variant.size ?? '')
    const price = input(variant.priceRub, 'number')
    price.min = 0; price.step = '1'
    const stock = input(variant.stock, 'number')
    stock.min = 0; stock.step = '1'
    const enabled = document.createElement('input')
    enabled.type = 'checkbox'; enabled.checked = variant.active; enabled.style.width = 'auto'
    row.append(
      labeled('SKU варианта', variantSku),
      labeled('Размер', variantSize),
      labeled('Цена, ₽', price),
      labeled('Остаток, шт.', stock),
      labeled('Активен', enabled),
    )
    // Price/status and stock are intentionally separate API calls (stock is an atomic delta).
    row.append(button('Сохранить', async () => {
      const desiredPrice = Number(price.value)
      const desiredStock = Number(stock.value)
      if (!Number.isSafeInteger(desiredPrice) || desiredPrice < 0 || !Number.isSafeInteger(desiredStock) || desiredStock < 0) throw new Error('Цена и остаток должны быть неотрицательными целыми числами')
      await api(`/api/admin/variants/${encodeURIComponent(variant.id)}`, 'PATCH', {
        sku: variantSku.value.trim(),
        size: variantSize.value.trim() || null,
        priceRub: desiredPrice,
        active: enabled.checked,
      })
      const delta = desiredStock - variant.stock
      if (delta) await api(`/api/admin/variants/${encodeURIComponent(variant.id)}/stock`, 'PATCH', { delta })
      await load()
    }))
    v.append(label, row)
    root.append(v)
  }
  return root
}

async function load() {
  const data = await api('/api/admin/products')
  $('add-panel').hidden = false
  $('catalog-panel').hidden = false
  $('products').replaceChildren(...data.items.map(productRow))
}

$('login').addEventListener('click', async () => {
  adminToken = $('token').value
  $('token').value = ''
  try { await load(); setMessage('Админка подключена') }
  catch (err) { adminToken = ''; setMessage(err.message) }
})
$('reload').addEventListener('click', () => load().catch(err => setMessage(err.message)))
$('create-form').addEventListener('submit', async event => {
  event.preventDefault()
  const form = event.currentTarget
  const fields = new FormData(form)
  const id = String(fields.get('id')).trim()
  const rawSizes = String(fields.get('sizes')).split(',').map(v => v.trim()).filter(Boolean)
  const sizes = rawSizes.length ? rawSizes : [null]
  const priceRub = Number(fields.get('priceRub'))
  const images = String(fields.get('images')).split('\n').map(v => v.trim()).filter(Boolean)
  const product = {
    id,
    name: String(fields.get('name')).trim(),
    category: String(fields.get('category')).trim(),
    sku: String(fields.get('sku')).trim(),
    description: String(fields.get('description')).trim(),
    images,
    variants: sizes.map(size => ({
      sku: `${id}-${(size || 'default').toLowerCase().replace(/\s+/g, '-')}`,
      size,
      priceRub,
      stock: 0,
    })),
  }
  try { await api('/api/admin/products', 'POST', product); form.reset(); await load(); setMessage('Товар добавлен') }
  catch (err) { setMessage(err.message) }
})
