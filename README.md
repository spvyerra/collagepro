# CollagePro

A tiny React app that turns uploaded photos into a random collage, entirely in the browser. Nothing is uploaded or stored - all processing happens locally on a canvas.

## Develop

```sh
npm install
npm run dev
```

## Test

```sh
npm test
```

## Build & deploy to Firebase Hosting

```sh
npm run build
firebase login          # once
firebase init hosting   # or reuse the existing firebase.json
firebase deploy
```

`firebase.json` is already configured to serve the `dist/` build as a single-page app.
