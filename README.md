# Craneworx Yard

A demo CRM for Craneworx crane hire (Wingfield, Adelaide), built by Lumen. All jobs, customers, crew and figures are sample data.

## What's here

- **Root (`src/`, `index.html`, `package.json`)**: the main CRM app, simPRO-style design. React + Vite, no backend; data lives in the browser.
  Screens: Today, dispatch board, enquiries and quotes, jobs, customers, fleet, crew and tickets, compliance, dockets and invoices, timesheets, settings, and the operator phone app.
- **`versions/astryx/`**: the alternative version built on Meta's Astryx design system (source only).
- **`preview/craneworx-yard-demo.html`**: the whole demo as one file that opens straight from disk.
- **`research/`**: crane hire operations, compliance and market research behind the build.
- **`video/`**: launch videos (`craneworx-yard-launch.mp4` is the latest cut, `craneworx-agent-launch.mp4` the first), posters, the screen captures and `render_craneworx.py`, which renders the video.

## Run it

```bash
npm install
npm run dev      # local dev server
npm run build    # static site in dist/
```

The build is a static site, so it deploys to Vercel as a Vite project with no settings.
