# YANKER FINAL PRODUCTION

## Netlify
Publish directory: `public`
Functions directory: `netlify/functions`
Build command: empty

## Environment Variables
`ADMIN_USER=owner`
`ADMIN_PASSWORD=Yanker!Admin#2026$Secure`
`SESSION_SECRET=` یک رشته تصادفی طولانی و غیرقابل حدس

## URLs
Main site: `/`
Admin panel: `/admin.html`

## Flow
The existing YANKER membership form submits to the server.
The server stores requests in Netlify Blobs.
Admin approves/rejects from `/admin.html`.
Approved requests become official members.

## مهم
پنل مدیریت داخل سایت اکنون از `/admin.html` واقعی استفاده می‌کند؛ فرم ورود دیگر با رندرهای دوره‌ای صفحه اصلی جایگزین نمی‌شود، بنابراین نام کاربری و رمز هنگام تایپ نمی‌پرند.
