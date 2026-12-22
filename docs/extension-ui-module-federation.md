# Extension UIs in Sealman (Module Federation)

How an extension shows its own React panels inside the Sealman app, without the app being rebuilt or changed. The examples use a made-up extension called `acme`; section 8 is a complete, minimal one.

## 1. The idea in one picture

The Sealman app (the **host**) has fixed places, called **outlets**, where extension UI may appear. An extension ships a small JS bundle (a **remote**) and says in its manifest which of its components go into which outlet. At runtime, the host downloads the remote and renders those components.

```mermaid
flowchart LR
  subgraph Host["Sealman app (host)"]
    O1["Endpoint page<br/>outlet: endpoint/section"]
    O2["Settings<br/>outlet: global/section"]
    O3["Device tabs<br/>outlet: device/tab"]
  end
  API["Sealman API<br/>GET /extensions/ui"] -- "who goes where" --> Host
  R["Extension remote<br/>/ext-ui/acme/remoteEntry.js<br/>./EndpointPanel, ./SettingsPanel"] -- "loaded at runtime" --> O1
  R --> O2
```

## 2. Concepts

| Term | Meaning |
|---|---|
| **Module Federation** | A way to load JavaScript modules from another, separately built app at runtime, sharing libraries like React between them. |
| **Host** | The Sealman app. It decides where panels go and what data they get. |
| **Remote** | The extension's UI bundle. Its entry file, `remoteEntry.js`, lists the modules it **exposes** (e.g. `./EndpointPanel`). |
| **Shared singletons** | `react`, `react-dom`, `@tanstack/react-query`. The host provides them and the remote uses the host's copy, so only one React is running. |
| **Outlet** | A place in the host where panels may appear, named by `target` + `placement` (e.g. `endpoint` + `section`). |
| **Contribution** | One manifest entry: "show module X in outlet Y with label Z". |
| **Panel** | The React component a contribution points to. It receives `PanelProps`: a `context` plus helper functions. |
| **Contract** | The shape of `PanelProps` (`sdk.ts`), versioned by `contractVersion` (currently `1`). |

## 3. How a panel gets on screen

```mermaid
sequenceDiagram
  participant P as Host page (e.g. endpoint details)
  participant H as Host outlet code
  participant API as Sealman API
  participant R as Remote (/ext-ui/acme/..., via the API)
  P->>H: <ExtensionOutlet target="endpoint" placement="section" context={...}/>
  H->>API: GET /extensions/ui (once, cached 60 s, varies by Authorization)
  API-->>H: enabled extensions' ui sections,<br/>minus UIs/contributions the user lacks permission for
  H->>H: keep contributions for this outlet<br/>whose "when" matches the context
  H->>API: POST /ext-ui/_session (bearer JWT, app origin) -> asset cookie
  H->>R: load remoteEntry.js, then ./EndpointPanel (10 s timeout)
  H->>P: render panel in a card,<br/>inside an error boundary
```

1. The extension's manifest has a `ui` section, stored by core when the extension is registered.
2. `GET /extensions/ui` returns the `ui` sections of **enabled** extensions to any signed-in user. A contribution with `requiredAction` is left out for users without that permission.
3. The host validates every entry again and silently drops invalid ones or ones for outlets it doesn't know.
4. Each outlet picks its contributions, sorted by label, and filters them by `when`.
5. Before the remote is requested, the host makes sure an **asset session** exists (section 3a). The remote is then registered with the federation runtime on first use. Its module is loaded once and cached.
6. The panel renders with `PanelProps`. If loading or rendering fails, only that card shows "‹label› unavailable".

### 3a. How the bundle reaches the browser (asset sessions)

Extension bundles are **never** requested from the extension's own server. Every file is requested from the app's origin under `/ext-ui/<extension-name>/...`, and one generic route sends that whole prefix to the Sealman API. The API authenticates the request, checks the current extension state and permission, and streams the file from the extension's private bundle server (its upstream of type `ui`).

- **Session.** The host calls `POST /ext-ui/_session` on the **app origin** (never `VITE_API_URI`: the cookie must be host-only on the host that serves `/ext-ui/`) with the normal bearer token. The API answers with a `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/ext-ui/` cookie holding an opaque secret; only a hash is stored in PostgreSQL (`extension_asset_sessions`). No JWT and no refresh token is copied into it. The cookie works for assets only: all other API calls still need the bearer token.
- **Lifetime.** At most 10 minutes (`EXTENSIONS_ASSET_SESSION_TTL_SECONDS`), never longer than the JWT that created or renewed it. The host renews it with the bearer token while an extension panel is mounted, and again when the tab regains focus. Renewing keeps the same cookie value. Logout (`DELETE /ext-ui/_session`) revokes it before the provider logout.
- **Every request is checked again**: user exists, session not expired or revoked, token issuer unchanged, extension enabled, UI migrated, and the bundle permission (`required_action` of the `ui` upstream, none by default = any signed-in user). Removing the permission or disabling the extension affects the next request. Code that is already loaded in a tab stays loaded.
- **One identity per browser profile.** The cookie is shared by all tabs. Tabs coordinate over a `BroadcastChannel`: when another tab establishes a session for a different account, this tab stops renewing and its next load shows "Another account is signed in in a different tab" with a "Use this account here" action. Account switches through the identity provider reach all tabs through the provider's own session.
- **Errors.** A failed session shows its cause on the panel with a retry or reload action. A failed import is retried once after a forced renewal (covers a cookie revoked while the tab was idle); if that fails too, reload the page.
- **No secrets in bundles.** Authorized users can download the bundle and its source maps. Hiding a panel (`contribution.requiredAction`) is not authorization: it only controls visibility; the API checks each operation.

## 4. The manifest `ui` section

```json
"upstreams": {
  "acme-ui": {
    "type": "ui",
    "base_url": "http://acme-ui:8080",
    "entry": "/ext-ui/acme/remoteEntry.js",
    "remote_name": "acme",
    "required_action": null
  }
},
"ui": {
  "contractVersion": 1,
  "contributions": [
    { "target": "endpoint", "placement": "section", "module": "./EndpointPanel", "label": "Acme" },
    { "target": "global", "placement": "section", "module": "./SettingsPanel", "label": "Acme",
      "requiredAction": "platform.config.read" }
  ]
}
```

Where the bundle comes from is declared by an upstream of type **`ui`** (at most one per extension; it is never a target of routes). The `ui` section only lists the panels.

| `ui` upstream field | Rule |
|---|---|
| `base_url` | Private HTTP server that serves the bundle, in `EXTENSIONS_HTTP_UPSTREAM_ALLOWLIST`, without a path. It may be the same server as an `http` upstream (declare both). |
| `entry` | Path ending in `.js` under `/ext-ui/<extension name>/` (the extension name must be letters, digits, `-` and `_`). Requested from the **app's** origin through the API; never an external URL. |
| `remote_name` | JS identifier, unique across extensions. Must equal the `name` in the remote's federation config. |
| `required_action` | Optional. Permission needed to **download the bundle**. Absent or `null`: any signed-in user. Separate from a contribution's `requiredAction`, which only hides a panel. |
| `health_path` | Optional, defaults to `entry`, so **Check health** proves the entry file is reachable (it does not validate the bundle). |

| `ui` field | Rule |
|---|---|
| `contractVersion` | `1`: the panel-props contract (section 6), unrelated to the delivery mechanism. A `ui` section needs a `ui` upstream. |

| Contribution field | Rule |
|---|---|
| `module` | Starts with `./`, must be one of the remote's `exposes` keys. |
| `label` | 1-60 characters. Card title, tab or nav entry text. |
| `when` | Optional. Show only when context values match, e.g. `{ "deviceTypeId": ["gateway-x"] }`. |
| `path` | Optional, for `page`/`tab`: the URL slug (`a-z`, `0-9`, `-`). Defaults to a slug of the label. |
| `requiredAction` | Optional. Hide from users without this permission. |

**Authoring in the app.** **Settings → Extensions → New / Edit**: add an upstream of type `ui` (base URL, entry, remote name, required action), then add panels under **UI panels** below the routes, each with an outlet select, label, module, path, required action and `when` conditions. Manifest import and export carry the same fields.

## 5. Outlets available today

| target / placement | Where | `context` |
|---|---|---|
| `global` / `section` | Settings → Platform Types, as a card | `user` |
| `global` / `page` | Own page `/x/<extension>/<path>` + side nav entry | `user`, `subPath` |
| `device` / `tab` | Device tab `/devices/<id>/x/<extension>/<path>` | `user`, `deviceId`, `deviceTypeId`, `canEdit`, `subPath` |
| `device` / `section` | Device **Info** tab, as a card below the built-in cards | `user`, `deviceId`, `deviceTypeId`, `canEdit` |
| `endpoint` / `section` | Endpoint details page, as a card | device fields + `endpointId`, `endpointTypeId` |
| `module` / `tab` | A tab appended to the module page's tab bar, `/devices/<id>/applications/<module>/x/<extension>/<path>` | device fields + `moduleId`, `moduleType`, `moduleVersion`, `subPath` |
| `module` / `replace:config` | The module page's **Configuration** tab, instead of the built-in template view (the Raw JSON, History, Methods, Reported and Logs tabs stay) | device fields + `moduleId`, `moduleType`, `moduleVersion` |
| `module` / `replace:page` | **Everything** of the module page below its header (tab bar and all tabs, built-in and appended), instead of the built-in page | device fields + `moduleId`, `moduleType`, `moduleVersion` |

- `user` is `{ id, name }`. `canEdit` reflects the user's edit permission in that place. Use it to show or hide editing; the API still checks every request.
- `subPath`: the rest of the URL after your page or tab path, for your own sub-routes.
- `replace:*`: only the first matching contribution is used. If it fails to load, the built-in view is shown with a short note. Core rejects two enabled extensions replacing the same spot. The page header (module name, status badges, the application's message) always stays, so users see which module and state they are looking at. `replace:page` takes precedence over `replace:config`, which is not rendered then.

## 6. The panel contract

`src/features/Extensions/outlets/sdk.ts` (copy it into your remote, e.g. as `src/extension-sdk.ts`):

```ts
export type PanelProps<Context> = {
  context: Context;
  api(path: string, init?: RequestInit): Promise<Response>; // host adds base URL + bearer token; API origin only
  notify(message: string, severity?: "info" | "success" | "warning" | "error"): void;
  onDataChanged(): void; // tell the host page to refetch what it shows
};

export type BaseContext = { user: { id: string; name: string } };
export type DeviceContext = BaseContext & { deviceId: string; deviceTypeId: string; canEdit: boolean };
export type EndpointContext = DeviceContext & { endpointId: string; endpointTypeId: string };
export type ModuleContext = DeviceContext & { moduleId: string; moduleType: string; moduleVersion: string };
export type RoutedContext<C> = C & { subPath: string };
```

- `api`: calls the Sealman API as the signed-in user. The panel **never sees the token**, and paths outside the API origin are refused.
- `notify`: shows a toast in the host.
- `onDataChanged`: the host refetches what the page shows (e.g. the endpoint, or the module list and its config status).

## 7. Building a remote

A Vite + React project with `@module-federation/vite`. Its `vite.config.ts`:

```ts
export default defineConfig({
  base: "/ext-ui/acme/",                     // where the built files are served
  plugins: [react(), federation({
    name: "acme",                            // = ui.remoteName
    filename: "remoteEntry.js",              // = last part of ui.entry
    exposes: {
      "./EndpointPanel": "./src/EndpointPanel.tsx",   // = contribution.module
      "./SettingsPanel": "./src/SettingsPanel.tsx",
    },
    shared: {                                // same ranges as the host's package.json
      react: { singleton: true, requiredVersion: "^19.0.0" },
      "react-dom": { singleton: true, requiredVersion: "^19.2.4" },
      "@tanstack/react-query": { singleton: true, requiredVersion: "^5.95.0" },
    },
  })],
  build: { target: "esnext" },
});
```

Every exposed module needs a **default export**:

```tsx
import type { EndpointContext, PanelProps } from "./extension-sdk";

export default function EndpointPanel({ context, api, notify, onDataChanged }: PanelProps<EndpointContext>) {
  async function save() {
    const res = await api(`/acme/devices/${context.deviceId}/...`, { method: "POST" });
    if (!res.ok) return notify("Save failed", "error");
    notify("Saved", "success");
    onDataChanged();
  }
  return <button disabled={!context.canEdit} onClick={save}>Save</button>;
}
```

- **Styles**: use Tailwind with a prefix (e.g. `acme:`) and no preflight, so your CSS can't restyle the host. Host CSS variables (`bg-background`, `border-input`...) are available, so panels can match the look.
- **React Query**: works out of the box; the host's `QueryClient` is shared.
- **Serving**: build (`npm run build`) and serve `dist/` at the `base` path, on the app's domain.
- **Local dev**: `vite build` then reload the app. The host caches the UI list for 60 s, and the browser may cache `remoteEntry.js`.

## 8. Example: "Hello world" from an extension

A UI-only extension, `hello`, that adds a paragraph to every endpoint page.

```
hello/
├── manifest.json
└── ui/
    ├── package.json
    ├── vite.config.ts
    └── src/HelloPanel.tsx
```

**`ui/package.json`** (same React / React Query versions as the host):

```json
{
  "name": "hello-ui",
  "private": true,
  "type": "module",
  "scripts": { "build": "vite build" },
  "dependencies": { "react": "19.2.4", "react-dom": "19.2.4", "@tanstack/react-query": "5.95.2" },
  "devDependencies": { "vite": "^8.0.9", "@vitejs/plugin-react": "^6.0.1", "@module-federation/vite": "1.23.5",
                       "typescript": "~5.9.3", "@types/react": "^19", "@types/react-dom": "^19" }
}
```

**`ui/vite.config.ts`**:

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { federation } from "@module-federation/vite";

export default defineConfig({
  base: "/ext-ui/hello/",
  plugins: [
    react(),
    federation({
      name: "hello",
      filename: "remoteEntry.js",
      exposes: { "./HelloPanel": "./src/HelloPanel.tsx" },
      shared: {
        react: { singleton: true, requiredVersion: "^19.0.0" },
        "react-dom": { singleton: true, requiredVersion: "^19.2.4" },
        "@tanstack/react-query": { singleton: true, requiredVersion: "^5.95.0" },
      },
    }),
  ],
  build: { target: "esnext" },
});
```

**`ui/src/HelloPanel.tsx`** (`extension-sdk.ts` is the copied `sdk.ts`):

```tsx
import type { EndpointContext, PanelProps } from "./extension-sdk";

export default function HelloPanel({ context }: PanelProps<EndpointContext>) {
  return (
    <p>
      Hello world, {context.user.name}! You are on endpoint {context.endpointId} of device {context.deviceId}.
    </p>
  );
}
```

**`manifest.json`** (no backend, so no upstreams or routes):

```json
{
  "schema_version": 1,
  "name": "hello",
  "description": "Hello world panel",
  "upstreams": {
    "hello-ui": {
      "type": "ui",
      "base_url": "http://localhost:8100",
      "entry": "/ext-ui/hello/remoteEntry.js",
      "remote_name": "hello"
    }
  },
  "routes": [],
  "ui": {
    "contractVersion": 1,
    "contributions": [
      { "target": "endpoint", "placement": "section", "module": "./HelloPanel", "label": "Hello" }
    ]
  }
}
```

**Run it:**

1. `cd ui && npm install && npm run build`. This writes `dist/remoteEntry.js` and `dist/assets/*`.
2. Serve `dist/` from a **private** static server that answers `/ext-ui/hello/...`, for example nginx. Do not add a public route for it: the platform has one generic route for every extension (`app.localhost/ext-ui/` → Sealman API), and the API fetches the files. For the local layout (API on the host), publish the server on loopback only:
   ```yaml
   hello-ui:
     image: nginx:alpine
     volumes: ["../hello/ui/dist:/usr/share/nginx/html/ext-ui/hello:ro"]
     ports: ["127.0.0.1:8100:80"]
   ```
   The `hello-ui` upstream of the manifest (type `ui`, `"base_url": "http://localhost:8100"`) points the API at it.
3. Register it: in the app, **Settings → Extensions → New**, paste `manifest.json`, save, then **enable** it. **Check health** should show the UI upstream healthy.
4. Open any endpoint's details page (after up to 60 s, or reload). A card titled **Hello** shows the paragraph.

```
┌ Hello ──────────────────────────────────────────────────────────┐
│ Hello world, test! You are on endpoint 7 of device 909990909.   │
└─────────────────────────────────────────────────────────────────┘
```

To put the same panel somewhere else, change only the contribution: `"target": "global", "placement": "section"` puts it on Settings → Platform Types (change the props type to `PanelProps<GlobalContext>` and drop the device fields).

## 9. Adding a new outlet (host side)

For Sealman developers who want extensions to appear somewhere new:

1. Add the target/placement pair to `SUPPORTED_OUTLETS` in `outlets.ts` (with its friendly label, description and context fields, which the extension editor's location selector and `when` suggestions use), and its context type to `sdk.ts`.
2. Place it on the page:
   - **section / replace**: `<ExtensionOutlet target=… placement=… context={…} onDataChanged={…} fallback={…} />`
   - **tab / page**: `useNavContributions(...)` for the menu entries, plus a route `x/:ext/:path/*` rendering `<RoutedExtensionPanel …/>`
3. Wait for any data the context needs before rendering (e.g. device metadata for `deviceTypeId`), so panels never see empty ids.

No API change is needed: core doesn't keep a list of outlets. Older app versions ignore contributions for outlets they don't have, and the Extensions page marks them "Not available in this Sealman version". Adding outlets or context fields is backward compatible. Removing or changing fields means bumping `contractVersion`.

## 10. Gotchas

- **Shared versions must match the host.** If the host upgrades React or React Query, remotes must follow, or they won't load.
- **Re-copy `sdk.ts`** when the host contract changes.
- **The remote is requested from the app's origin** (`/ext-ui/<name>/...`); a URL on another domain is rejected. Build it with `base: "/ext-ui/<name>/"`; the API forwards the path unchanged.
- **Bundles are served `Cache-Control: no-store`.** The API replaces the static server's cache headers, so remote updates are picked up on the next load.
- **Only `GET`/`HEAD`** of files under the bundle are served; redirects from the static server are refused, and query strings named like tokens or URLs are rejected.
- **Failures are isolated**: a panel that throws or a remote that doesn't load within 10 s only affects its own card. Check the browser console for "Extension panel failed".
- **No remount on context change**: the panel stays mounted when its context or sub-route changes, so react to new `context` values instead of only reading them on mount.

## 11. Where the code lives

| What | File |
|---|---|
| Outlet list | `src/features/Extensions/outlets/outlets.ts` |
| Panel contract | `…/outlets/sdk.ts` |
| Fetch, validate and filter `GET /extensions/ui` | `…/outlets/useExtensionUi.ts` |
| Section / replace outlet | `…/outlets/ExtensionOutlet.tsx` |
| Error boundary, props wiring | `…/outlets/PanelHost.tsx` |
| Tabs and pages | `…/outlets/RoutedExtensionPanel.tsx`, `useNavContributions.ts` |
| Federation runtime, shared libs, 10 s timeout | `…/outlets/federation.ts`, `lazyPanel.ts` |
| Token-guarded `api` | `…/outlets/createExtensionApi.ts` |
| Asset session (create, renew, revoke, cross-tab identity) | `…/outlets/assetSession.ts` |
| `ui` editor (draft, validation, searchable location selector) | `src/features/Extensions/UiEditor.tsx`, `uiDraft.ts`, `OutletCombobox.tsx` |
| `ui` validation, `GET /extensions/ui`, asset proxy (API) | `sealman-edge-config-api/extensions/registry.py`, `extensions/setup.py`, `extensions/assets.py` |
