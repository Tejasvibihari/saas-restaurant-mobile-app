# Source layout

- `app/` — Expo Router layouts and route entry points only.
- `components/` — shared UI and responsive application shell.
- `features/` — restaurant domains, each with its own screens, components, hooks, services, and types as the app grows.
- `services/api/` — shared Axios client and API transport configuration.
- `theme/` — shared color, spacing, and radius tokens.
- `hooks/`, `lib/`, `types/` — shared hooks, helpers, and app-wide types when needed.

Set `EXPO_PUBLIC_API_URL` in `.env` before connecting screens to the backend. Values with the `EXPO_PUBLIC_` prefix are bundled into the client and must never contain private secrets.
