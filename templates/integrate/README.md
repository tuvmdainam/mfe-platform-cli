# Single-port React integration

The normal dev command now serves standalone HTML and remoteEntry.js on the SAME original port. For Vite this is usually `npm run dev` at 5173; CRA typically uses `npm start` at 3000. The previous command remains available as `dev:original` / `start:original` for diagnostics; do not run it alongside the combined server. `mfe:dev` is an alias for the combined server. Original production build remains unchanged; `mfe:build` creates standalone HTML and remote assets in `dist-mfe`.

Upgrade a 1.0.14 integration with `integrate --upgrade` and the same scope, prefix and mount entry. Pass `--port` to select the existing port explicitly. Upgrade refuses modified generated files. Rollback retains the original pre-integration files.

The mount adapter receives `{ hostedByShell: false, basename: '/' }` for standalone; hosted mode gets `{ hostedByShell: true }`. Use these values to select the project layout/router basename. Standalone retains its own header; hosted mode hides it and uses Shell header/sidebar. The common server serves root and deep links, while `/remoteEntry.js` is always a real JS asset.

This adapter supports React projects independently of Vite, CRA, Webpack or React Router version. A tiny wrapper consumes host React; the project's own React, router and providers mount in a separate root inside Shadow DOM. No React downgrade or second browser router inside the host tree. Next.js requires its own adapter and is rejected before writing files.

By default, `integrate` detects the React entry from index.html or src/main.*, src/index.*, follows a simple index -> bootstrap import, and generates `.mfe/auto-mount.tsx`. No source mount file or `--entry` is required. It preserves original imports, providers, JSX and bootstrap execution, and cleans up the root/listeners. Modern createRoot and namespace legacy ReactDOM.render are supported. Only one root is accepted; ambiguous/custom bootstraps are rejected before files are written. Next.js is not converted.

Router basename and Radix portals are adapted at build time, without editing original source files. Side-effect CSS and CSS modules are injected into the ShadowRoot. Data routers are recreated and disposed per mount; navigation stays synchronized with Shell. Existing backend contracts, application-specific auth and business layout are preserved, not guessed or granted permissions. Already integrated apps keep their verified custom adapter when no `--entry` is supplied. To switch to automatic generation deliberately, use `--upgrade --auto-entry`.

`--entry src/custom-mount.tsx` remains an optional expert override. It exports `mount(element, {prefix,scope,shadowRoot,hostedByShell,basename})` returning cleanup. A custom adapter controls its own business providers/auth/layout. If the original bootstrap changes after automatic integration, run `integrate --upgrade`; the build detects a stale generated entry rather than silently bundling old bootstrap code.

For CSS imported by the mount entry, Webpack returns compiled CSS strings; append a style element within the ShadowRoot. Business dependencies remain private. Only `mfe-host-react` is shared with the Shell; do not import it from business code.

Shell authentication helpers in `shell-session.js` use Shell refresh/login/logout and its existing local callback. Set `VITE_MFE_SHELL_URL`, `VITE_MFE_BACKEND_URL`; these do not change the business API URL. Forward the Shell bearer in the business client, validate identity at the business backend, and preserve server-side authorization. Never fabricate roles or map Shell admin to business admin. Refresh once on read-only 401 requests; do not replay writes automatically. Keep tokens out of logs, persisted configuration and message payloads.

Vite env files are loaded for `--mode` selected at integration, with process env taking precedence. Only VITE_/REACT_APP_ variables enter the frontend bundle. Existing custom build transforms (Sass, SVG components, aliases, plugins) require matching rules in this separate Webpack config; inspect before adopting. Original builds keep their own plugins/guards. Mock profiles must be explicit.

`integrate --dry-run` previews files without mutations. A matching rerun is a no-op; conflicting generated files are refused. `integrate --rollback` restores only files whose contents still match the integration snapshot; a user-edited file blocks the entire rollback. The state contains backups of modified files and should remain local. After rollback, reinstall dependencies to update lockfiles if installation ran.
