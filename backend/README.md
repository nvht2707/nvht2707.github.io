# TAI.WORLD & Tài Solar — Backend API (Tinh gọn)

Kiến trúc **Shared Core + Thin Adapters** không phụ thuộc gói ngoài (0 dependencies), dùng chung một lõi Web-Standard Fetch API cho cả **Cloudflare Workers + D1** và **Node.js chạy cục bộ**.

## Cấu trúc thư mục

| Tệp | Vai trò |
|---|---|
| `core.mjs` | Lõi API duy nhất: định tuyến, validate, chống spam, rate-limit, CORS, cache GitHub, Telegram |
| `worker.js` | Adapter siêu gọn cho Cloudflare Workers + D1 |
| `server.mjs` | Adapter Node.js cục bộ (lưu file JSON atomic + phục vụ web tĩnh, chặn `/backend/*`) |
| `schema.sql` | Lược đồ CSDL D1 / SQLite chuẩn hóa |
| `openapi.yaml` | Đặc tả hợp đồng API OpenAPI 3.1 |
| `test.mjs` | Bộ kiểm thử tự động hợp đồng API & bảo mật |

## Endpoints

| Endpoint | Phương thức | Chức năng |
|---|---|---|
| `/api/health` | `GET` | Kiểm tra tình trạng dịch vụ, runtime, `X-Request-ID` |
| `/api/stats` | `GET` | Thống kê GitHub (cache 10 phút, fallback an toàn) + số dự án / liên hệ |
| `/api/contact` | `POST` | Nhận liên hệ, lọc bot honeypot, giới hạn 5 req/15p, báo Telegram |
| `/api/solar/projects` | `GET` | Liệt kê các bản lưu dự án Solar gần nhất (chỉ metadata) |
| `/api/solar/projects` | `POST` | Lưu & chia sẻ dự án Tài Solar (hỗ trợ `Idempotency-Key`, trả về mã `pv-xxxxxxxx` & `deleteToken`) |
| `/api/solar/projects/:id` | `GET` | Tải lại bản thiết kế Solar theo mã ngắn |
| `/api/solar/projects/:id` | `DELETE` | Thu hồi bản lưu bằng header `X-Delete-Token` |

## Chạy cục bộ & kiểm thử

```powershell
node backend/test.mjs
node backend/server.mjs
```

## Triển khai miễn phí lên Cloudflare Workers + D1

```powershell
cd backend
npx wrangler login
npx wrangler d1 create tai-world-db
npx wrangler d1 execute tai-world-db --remote --file=./schema.sql
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_CHAT_ID
npx wrangler deploy
```

Sau khi deploy, điền URL Worker vào `<meta name="tai-api-base" content="...">` trong `index.html` và `solar/index.html`.
