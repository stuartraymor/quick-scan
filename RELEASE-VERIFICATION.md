# Quick Scan 1.4.39

During point-pair alignment in Analyze → Compare, the selection toolbar and both viewports remain unobstructed. Escape returns from a selection gesture to point picking. Closing or completing the picker restores the Compare controls.

This Windows release brings the recent freeform editing, comparison and CAD inspection changes together.

- Analyze → Compare now displays the corrected warm and cool deviation colors. In New Freeform, split quads measure deviation directly on the smooth patch. In a matched LEGO test, the lower color bands agreed with QUICKSURFACE on 98.2% of the sampled image region, compared with 87.6% in Quick Scan 1.4.37.
- Closest Point splits refit the affected strip. Control Net displays the editable cage alongside curved surface edges. The dark viewport and bundled AI connector are included.
- New Freeform exposes mesh and surface opacity together. Both tolerances and four opacity combinations were checked on the same six-quad part. The largest remaining visual difference was at ±0.094 mm with both sliders halfway.
- The cumulative update also improves QSF import, sheet visibility around Sew and model history, surface area and volume inspection, and viewport navigation.

## Windows update

In a previous Quick Scan installation, choose **Help → Check for update**, **Update to v1.4.39**, then **Restart to update**. The app verifies the downloaded installer against the release checksum. For a manual installation, use **Quick-Scan-Setup-1.4.39.exe**. The Windows x64 installer is unsigned.

The source archive corresponds to the tagged release. **SHA256SUMS.txt** contains the installer and source archive checksums.
