# Desktop auto-update (Electron + GitHub Releases)

The desktop app (`apps/desktop`) is built to update itself with [`electron-updater`], reading the
installers attached to this repository's **GitHub releases**.

> **Status:** the updater (`updater.ts`) and its IPC bridge (`ipc/update-handlers.ts`,
> exposed in the preload) are in place, but nothing calls them yet: the main process does
> not check at start-up and no screen in `apps/web` uses the bridge. Until one does,
> installed apps do not look for updates; people install the newer installer from the
> release. When the cloud requires a newer version, sync stops and names the minimum
> version (`packages/contracts/src/sync-protocol.ts`), keeping pending changes.

## How it works

- **Client:** `apps/desktop/src/main/updater.ts` drives `electron-updater`'s `autoUpdater`
  (`autoDownload = false`, so the user confirms each update). The feed is configured in
  `apps/desktop/electron-builder.yml`:

  ```yaml
  publish:
    provider: github
  ```

  `scripts/build-desktop-artifact.mjs` names the repository at build time: the one CI
  builds in (`GITHUB_REPOSITORY`), else the checkout's `origin` remote, so a fork's installers
  update from the fork's own releases. (electron-builder looks for it only in `apps/desktop`,
  where a monorepo has none.) On the **stable** channel the app only considers regular
  releases; on **beta**
  (`updateChannel = "beta"` in the desktop settings) it also accepts pre-releases
  (`allowPrerelease`). Downloads are verified against the `sha512` in the release's
  `latest*.yml` manifest.

- **Build-time configuration:** a release build must point at the deployment its users
  sign in to. Set these before building (they are baked into the bundle):

  | Variable                    | Meaning                                       | Default                 |
  | --------------------------- | --------------------------------------------- | ----------------------- |
  | `VITE_DESKTOP_AUTH_API_URL` | Cloud API the desktop app authenticates with  | `http://localhost:3000` |
  | `VITE_DESKTOP_AUTH_ORIGIN`  | Web origin presented to that API's auth layer | `http://localhost:5173` |

  `CALIBRA_DESKTOP_AUTH_API_URL` / `CALIBRA_DESKTOP_AUTH_ORIGIN` still override them at
  runtime, which is handy when testing a build against another environment. The release
  workflow reads them from the repository variables `DESKTOP_AUTH_API_URL` and
  `DESKTOP_AUTH_ORIGIN`: a fork that runs its own instance sets those, and its releases
  ship installers that sign in there. This repository leaves them unset, so its installers
  point at `localhost` until those environment variables say otherwise.

## Publishing a release

Every project release attaches the Windows installer and the Mac disk image on its own:
merging the release pull request (see [`CONTRIBUTING.md`](../CONTRIBUTING.md#releases)) tags
`vX.Y.Z`, bumps `apps/desktop/package.json` to the same version, and runs two workflows:

- **Desktop Windows Release** builds the installer, runs the artifact smoke test and uploads
  the installer, its `.blockmap` and `latest.yml` to the release (the feed an update check
  would read once the updater is wired up; see the status note above).
- **Desktop Mac Release** builds a `.dmg` for Apple silicon (`arm64`; Intel Macs are not
  supported), installs the app from the image, checks its signature, starts its
  local server and opens its window (`scripts/smoke-desktop-local-server.mjs`,
  `scripts/smoke-desktop-launch.mjs`), then uploads the image. It also runs, without
  uploading to a release, on pull requests that touch the desktop app.

To (re)build the files for an existing release, run the workflow by hand with the release's
tag.

Building for other platforms works the same way locally:

```bash
pnpm dist:desktop:linux   # AppImage + deb
pnpm dist:desktop:mac     # dmg (on macOS)
pnpm dist:desktop:win     # NSIS installer (on Windows)
```

## Gotchas

- Only **published** releases are visible to the updater; drafts are not.
- Bump `apps/desktop/package.json` `version` for every release — the updater compares
  semantic versions, not tags.
- Unsigned installers trigger SmartScreen (Windows) and Gatekeeper (macOS) warnings.
  Code-signing certificates are not part of this repository.
- On the Mac the bundle and its helper apps are named `CalibraFacil`, without the accent
  (`macBundleNameArgs` in `scripts/build-desktop-artifact.mjs`): Electron crashes at launch
  (SIGTRAP, before any of our code runs) when their names carry it. The window still says
  CalibraFácil.
- The Mac app is signed ad hoc (`identity: "-"` in `electron-builder.yml`): Apple silicon runs
  no unsigned code, but an ad-hoc signature names no developer and is not notarized, so the
  person has to allow the app the first time. With an Apple Developer ID certificate, remove
  `identity` and `hardenedRuntime: false`, set up notarization, and remove
  `CSC_FOR_PULL_REQUEST` from `desktop-mac-release.yml`: it signs pull request builds too,
  which is only harmless while no certificate is involved.
- `electron-updater` cannot update an ad-hoc signed Mac app: macOS replaces an app only with one
  of the same developer. The release therefore carries no `latest-mac.yml`; wiring the updater
  up on the Mac needs the certificate and a `zip` target first.

[`electron-updater`]: https://www.electron.build/auto-update
