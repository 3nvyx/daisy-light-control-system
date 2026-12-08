# Light API: control the lights from anywhere

`/api/lights` on our web server sends commands to the ESP32 and waits for its answer. Code: `app/api/lights/route.ts`.

## Set it up

Add these to `.env` (and to Vercel, for the deployed site):

```bash
DAISY_API_KEY=...            # at least 24 characters; make one with: openssl rand -hex 32
DAISY_API_CLIENT_EMAIL=...   # the client whose scenes the API uses
```

The server also needs a way to reach the board, set the same way as for the web app:

- **Cloud relay (works from anywhere):** the `NEXT_PUBLIC_MQTT_*` settings in [emqx-setup.md](emqx-setup.md). No extra broker login is needed.
- **Board on USB (`npm run dev` on the same laptop):** `NEXT_PUBLIC_LOCAL_BRIDGE_URL`. It takes priority over the relay, so don't set it on Vercel.

Anyone with the key can control the lights. Share it privately, and never give it a `NEXT_PUBLIC_` name.

## Use it

List the lights and scenes:

```bash
curl -H "Authorization: Bearer $DAISY_API_KEY" http://localhost:3000/api/lights
```

Change something:

```bash
curl -H "Authorization: Bearer $DAISY_API_KEY" -d '{"scene":"movie-night"}' http://localhost:3000/api/lights
```

| Body | Does |
|---|---|
| `{"scene":"movie-night"}` | Turns a scene on |
| `{"scene":"movie-night","on":false,"seconds":5}` | Turns that scene's lights off over 5 seconds |
| `{"scene":"all-off"}` | Turns every light off |
| `{"light":1,"color":"#FF8800","brightness":60}` | Changes one light |
| `{"light":"all","brightness":30,"seconds":2}` | Changes every light |

`brightness` is 0–100 and `seconds` is 0–600. Only lights 1 and 2 have colour.

## Answers

| Status | Meaning |
|---|---|
| 200 | The board did it |
| 400 | Something is wrong with the body; `error` says what |
| 401 | Missing or wrong key |
| 404 | No scene with that name; `scenes` lists the ones there are |
| 409 | That scene has no lights to change |
| 502 | The board refused the command |
| 503 | The key, client or bridge isn't set up on the server |
| 504 | The board didn't answer (it may still have done it) |

## Limits

- Scene switches on the website don't move when the API changes the lights, because each browser remembers its own.
- Turning a scene off turns off its lights, even ones another scene is also using.
- Tested with a simulated board and broker, not yet with the real ones.
