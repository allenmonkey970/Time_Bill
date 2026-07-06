# Time_Bill

TimeBill is a vibe coded app that helps freelancers and small teams clock in and out, track work hours, and export clean, client-ready invoices in minutes.

It's a zero-dependency static site (plain HTML/CSS/JS, no build step) that stores everything locally in the browser via `localStorage`.

## Features

- Clock in/out with a live timer, or log hours manually
- Edit hours, rates, and descriptions inline
- Manage clients and hourly rates
- Turn unbilled hours into a polished invoice (styled after a classic invoice template) with print/PDF export and CSV export
- Mark invoices paid/unpaid
- Fully responsive — sidebar nav on desktop, bottom nav on mobile
- Backup/restore your data as JSON from Settings

## Run locally

Any static file server works, e.g.:

```sh
python -m http.server 8080
```

Then open http://localhost:8080.

## Run with Docker

```sh
docker compose up --build
```

Then open http://localhost:8080.
