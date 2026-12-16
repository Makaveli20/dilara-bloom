# Bloom's assistant (ai-worker)

A small Cloudflare Worker between Dilara's app and the Claude API. The app's **+ → ✨ Asistan** tab sends her
message here; the Worker asks Claude and returns a short reply plus the things to save (tasks, exams and
homework, notes, grades, habits, special days). The app checks every item again, saves it and shows it as a
chip she can undo.

## Privacy

- The Claude API key lives only here, as a Worker secret. It is never in the app or in this repository.
- The app sends her message, the last few lines of the chat, and a plain-text summary of her courses, exams,
  grades, tasks, habits, notes and special days. Her journal and the notes from Yağız are never sent.
- Nothing is stored and messages are not logged here. Anthropic does not train on API traffic.
- Only a paired Bloom can use it: the request must carry the pairing code of a notes space that already has at
  least one item from the panel. Unknown codes get `not_paired` before Claude is called.

## Setup (once)

1. **Anthropic**: make an account at platform.claude.com, add credit (or link the monthly API credits of a
   Claude Max or Ultra plan), set a monthly spend limit, and create an API key.
2. **Cloudflare** (free plan is enough): make an account and open *Workers & Pages* once (this gives the
   account its workers.dev address); copy the *Account ID* under *Account Details* there. Then
   *Account API tokens → Create Token → Custom → "Edit Cloudflare Workers"* and copy the token.
3. **GitHub**: add the repository secrets `ANTHROPIC_API_KEY`, `CLOUDFLARE_API_TOKEN` and
   `CLOUDFLARE_ACCOUNT_ID`.
4. **Actions → AI assistant → Run workflow** and pick the model. The workflow tests and deploys the Worker,
   gives it the key, checks that the key works, and writes the Worker's address into `firebase-config.js`
   (`aiUrl`), which turns the Assistant tab on in the web app and the beta.
5. **Actions → Android APK → Run workflow**, so the phone app's next update has the tab too.

To change the model later, run step 4 again with another choice. To rotate the key, update the secret and run
step 4 again.

## Cost

One message is one Claude call (effort `low`, about 3–4k input tokens with her app summary, a few hundred
output tokens). At about 15 messages a day that is roughly $10 a month on Claude Opus 5.5, $5 on Sonnet 5.5
and well under $1 on Haiku 5.5. The spend limit on the Anthropic account is the real cap; the Worker also
allows at most 30 messages per 10 minutes per app.

## Files

- `src/index.js`: the request handler (CORS, pairing check, rate limit, the Claude call, error codes).
- `src/prompt.js`: the system prompt and the JSON schema of the answer (structured outputs).
- `test/worker.test.mjs`: runs the Worker in Node against fake Firestore and Claude servers (`npm test`).
- `wrangler.toml`: Worker settings. `MODEL` is replaced by the model picked when the workflow runs.

## Error codes the app understands

| code | meaning |
|---|---|
| `not_paired` | the app is not paired with a notes space that has items |
| `not_ready` | no API key yet, or Anthropic rejected it |
| `busy` | rate limit here or at Anthropic, or Anthropic is overloaded |
| `refusal` | Claude declined |
| `too_long` | the answer hit the token limit |
| `failed` | anything else |

## Local run

```sh
npm ci
npm test
npx wrangler dev --var ANTHROPIC_API_KEY:sk-... --var ALLOW_LOCALHOST:1
```

`GET /` returns `{ ok, model, ready }`; `GET /?check=1` also asks the API about the model (free) and adds
`key: ok | bad_key | no_model | error`.
