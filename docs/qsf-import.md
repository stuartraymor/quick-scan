# QuickSurface project import

Open a `.qsf` file through Open Project or drag it into Quick Scan. The records
Quick Scan can read are converted into editable Quick Scan features. Save
creates a `.scanruler` project; it never overwrites the QuickSurface file. The
converted project keeps the original QSF bytes inside it, unchanged.

What comes across (1.3.66):

- the scan mesh, its pose and its display state;
- fitted planes, cylinders, cones and spheres, with their fit RMS;
- 2D sketches on measured sketch planes: lines, circles, arcs (with the
  through-point they were drawn by) and cubic splines, with driving
  diameters and radii, coincident ends, and tangency between lines and arcs;
- one-sided linked extrusions, in native feature order and visibility;
- Fit Surfaces, as the exact B-spline surface QuickSurface fitted, whatever
  fitting settings were saved with them, and with any objects built on them
  listed;
- freeform surfaces (QuickSurface's subdivision cages) in the verified layouts.

When a project holds records Quick Scan cannot read yet, it asks once, listing
exactly what will not come across, before anything is replaced. Agree, and the
scan and everything else opens; the original file is still kept inside the
saved project. Decline, and the current project is left as it was. The main
records still left out are QuickSurface's native CAD bodies, some feature
history records, splines of other degrees, and second scans.

A project saved with CAD bodies only, and no scan, is refused with that
reason: Quick Scan opens a QuickSurface project through its scan.

Survey of the 2,669 distinct QuickSurface projects on the test machine in
1.3.66: 1,633 open with nothing left out, 870 open after the question, 166
are refused (148 with no scan). Geometry that looks similar is not proof that
constraint behaviour or construction history has come across: each record
type is accepted only once real native files show what it means.
