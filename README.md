# Signal Desk

**A local support workbench for investigating OpenAI API errors, response streams, and webhook deliveries.**

Built with OpenAI Codex. Try the traffic spike and quota examples to see why the same [HTTP 429](web/engine.js) can call for different fixes.

[Try Signal Desk in your browser](https://ramenprotokol.pages.dev/signal-desk/) · [Read a worked investigation](CASE.md) · [Run the checks](#run-locally)

[![Signal Desk showing a rate-limit example and its investigation report](docs/hero.png)](https://ramenprotokol.pages.dev/signal-desk/)

<sub>Real screenshot of the browser tool with its built-in traffic spike example.</sub>

Signal Desk leaves a finding unresolved when the evidence is missing. The examples are synthetic. The tool makes no API calls and requires no credentials.

## What it investigates

| Tool | Evidence that changes the finding | What it cannot infer |
|---|---|---|
| [API errors](https://developers.openai.com/api/docs/guides/error-codes) | An explicit error code can distinguish a rate limit from exhausted quota. | Account state, the particular limit hit, or the actual reset time. |
| [Response streams](https://developers.openai.com/api/docs/guides/streaming-responses) | A response-level terminal event and an incomplete reason. | Whether a missing event was lost in transit or never sent. |
| [Webhook deliveries](https://developers.openai.com/api/docs/guides/webhooks) | A repeated `webhook-id` in an ordered sample of already verified deliveries. | Whether an external effect, such as an email, actually happened twice. |

Choose an example or enter invented or thoroughly sanitized evidence. The browser shows findings, a customer reply, an engineering handoff, and a regression check. You can copy or save the report. Examples remain labeled as examples, including when reformatted. Reports preserve that label. Choosing another example replaces the editor contents. On mobile, **Paste evidence** focuses the editor and selects matching example text for replacement.

Do not paste prompts, answers, customer data, credentials, webhook signatures, or secrets. Reports contain generated findings rather than the supplied raw evidence, but they are not a substitute for careful sanitization.

## How it works

- The browser and CLI use the same [decision logic](web/engine.js).
- API error analysis checks explicit codes and types. A status alone does not establish the cause.
- Stream analysis accepts event JSON or a sanitized Responses API server-sent event recording. A text-part `done` event does not establish that the whole response completed.
- Webhook analysis simulates an in-memory set for each run. It does not verify signatures.
- Recommendations are templates. Signal Desk does not execute them. A real webhook receiver also needs signature verification, durable idempotency, and failure recovery.

The [worked investigation](CASE.md) compares a stream with no final event against an explicit output-cap example. The [tests](engine.test.mjs) cover missing evidence, event order, duplicate IDs, and invalid inputs. These checks exercise decision rules on synthetic inputs. They do not establish the cause of a production incident.

A single unauthenticated request to `/v1/models` returned [HTTP 401](engine.test.mjs) with a JSON body that did not include the HTTP status. The missing-auth sample and local regression check identify authentication without treating that body as a rate-limit diagnosis. This observation covers that one error shape, not a live test of the other scenarios. See the [regression test](engine.test.mjs).

## Run locally

Use [Node 20 or later](.agents/skills/signal-desk/SKILL.md). No dependencies are required.

```sh
node --test
node cli.mjs limits 1
node cli.mjs limits 2
node cli.mjs stream 1
node cli.mjs hooks 1
echo '["wh_one","wh_two","wh_one"]' | node cli.mjs hooks
```

To run the visual tool, start a local server from the repository root:

```sh
python3 -m http.server 8090 --bind 127.0.0.1 --directory web
```

Open `http://127.0.0.1:8090/`. Use the tabs or link directly to `#limits`, `#stream`, or `#hooks`. The hosted portfolio version uses the `/signal-desk/` path.

## Codex workflow

The [repository skill](.agents/skills/signal-desk/SKILL.md) describes a repeatable investigation and counterexample. Ask Codex to investigate why text stopped streaming, compare the first two stream fixtures, and run the regression checks. Signal Desk was built with OpenAI Codex.

## Credits

OpenAI blossom assets are from [OpenAI brand assets](https://openai.com/brand/). Signal Desk is an independent project and is not affiliated with or endorsed by OpenAI. The repository has no license file. Check with its owner before reusing the code.
