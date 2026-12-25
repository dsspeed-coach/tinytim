# Tiny Tim

A musical Christmas scavenger hunt stop: a web page that reveals a message when the right tune is played on a keyboard.

## Change the tune or message

Edit `config.js`. With `anyKey` on, the tune counts from any starting note. The tune needs 4 or more notes. The page shows the name of each
note you play, which helps when working out a tune.

The tune and message are visible to anyone who looks at the page's source code,
so don't use this to protect anything private.

## Connect a keyboard

- **USB or Bluetooth MIDI (best):** use Chrome or Edge, and click **Connect keyboard**.
- **Microphone:** for keyboards without USB. Click **Use microphone** and play one note at a time.

## Run it

Serve the folder and open http://localhost:8000:

    python3 -m http.server

To put it online, use GitHub Pages: Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

## Tests

    node --test
