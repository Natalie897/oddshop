# ODD SHOP ? Telegram MVP API

## Authentication

All /api/admin endpoints require:

Authorization: Bearer <ADMIN_TOKEN>

Never include ADMIN_TOKEN in the public frontend bundle.

## Public endpoint

POST /api/order-requests

Creates a NEW order request without reserving stock.
Repeated identical idempotency keys return the existing request.
Reusing a key with a different payload returns 409.

## Admin endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /api/admin/order-requests | List requests |
| GET | /api/admin/order-requests/:id | Request details |
| POST | /api/admin/order-requests/:id/contact | Mark contacted |
| POST | /api/admin/order-requests/:id/confirm | Confirm and reserve |
| POST | /api/admin/order-requests/:id/cancel | Cancel before confirmation |
| POST | /api/admin/orders/:id/pay | Mark payment received |
| POST | /api/admin/orders/:id/cancel | Cancel order and release stock |

Request endpoints use request ID.
Order endpoints use orderId.

All admin POST actions require no request body.

## List

GET /api/admin/order-requests?status=NEW&limit=20

Optional query parameters:

- status: NEW, CONTACTED, CONFIRMED, CANCELLED
- limit: integer 1-100, default 20
- cursor: nextCursor from previous response

Newest requests first.

Response:

{
  "items": [],
  "nextCursor": null
}

List item fields:

id, requestNumber, status, customerName,
totalKop, currency, deliveryMethod, createdAt,
orderId, itemCount, orderStatus, paymentStatus, expiresAt.

itemCount is the sum of item quantities.

## Request details

GET /api/admin/order-requests/:id

Response wrapper:

{
  "request": {}
}

Request fields:

id, requestNumber, status, orderId,
orderStatus, paymentStatus, expiresAt,
customerName, customerPhone, customerEmail,
deliveryMethod, deliveryCity, deliveryType,
deliveryAddress, pickupPointId,
currency, subtotalKop, discountTotalKop,
deliveryPriceKop, totalKop,
createdAt, updatedAt, confirmedAt, items.

Item fields:

productId, variantId, name, size, quantity,
unitPriceKop, discountKop, lineTotalKop.

Money is represented as integer kopecks.
Currency is RUB.
Dates use ISO 8601.
Absent optional values are null.

## Request actions

Contact:
NEW -> CONTACTED.
Repeated contact on CONTACTED returns 200.

Confirm:
NEW or CONTACTED -> CONFIRMED.
Creates an Order and reserves stock atomically.
Uses the original request price snapshot.
Repeated confirmation returns the existing linked order.
Insufficient stock returns 409 without partial reservation.

Cancel:
NEW or CONTACTED -> CANCELLED.
Repeated cancellation of an unconfirmed request returns 200.
Confirmed requests must be cancelled through the order endpoint.

Successful request actions return the same
{ "request": ... } structure as request details.

## Order actions

POST /api/admin/orders/:id/pay

Marks an unpaid, unexpired Telegram order as paid.
Order status becomes PAID.
Payment status becomes SUCCEEDED.
Reservation becomes CONSUMED.
Stock is not decremented again.

Response fields:
id, status, paymentStatus.

Repeated successful payment returns 200.
This endpoint records manual seller confirmation,
not payment provider verification.

POST /api/admin/orders/:id/cancel

Cancels an unpaid NEW order.
Returns stock and cancels the linked request atomically.

Response fields:
id, status, releasedItems.

Repeated order cancellation returns 409.

## Reservation

TELEGRAM_RESERVATION_MINUTES defaults to 1440.
Allowed range: 1-10080 minutes.
The expiry worker runs every 60 seconds.

Expired unpaid orders are cancelled and stock is released.

The linked request remains CONFIRMED after payment.
orderStatus and paymentStatus represent payment progress.

Before confirmation:
orderId, orderStatus, paymentStatus, expiresAt are null.

After confirmation:
orderStatus = NEW
paymentStatus = NOT_STARTED

After payment:
orderStatus = PAID
paymentStatus = SUCCEEDED

After order cancellation:
request status = CANCELLED
orderStatus = CANCELLED

expiresAt is retained for history.
Do not display an active countdown for paid or cancelled orders.

## Errors

Response:
{ "error": "...", "code": "..." }

The code field is optional.

400 - Invalid request
401 - Missing or invalid admin token
404 - Resource not found
409 - Conflict or invalid transition
422 - Order quote validation failed
500 - Internal server error
503 - Admin authentication not configured

Business error codes:

REQUEST_NOT_FOUND
ORDER_NOT_FOUND
INVALID_STATUS
INVALID_REQUEST
INSUFFICIENT_STOCK
INVALID_RESERVATION

## MVP limitations

Delivery prices are preliminary, not live carrier tariffs.
No automatic payment verification.
No refund or shipment management endpoints.
No editing of request items or delivery details.
Reservation duration and manual payment workflow
require business owner approval before production.
