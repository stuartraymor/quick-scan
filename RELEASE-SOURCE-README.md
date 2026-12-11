# Quick Scan 1.4.41 source

From the extracted root, use Node.js 22.18 or newer, npm and Windows x64. Run `npm ci` and `npm --prefix mcp ci`. Run `node scripts/build-release.mjs` to type-check, build, package and run the isolated desktop smoke test. Outputs are written under `release-output` and `build-evidence`. To make the installer with Inno Setup 6, run the following from PowerShell.

```powershell
./installer/build-installer.ps1 -AppDir 'release-output/1.4.41/Quick Scan-win32-x64' -OutDir 'release-output/installer'
```

Run `npm test`, `npm --prefix mcp test` and `npm run e2e:ci` for regression checks. The browser suite needs Chrome. Some comparison tests require separately supplied scans. Source hashes cover the exact bytes in this archive. Upstream attribution and component notices are included.

The Windows builder fetches pinned, checksum-verified Node and Secure MCP Tunnel runtimes and installs the locked MCP dependencies. It accepts QUICKSCAN_TUNNEL_ARCHIVE for an offline copy of the pinned tunnel archive. See docs/AI_CONNECTION.md for desktop and workspace enrollment.
