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
  if (!response.ok) {
    const error = new Error(
      typeof data.error === 'string'
        ? data.error
        : `HTTP ${response.status}`
    )

    error.status = response.status
    error.code = typeof data.code === 'string' ? data.code : null

    throw error
  }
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
  const discount = input(product.discountPercent ?? 15, 'number')
  discount.min = '0'
  discount.max = '100'
  discount.step = '1'
  const description = textarea(product.description)
  const active = document.createElement('input')
  active.type = 'checkbox'; active.checked = product.active; active.style.width = 'auto'
  grid.append(labeled('Название', name), labeled('Категория', category), labeled('SKU товара', sku), labeled('Скидка, %', discount), labeled('Описание', description), labeled('Активен в каталоге', active))
  const images = textarea(product.images.join('\n'))
  images.className = 'photos'
  const actions = document.createElement('div')
  actions.className = 'actions'
  actions.append(
    button('Сохранить товар', async () => {
      await api(`/api/admin/products/${encodeURIComponent(product.id)}`, 'PATCH', { name: name.value, category: category.value, sku: sku.value, description: description.value, active: active.checked, discountPercent: Number(discount.value) })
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

let nextRequestCursor = null
let requestsLoadVersion = 0
let requestDetailVersion = 0

const requestMoney = kop => {
  if (!Number.isSafeInteger(kop)) return '—'

  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
  }).format(kop / 100)
}

function requestNoticeRow(message) {
  const row = document.createElement('tr')
  const cell = document.createElement('td')

  cell.colSpan = 7
  cell.textContent = message
  row.append(cell)

  return row
}

function requestRow(request) {
  const row = document.createElement('tr')

  const addCell = value => {
    const cell = document.createElement('td')
    cell.textContent = String(value ?? '—')
    row.append(cell)
    return cell
  }

  addCell(`#${request.requestNumber}`)

  const date = new Date(request.createdAt)
  addCell(
    Number.isNaN(date.getTime())
      ? '—'
      : date.toLocaleString('ru-RU')
  )

  addCell(request.customerName || 'Не указано')
  addCell(request.itemCount)
  addCell(requestMoney(request.totalKop))

  const statusCell = document.createElement('td')
  const status = document.createElement('span')

  status.className = 'request-status'
  status.dataset.status = request.status
  status.textContent = request.status

  statusCell.append(status)
  row.append(statusCell)

  const actionCell = document.createElement('td')
  const openButton = document.createElement('button')

  openButton.type = 'button'
  openButton.className = 'secondary'
  openButton.textContent = 'Открыть'

  openButton.addEventListener('click', () => {
    void showRequestDetails(request.id)
  })

  actionCell.append(openButton)
  row.append(actionCell)

  return row
}


function detailField(label, value) {
  const field = document.createElement('p')
  const name = document.createElement('strong')

  name.textContent = `${label}: `
  field.append(name, document.createTextNode(
    value === null || value === undefined || value === ''
      ? 'Не указано'
      : String(value)
  ))

  return field
}

function formatRequestDate(value) {
  if (!value) return '—'

  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('ru-RU')
}


let requestActionBusy = false

function requestActionErrorMessage(error) {
  if (error.status === 401) {
    return 'Ошибка авторизации. Войдите в админку повторно.'
  }

  if (error.status === 503) {
    return 'Авторизация администратора не настроена на сервере.'
  }

  if (
    error.status === 409 &&
    error.code === 'INSUFFICIENT_STOCK'
  ) {
    return 'Недостаточно товара на складе. Проверьте остатки перед подтверждением.'
  }

  if (
    error.status === 409 &&
    error.code === 'INVALID_STATUS'
  ) {
    return 'Статус заявки уже изменился. Обновите данные.'
  }

  return error instanceof Error
    ? error.message
    : 'Не удалось изменить заявку'
}

async function runRequestAction(id, action) {
  if (requestActionBusy) return

  if (action === 'confirm') {
    if (!window.confirm(
      'Подтвердить заявку? Товары будут зарезервированы.'
    )) return
  }

  if (action === 'cancel') {
    if (!window.confirm(
      'Отменить заявку? Это действие нельзя отменить через админку.'
    )) return
  }

  requestActionBusy = true

  const buttons = Array.from(
    $('request-details').querySelectorAll('button')
  )

  buttons.forEach(button => {
    button.disabled = true
  })

  const errorElement = $('request-action-error')

  if (errorElement) {
    errorElement.textContent = ''
  }

  try {
    const data = await api(
      `/api/admin/order-requests/${encodeURIComponent(id)}/${action}`,
      'POST'
    )

    if (
      !data.request ||
      !Array.isArray(data.request.items)
    ) {
      throw new Error('Некорректный ответ сервера')
    }

    // Обновляем таблицу и подробную карточку.
    await loadRequests()
    await showRequestDetails(id)

    $('requests-message').textContent =
      'Статус заявки успешно обновлён'
  } catch (error) {
    const currentError = $('request-action-error')

    if (currentError) {
      currentError.textContent = requestActionErrorMessage(error)
    } else {
      $('requests-message').textContent =
        requestActionErrorMessage(error)
    }
  } finally {
    requestActionBusy = false

    buttons.forEach(button => {
      button.disabled = false
    })
  }
}

function requestActionButton(label, id, action) {
  const el = document.createElement('button')

  el.type = 'button'
  el.textContent = label

  if (action === 'cancel') {
    el.className = 'secondary'
  }

  el.addEventListener('click', () => {
    void runRequestAction(id, action)
  })

  return el
}


const MANUAL_PAYMENT_ENABLED = false

async function runOrderAction(request, action) {
  if (requestActionBusy || !request.orderId) return

  const question = action === 'pay'
    ? 'Подтвердить, что оплата действительно получена?'
    : 'Отменить заказ и вернуть зарезервированные товары на склад?'

  if (!window.confirm(question)) return

  requestActionBusy = true

  const buttons = Array.from(
    $('request-details').querySelectorAll('button')
  )

  buttons.forEach(button => {
    button.disabled = true
  })

  const errorElement = $('request-action-error')
  if (errorElement) errorElement.textContent = ''

  let actionCompleted = false

  try {
    await api(
      `/api/admin/orders/${encodeURIComponent(request.orderId)}/${action}`,
      'POST'
    )

    actionCompleted = true

    $('requests-message').textContent = action === 'pay'
      ? 'Оплата подтверждена'
      : 'Заказ отменён, резерв освобождён'

    await loadRequests()
    await showRequestDetails(request.id)

  } catch (error) {
    const message = actionCompleted
      ? 'Действие выполнено, но не удалось обновить данные. Перезагрузите заявку.'
      : requestActionErrorMessage(error)

    const currentError = $('request-action-error')

    if (currentError) {
      currentError.textContent = message
    } else {
      $('requests-message').textContent = message
    }

  } finally {
    requestActionBusy = false

    buttons.forEach(button => {
      button.disabled = false
    })
  }
}

function orderActionButton(label, request, action) {
  const el = document.createElement('button')

  el.type = 'button'
  el.textContent = label

  if (action === 'cancel') {
    el.className = 'secondary'
  }

  el.addEventListener('click', () => {
    void runOrderAction(request, action)
  })

  return el
}

function renderRequestDetails(request) {
  const root = $('request-details')

  const heading = document.createElement('h3')
  heading.textContent = `Заявка №${request.requestNumber}`

  const info = document.createElement('div')
  info.className = 'request-detail-grid'

  info.append(
    detailField('Статус заявки', request.status),
    detailField('Статус заказа', request.orderStatus ?? '—'),
    detailField('Статус оплаты', request.paymentStatus ?? '—'),

    detailField('Создана', formatRequestDate(request.createdAt)),
    detailField('Обновлена', formatRequestDate(request.updatedAt)),
    detailField('Подтверждена', formatRequestDate(request.confirmedAt)),
    detailField('Резерв до', formatRequestDate(request.expiresAt)),

    detailField('Номер заказа (ID)', request.orderId ?? '—'),

    detailField('Имя покупателя', request.customerName),
    detailField('Телефон', request.customerPhone),
    detailField('Email', request.customerEmail),

    detailField('Способ доставки', request.deliveryMethod),
    detailField('Город', request.deliveryCity),
    detailField('Тип доставки', request.deliveryType),
    detailField('Адрес', request.deliveryAddress),
    detailField('Пункт выдачи', request.pickupPointId),
  )


  const itemsHeading = document.createElement('h4')
  itemsHeading.textContent = 'Товары'

  const itemsList = document.createElement('div')
  itemsList.className = 'request-items'

  for (const item of request.items ?? []) {
    const itemRow = document.createElement('div')
    itemRow.className = 'request-item'

    const title = document.createElement('span')
    title.textContent =
      `${item.name}${item.size ? ` (${item.size})` : ''} × ${item.quantity}`

    const price = document.createElement('strong')
    price.textContent = requestMoney(item.lineTotalKop)

    itemRow.append(title, price)
    itemsList.append(itemRow)
  }

  const totals = document.createElement('div')
  totals.className = 'request-totals'

  totals.append(
    detailField('Сумма товаров', requestMoney(request.subtotalKop)),
    detailField('Скидка', requestMoney(request.discountTotalKop)),
    detailField('Доставка', requestMoney(request.deliveryPriceKop)),
    detailField('Итого', requestMoney(request.totalKop)),
  )

const actions = document.createElement('div')
actions.className = 'request-actions'

if (request.status === 'NEW') {
  actions.append(
    requestActionButton('Связались', request.id, 'contact'),
    requestActionButton('Подтвердить', request.id, 'confirm'),
    requestActionButton('Отменить', request.id, 'cancel')
  )
}

if (request.status === 'CONTACTED') {
  actions.append(
    requestActionButton('Подтвердить', request.id, 'confirm'),
    requestActionButton('Отменить', request.id, 'cancel')
  )
}


if (request.status === 'CONFIRMED') {
  const hasUnpaidOrder =
    Boolean(request.orderId) &&
    request.orderStatus === 'NEW' &&
    request.paymentStatus === 'NOT_STARTED'

  const expiryTime = Date.parse(request.expiresAt ?? '')

  const reservationValid =
    Number.isFinite(expiryTime) &&
    expiryTime > Date.now()

  if (hasUnpaidOrder) {
    if (MANUAL_PAYMENT_ENABLED && reservationValid) {
      actions.append(
        orderActionButton(
          'Подтвердить оплату',
          request,
          'pay'
        )
      )
    }

    actions.append(
      orderActionButton(
        'Отменить заказ',
        request,
        'cancel'
      )
    )
  } else {
    const notice = document.createElement('p')
    notice.className = 'muted'
    notice.textContent =
      'Для текущего состояния заказа действия недоступны.'

    actions.append(notice)
  }
}

if (request.status === 'CANCELLED') {
  const notice = document.createElement('p')
  notice.className = 'muted'
  notice.textContent = 'Заявка отменена.'

  actions.append(notice)
}

const actionError = document.createElement('p')
actionError.id = 'request-action-error'
actionError.className = 'message'
actionError.setAttribute('role', 'alert')

root.replaceChildren(
  heading,
  info,
  itemsHeading,
  itemsList,
  totals,
  actions,
  actionError
)
}

async function showRequestDetails(id) {
  const version = ++requestDetailVersion
  const root = $('request-details')

  root.hidden = false
  root.textContent = 'Загрузка заявки...'

  try {
    const data = await api(
      `/api/admin/order-requests/${encodeURIComponent(id)}`
    )

    if (version !== requestDetailVersion) return

    if (
      !data.request ||
      !Array.isArray(data.request.items)
    ) {
      throw new Error('Некорректный ответ сервера')
    }

    renderRequestDetails(data.request)
  } catch (error) {
    if (version !== requestDetailVersion) return

    root.textContent =
      error instanceof Error
        ? `Не удалось загрузить заявку: ${error.message}`
        : 'Не удалось загрузить заявку'
  }
}

async function loadRequests({ append = false } = {}) {
  const tableBody = $('requests-body')
  const message = $('requests-message')
  const moreButton = $('requests-more')

  if (append && !nextRequestCursor) return

  const version = ++requestsLoadVersion
  const cursor = append ? nextRequestCursor : null

  if (!append) {
    nextRequestCursor = null
    ++requestDetailVersion
    tableBody.replaceChildren(
      requestNoticeRow('Загрузка заявок...')
    )
    $('request-details').hidden = true
  }

  message.textContent = ''
  moreButton.disabled = true
  moreButton.hidden = true

  const params = new URLSearchParams({
    limit: '20',
  })

  const selectedStatus = $('requests-status').value

  if (selectedStatus) {
    params.set('status', selectedStatus)
  }

  if (cursor) {
    params.set('cursor', cursor)
  }

  try {
    const data = await api(
      `/api/admin/order-requests?${params.toString()}`
    )

    // Игнорируем устаревший ответ, если фильтр уже изменён.
    if (version !== requestsLoadVersion) return

    if (!Array.isArray(data.items)) {
      throw new Error('Некорректный ответ сервера')
    }

    const rows = data.items.map(requestRow)

    if (append) {
      tableBody.append(...rows)
    } else {
      tableBody.replaceChildren(
        ...(rows.length
          ? rows
          : [requestNoticeRow('Заявок пока нет')])
      )
    }

    nextRequestCursor =
      typeof data.nextCursor === 'string' && data.nextCursor
        ? data.nextCursor
        : null

  } catch (error) {
    if (version !== requestsLoadVersion) return

    message.textContent =
      error instanceof Error
        ? error.message
        : 'Не удалось загрузить заявки'

    if (!append) {
      tableBody.replaceChildren(
        requestNoticeRow('Ошибка загрузки заявок')
      )
    }
  } finally {
    if (version === requestsLoadVersion) {
      moreButton.disabled = false
      moreButton.hidden = !nextRequestCursor
    }
  }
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
  try {
    await load()

    $('requests-panel').hidden = false
    void loadRequests()

    setMessage('Админка подключена')
  }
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
  const discountPercent = Number(fields.get('discountPercent'))
  const images = String(fields.get('images')).split('\n').map(v => v.trim()).filter(Boolean)
  const product = {
    id,
    name: String(fields.get('name')).trim(),
    category: String(fields.get('category')).trim(),
    sku: String(fields.get('sku')).trim(),
    description: String(fields.get('description')).trim(),
    discountPercent,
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


$('requests-status').addEventListener('change', () => {
  void loadRequests()
})

$('requests-reload').addEventListener('click', () => {
  void loadRequests()
})

$('requests-more').addEventListener('click', () => {
  void loadRequests({ append: true })
})
