# TAI.WORLD & Tài Solar — Backend API

Backend nhẹ, chuẩn bảo mật và miễn phí vận hành (Serverless Edge trên **Cloudflare Workers + D1** kèm bản chạy cục bộ **Node.js thuần không cần cài gói**).

## Kiến trúc & Endpoints (OpenAPI 3.1: `openapi.yaml`)

| Endpoint | Phương thức | Chức năng |
|---|---|---|
| `/api/health` | `GET` | Kiểm tra tình trạng dịch vụ, uptime, `X-Request-ID` |
| `/api/stats` | `GET` | Tổng hợp thống kê GitHub (cache 10 phút, fallback an toàn) + số lượng dự án/liên hệ |
| `/api/contact` | `POST` | Nhận tin nhắn nhà tuyển dụng, kiểm tra dữ liệu, chống spam (honeypot + rate-limit 5 req/15p), lưu DB & báo về Telegram |
| `/api/solar/projects` | `POST` | Lưu bản thiết kế Tài Solar lên cloud (hỗ trợ `Idempotency-Key`, giới hạn 64 KB) |
| `/api/solar/projects/:id` | `GET` | Truy xuất dự án Tài Solar chia sẻ theo mã ngắn (`pv-xxxxxxxx`) |

## 1. Chạy & kiểm thử ngay trên máy (0 dependency)

```powershell
# Chạy toàn bộ bộ test API & bảo mật
node backend/test.mjs

# Khởi chạy full-stack server (Portfolio + API tại http://127.0.0.1:4173)
node backend/server.mjs
```

## 2. Triển khai miễn phí lên Cloudflare Workers + D1

```powershell
cd backend
npx wrangler login
npx wrangler d1 create tai-world-db
# Dán database_id vào wrangler.toml rồi chạy migration:
npx wrangler d1 execute tai-world-db --remote --file=./schema.sql
# (Tùy chọn) Gắn cảnh báo Telegram tức thì khi có nhà tuyển dụng nhắn:
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_CHAT_ID
# Deploy lên Edge:
npx wrangler deploy
```

Sau khi deploy xong, điền URL Worker (ví dụ `https://tai-world-api.<subdomain>.workers.dev`) vào thẻ `<meta name="tai-api-base" content="...">` trong `index.html` để bật tính năng gửi tin nhắn trực tiếp trên GitHub Pages.
