# Customer app (Expo / React Native)

See [docs/MOBILE-APPS.md](../../docs/MOBILE-APPS.md) for running on a phone and building the APK.

```
App.tsx               providers + navigation (Welcome → Tabs [Home, Cart, Search, Saved, Profile] → Dish, Category, Checkout, Track, Orders)
src/lib               api (secure-store tokens, refresh), cart, hotel settings, menu cache, bill quote, socket, geo, theme
src/components        UI kit (Urbanist text, pill buttons), dish cards, floating tab bar, Leaflet map in a WebView,
                      map picker, address sheet, OTP login, Razorpay checkout sheet, order-confirmed screen
src/screens           one file per screen
```
