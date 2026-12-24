# Phone and Siri setup

Verify the desktop command first. This optional interface uses a Linux host running Tailscale, a private HTTPS address and a separate bearer key per phone. The example assumes the standard tailscale CLI and requires Bash, Python 3, OpenSSL and qrencode.

1. Start `node mobile/server.mjs` from the project root. It listens on 127.0.0.1 port 39179. For automatic startup, edit [the systemd user unit](../services/orchard-list.service) to match the checkout and the absolute Node 24 binary, copy it to ~/.config/systemd/user/, then run `systemctl --user daemon-reload` and `systemctl --user enable --now orchard-list`. Use only one instance.
2. Inspect `tailscale serve status` first. Use a dedicated node or an unused HTTPS endpoint. On a dedicated node, run `tailscale serve --bg http://127.0.0.1:39179`. Verify the route is tailnet-only. Avoid Funnel. Certificate issuance can publish the hostname in certificate transparency logs.
3. Connect the phone to Tailscale. Run `./mobile/pair primary` locally on the host. Scan privately with Camera, open Safari, and tap **Show list**. For another authorized person provision Tailscale access separately and use `./mobile/pair secondary`. Both keys can edit the same checklist.
4. To revoke a key run `./mobile/pair primary revoke`. Use `./mobile/pair primary rotate` to replace one and display a fresh QR. Repeat pairing and update any Shortcut after rotation.

## Siri Shortcut

Create a private Shortcut. Add **Ask for Input** with type Text, then **Get Contents of URL**. In the paired page open **Siri setup** and copy the URL. Paste it in the URL field, select POST and choose a JSON request body.

Add a Text field named **command** and select the first action's output using Select Variable. Add a lowercase **authorization** header and paste the whole copied authorization value, including Bearer. If custom headers cause a network error, remove that header and put the same value in a second JSON Text field named **authorization**. Finish with **Speak Text** using the response. Test with “list”.

Supported phrases include “add apples, tea”, “check off tea”, “uncheck apples” and “what's left?”. Say “comma” to separate items. “Salt and pepper” stays one item. Keep the Shortcut private. It contains a reusable key.
