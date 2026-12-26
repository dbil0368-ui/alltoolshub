# SYNORA Movies API (Cloudflare setup)

এই ফোল্ডারে SYNORA All Movies-এর shared backend-এর source ও D1 schema আছে। এটি GitHub-এ source যোগ করে; নিজে থেকে Cloudflare-এ deploy বা বর্তমান ওয়েবসাইটে connect করে না।

## Cloudflare-এ একবারের setup

1. Cloudflare R2-তে `synora-movie-media` নামে bucket তৈরি করুন।
2. D1-তে `synora-revenue-db` ব্যবহার করুন (অথবা নতুন D1 বানালে `movies-wrangler.toml`-এর `database_name` ও `database_id` বদলান)।
3. D1 Console-এ `movies-schema.sql`-এর সম্পূর্ণ SQL চালান।
4. নতুন Worker বানিয়ে `movies-worker.js`-এর সম্পূর্ণ কোড paste করুন।
5. Worker Settings → Bindings-এ D1 binding variable `DB` এবং R2 bucket binding variable `MOVIE_MEDIA` যোগ করুন।
6. Worker Settings → Variables and Secrets-এ Secret `ADMIN_SECRET` যোগ করুন। এটি শক্তিশালী, আলাদা পাসওয়ার্ড হবে; কাউকে বা frontend JavaScript-এ দেবেন না।
7. Variable `ALLOWED_ORIGIN`-এ production origin দিন, যেমন `https://alltoolshub-pi.vercel.app` (শেষে slash নয়)।
8. Deploy করে `/api/health` খুলে `{"ok":true}` দেখুন।

## API

- `GET /api/movies` — published movie metadata ও media URLs
- `POST /api/movies` — admin Bearer secret সহ multipart upload; fields: title, category, year, country, language, poster, video, rights=yes
- `POST /api/movies/:id/like` — JSON `{"clientId":"stable-random-id"}`
- `GET /api/movies/:id/comments`
- `POST /api/movies/:id/comments` — JSON `{"displayName":"Viewer","comment":"..."}`
- `DELETE /api/movies/:id` — admin Bearer secret

## গুরুত্বপূর্ণ সীমা

- Worker deploy, D1 migration, R2 binding ও secret configure না করা পর্যন্ত API কাজ করবে না।
- এই Worker source এখনও `synora/movies.html`-এর frontend-এর সঙ্গে connect করা হয়নি; বর্তমান local IndexedDB upload ও browser-only likes/comments আগের মতোই থাকবে।
- শুধু আপনার নিজের বা লিখিত অনুমতিপ্রাপ্ত ভিডিও/পোস্টার upload করুন। Copyrighted full movies-এর unauthorized upload/streaming করবেন না।
- Production-এ চালুর আগে rate limiting, abuse moderation, user identity/authentication এবং privacy policy যোগ করুন। Public comments-এর জন্য moderation প্রয়োজন।
