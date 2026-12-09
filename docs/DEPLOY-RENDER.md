# Deploy on Render (free) + Neon — staging / pilot

Result: `https://avi-hotel-api.onrender.com` (API) and `https://avi-hotel-web.onrender.com` (customer site + `/admin` + `/delivery`),
and a customer APK that works anywhere, laptop off.

1. Push the code to GitHub (dish photos in `apps/api/uploads` go with it).
2. https://dashboard.render.com → sign in with GitHub → **New → Blueprint** → choose the `hotel-delivery` repo → it reads `render.yaml`.
3. Fill the two values it asks for:
   - `DATABASE_URL` — your Neon URL (the one in `apps/api/.env`).
   - `STAFF_PIN` — 6 digits of your choice. Admin and staff log in with it.
4. **Apply**. First build takes 5–10 minutes. Then check:
   - https://avi-hotel-api.onrender.com/health → `{"ok":true}`
   - https://avi-hotel-web.onrender.com/admin → owner number + STAFF_PIN
5. Customer APK (the API URL is already in `apps/customer-mobile/eas.json`):
   `cd apps/customer-mobile` → `eas build -p android --profile preview` → download link at the end.

If Render shows different URLs (name taken), put the real ones in `render.yaml` and `apps/customer-mobile/eas.json`, push, and rebuild the APK.

## Limits of this setup
- Free services sleep after 15 minutes without visitors; the first request after that takes ~50 seconds.
- `OTP_MODE=dev`: customers' OTP appears on screen; `PAYMENT_MODE=mock`: online payment is simulated. Fine for a pilot;
  for real customers add MSG91 + Razorpay keys and set `NODE_ENV=production` (docs/GO-LIVE.md).
- Render's disk resets on every deploy: photos uploaded from Admin → Menu on the live site are lost on the next deploy.
  Commit photos to `apps/api/uploads` (as now) or set up Cloudflare R2 (`MEDIA_S3_*` in `.env.example`).
