# PixelMind (starter)

AI screenshot reconstruction + comparison. Next.js 16, React 19, React Konva, Gemini API (`@google/genai`), Sharp, Pixelmatch, IndexedDB.

```bash
npm install
cp .env.example .env.local   # add GEMINI_API_KEY
npm run dev                  # http://localhost:3000
npm run typecheck && npm test && npm run build
```

Verified without an API key: typecheck, unit tests, production build, API error paths, editor E2E (with /api/analyze mocked).
NOT verified: live Gemini output quality/cost. Measure on day 2 (see the blueprint, section 29).
Deploy to Vercel: set GEMINI_API_KEY and APP_ACCESS_CODE. Routes require the Node.js runtime (Sharp).
