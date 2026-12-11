# Quick Scan 1.4.41 release verification

The Region checks exercise automatic classification, both manual split modes, geometry-based splitting, Group and Insert. The fixtures cover Arc, Curve, Freeform, planes, cylinders and spheres. They also check triangle coverage, tree visibility and selection, undo and redo, and project round-tripping.

Run `node scripts/e2e-reference-regions.mjs` with the development server running. Set `APP_URL` if the server uses a nondefault port. Set `QUICKSCAN_REGION_REAL_SCAN` to include a scan of your own in the coverage check.

The Windows build runs a separate desktop smoke test that opens a scan, runs Auto Region, saves, reopens the project and starts the CAD kernel. The AI connection and Freeform editor have separate regression checks.
