# Sarvam TTS endpoint

The app sends `POST /api/tts` with `{ "text": "...", "languageCode": "te-IN" }`.
Firebase Hosting rewrites that path to the `tts` HTTPS Function. The function
requires a valid Firebase ID token and an approved NSSB Worker or Admin account;
it returns MP3 bytes and never returns the Sarvam key.

## Local development

The Vite dev server proxies `/api/tts` to the Firebase Functions emulator. Start
the emulator and Vite in separate terminals. When running in emulator mode, the
function loads the existing project-root `.env` on the server side.

## Deploying

Firebase Functions loads deployment environment files from `functions/`, not
from the project root. Create an ignored `functions/.env` with
`SARVAM_API_KEY=<your key>` before deploying Functions. The key must not be
committed. Deploy Functions and Hosting so the `/api/tts` rewrite is active.
