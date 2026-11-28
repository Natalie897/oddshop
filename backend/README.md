# ODD — Backend Catalog (Natalie's module)

This is an **isolated** TypeScript + Express 5 + PostgreSQL + Prisma 6 backend for the ODD store. It does not change the React root configuration, `package.json`, checkout or cart.

## Scope

- Public catalog: list, search, filter by category, product detail
- Data models: products, ordered images, variants (sizes, prices, stock)
- Admin API: create/update/archive products, images, variants, prices, atomic inventory adjustments
- Basic internal admin UI at `http://localhost:3001/admin`
- Initial seed of 9 existing ODD products with photo paths
- Validation, simple bearer-token admin protection, tests

**Not included:** Orders, payment, shipping, discount, user accounts, production-grade authentication and hosting. Another developer owns checkout and payment. This admin console is intended for local/internal development; before public deployment replace the shared secret with authenticated admin users, add audit logs, monitoring and rate limiting. Never expose HTTP admin access over the public internet.

## Start locally on Windows / PowerShell

### 1. PostgreSQL

Install Docker Desktop and run in `backend/`:

```powershell
docker compose up -d
```

Alternatively, install PostgreSQL locally and create a database/user, then configure `DATABASE_URL`.

### 2. Environment and dependencies

```powershell
cd backend
Copy-Item .env.example .env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Replace `ADMIN_TOKEN` in `.env` with the value printed by Node. The example token is deliberately rejected by startup. Never commit `.env`.

```powershell
npm.cmd install
npm.cmd run db:generate
npm.cmd run db:deploy
npm.cmd run db:seed
npm.cmd run build
npm.cmd test
npm.cmd run dev
```

The first `npm.cmd install` also generates `backend/package-lock.json`; **commit that lockfile**. A local Postgres instance must be running for migration/seed/API, but the unit tests do not require a live database.

After startup:

- `http://localhost:3001/api/health`
- `http://localhost:3001/api/products`
- `http://localhost:3001/api/products/odd-cap-black`
- `http://localhost:3001/admin`

The admin page asks for the `ADMIN_TOKEN` value. Keep the token secret.

## Data model and monetary units

- `Product`: stable ID matching current frontend (`odd-cap-black`), name, category, SKU, active flag.
- `ProductImage`: URL and sort position; URLs point to existing frontend paths (`/images/products/gallery/...`). Frontend still needs to serve those assets. **The images themselves are not included in this backend ZIP.**
- `ProductVariant`: SKU, optional size, `priceRub`, `stock`, active flag. T-shirts have S/M/L/XL; caps have ONE SIZE; the tote has no size.
- Prices are **integer rubles** (`priceRub`), not floating-point rubles or kopeks, matching the current frontend price numbers. Agree with the checkout developer before moving to payment provider amounts (payment APIs often use minor currency units).
- Initial stock is **0** for every variant, as true stock quantities were not provided. Fill them through admin.
- Seed is idempotent: it only creates missing products and **does not overwrite** price/stock/images for existing records.

## Public contract for checkout integration

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Database health |
| `GET` | `/api/products?category=caps&search=ODD&limit=20&cursor=odd-cap-black` | Product list, `items` + `nextCursor` |
| `GET` | `/api/products/:id` | Product including available variants and stock |

A public product response example:

```json
{
  "id": "odd-cap-black",
  "name": "ODD CAP - BLACK",
  "category": "caps",
  "description": null,
  "sku": "CAP / ODD 002",
  "images": ["/images/products/gallery/odd-cap-black-01.webp"],
  "price": 5200,
  "sizes": ["ONE SIZE"],
  "inStock": false,
  "variants": [
    { "id": "variant-id-from-db", "sku": "odd-cap-black-one-size", "size": "ONE SIZE", "priceRub": 5200, "stock": 0, "inStock": false }
  ]
}
```

**Important for order backend:** A client-provided `price` and `stock` must never be trusted. On every order creation, look up current active variant by `id`, calculate on the server, reserve stock atomically **inside the same transaction as creating the order**, and finalize or release stock according to the agreed order/payment lifecycle. Never create an order with two unrelated stock/DB commits. The admin `PATCH /variants/:id/stock` demonstrates a conditional atomic decrement but is not by itself an order reservation API. Agree on `Order`, `OrderItem`, idempotency, payment unit conversion and migrations with the checkout developer before integration.

## Admin API contract

All routes under `/api/admin/*` require `Authorization: Bearer <ADMIN_TOKEN>`.

| Method | Route | Request body |
| --- | --- | --- |
| `GET` | `/api/admin/products` | — |
| `POST` | `/api/admin/products` | `{id,name,category,sku,description?,images:[],variants:[{sku,size,priceRub,stock?}]}` |
| `PATCH` | `/api/admin/products/:id` | `{name?,description?,category?,sku?,active?}` |
| `PUT` | `/api/admin/products/:id/images` | `{images:["/images/products/gallery/..."]}` |
| `POST` | `/api/admin/products/:id/variants` | `{sku,size,priceRub,stock?,active?}` |
| `PATCH` | `/api/admin/variants/:id` | `{sku?,size?,priceRub?,active?}` |
| `PATCH` | `/api/admin/variants/:id/stock` | `{delta:5}` or `{delta:-2}` |

`stock` updates use a conditional atomic update and reject a negative resulting stock with HTTP 409. Retire products with `active:false` instead of deleting records, so historic order lines remain referentially intact.

## Team integration

1. Use a dedicated branch `feature/backend-catalog`.
2. Confirm the chosen DB tech and shared schema with the checkout developer before merging. They may extend the Prisma schema with `Order` / `OrderItem`; migrations must be coordinated.
3. Do not edit frontend `src/` or root `package.json` in this module. The other developer can use the public API contract while building checkout.
4. Merge catalog-photo changes from the existing `integration/catalog-cart` branch to `main` before expecting all image paths to work in a frontend based on current `main`.

## Current limitations

- DB integration and HTTP tests were **not run** in the generation environment (no installed npm packages/PostgreSQL). Build/test the archive locally using the above commands before merging.
- Admin authentication is a single server-side bearer secret, suitable for a private MVP but **not** a public-facing production admin system.
- The admin UI edits variant prices, sizes, SKUs, activation and inventory; adding extra variants to an existing product is available via API but not in the UI yet.
- Product image files are hosted by the frontend; backend stores only image URLs.
