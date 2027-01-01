# TutorLoop Backend

Express 5 + Mongoose API serving the TutorLoop landing page.

## Run

```bash
npm install
npm start
```

Default port: `8000` (`PORT` in `.env`).

### MongoDB

- Set `MONGODB_URI` in `.env` to connect to your own MongoDB instance (e.g. Atlas).
- When `MONGODB_URI` is not set, the server starts a real local MongoDB via `mongodb-memory-server` and seeds it once on boot (first run downloads the `mongod` binary).
- `npm run seed` connects and force-reseeds all collections.

## Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Health check |
| GET | `/api/landing` | Hero image, stats, subjects, featured offerings, reviews (aggregated from MongoDB) |
| GET | `/api/offerings` | Filter (`q`, `subject`, `minPrice`, `maxPrice` in dollars), `sort` (`rating`, `newest`, `price_asc`, `price_desc`), keyset `cursor`, `limit` |
| GET | `/api/offerings/:id` | Single offering with tutor profile |
| GET | `/api/tutors` | Tutors with offering counts and average ratings |

Every response includes an `x-request-id` header. Images are remote HTTPS URLs stored in MongoDB.
