## Quick Scan 1.4.46

- Use flat interiors to keep larger faces together on dense scans and preserve smaller planar faces on the bracket.
- Draw the visible perimeter of a hovered reference region in its assigned color.

## Quick Scan 1.4.45

- Keep coarse cylindrical walls whole at high Auto Region sensitivity, preserve small detached analytic surfaces, and recognize tapered shoulders as cones.
- Add 30 Auto Region tests that check surface completeness, triangle assignment, and repeatable regeneration.

## Quick Scan 1.4.44

- Keep noisy planar faces together in Auto Region and absorb small scan fragments into adjacent surfaces while retaining their triangle IDs.
- Give Split Region a focused panel with a two-point line preview, an option to limit the cut, geometry splitting, and marked-area splitting.
- Match the Region inspector to the standard panel width, with spaced icons and horizontal scrolling when resized.

## Quick Scan 1.4.43

- Highlight the reference region under the pointer in the viewport and show its name and fitted geometry type.

## Quick Scan 1.4.42

- Add a Reference Regions context menu for rename, color, delete and exact triangle selection. Highlight selected regions and show their fitted geometry type on the model.
- Reuse selected regions in Extrude and Wrap Surface. Wrapped surfaces keep their triangle selection when the project reopens.
- Resize command panels, dock them left or right, or float them. Quick Scan remembers each command's layout and shows a bottom scrollbar in a narrow Region panel.

## Quick Scan 1.4.41

- Add the Region tab with Auto Region, Group, Split and Insert. Use the existing scan selection tools and manage the results in Reference Regions.
- Widen the Region inspector to fit its selection icons and dedicate the Region ribbon to region commands.
- Classify surfaces and label Arc, Curve and Freeform. Split by geometry, a two-point viewport line or a painted selection and reclassify the resulting regions.

## Quick Scan 1.4.40

Mesh reduction continues refining dense curved surfaces when the first six passes miss the requested tolerance. The triangle cap still applies.

## Quick Scan 1.4.39

Analyze → Compare gives both viewports and the selection toolbar the full working area while picking matching points. The Compare controls return when picking ends.

## Quick Scan 1.4.38

New Freeform measures manual quad color bands on a regular grid across each smooth patch.

## Quick Scan 1.4.37

Control Net shows straight control edges and pole markers over the local surface curvature. Solid with edges also draws the evaluated seams and a thin perimeter.

## Quick Scan 1.4.36

Analyze → Compare uses the corrected signed colors. Snapped quad splits adjust the affected strip in five passes. Control Net also shows the evaluated surface edges.

## Quick Scan 1.4.35

New Freeform lights the default reference scan by facet direction, including the highlights on rounded features.

## Quick Scan 1.4.34

The New Freeform viewport uses the supported monitor gamut while editing. The bare reference scan retains its neutral material beside the bright tolerance field. Closing Edit Surface restores the previous drawing buffer.

## Quick Scan 1.4.33

New Freeform renders its tolerance and draft colors in the supported display gamut. The panel and viewport legends both follow Gradient and Pass / Fail.

## Quick Scan 1.4.32

Hover a selected edge midpoint to pull its chain with D. Selected edges use a continuous yellow stroke. Mesh and surface sliders stay together in Tolerance, with directional draft views of the reference scan.

## Quick Scan 1.4.31

New Freeform compares the quad and scan at their actual depths. Offset and Transparent share the mesh slider, and Tolerance opens at ±0.100 mm with calibrated lighting.

## Quick Scan 1.4.30

New Freeform shows the evaluated open boundary in white and distinguishes its round surface points from the blue-grey Control Net. Edge highlights, picking and mesh occlusion remain available during edits.

## Quick Scan 1.4.29

New Freeform now shows the scan and surface through a shared screen-space transparency pattern. Shaded, Zebra and Tolerance retain the visible edit edges as the slider moves.

## Quick Scan 1.4.28

The bundled AI command catalog now identifies this release. Packaging checks its version before staging the desktop connector.

## Quick Scan 1.4.27

The collapsed tool inspector leaves the navigation cube and its menu arrow accessible. Grid and Coordinate System can be reached with the mouse while the inspector is closed.

## Quick Scan 1.4.26

The viewport follows the Coordinate System and Grid controls on CAD-only and empty documents. The Edit / View Coordinate System button now shows its current state alongside the Objects tree and navigation menu.

## Quick Scan 1.4.25

In Deviation, dropping an ASC or XYZ point cloud opens it as scan data even when the reference slot is empty. The Models help explains how to choose a STEP scan or reference. The STEP regression now exercises both import routes and measures the signed deviations after alignment.

## Quick Scan 1.4.24

Surface Area and Volume can inspect a rolled-back model. Selecting a sheet consumed by Sew measures the completed sewn body. Other sheets and solids retain their own measurements.

## Quick Scan 1.4.23

Document Undo, Redo and isolation restore the pre-Sew eye settings alongside the current body visibility. Rolling End of Model back keeps the input sheets hidden, as observed in QUICKSURFACE.

## Quick Scan 1.4.22

Sew surfaces remembers the visibility of its inputs. Editing, deleting, suppressing or rolling back Sew releases the source sheets with their previous visibility. The saved project retains manually hidden inputs.

## Quick Scan 1.4.21

Sew surfaces now lists its result in Objects and retains its input sheets in History. Surface Area and Volume measure the sole current body. When editing Sew, the picker offers the sheets available at that point in history.

## Quick Scan 1.4.20

QSF import can save a Parasolid file containing both members of a two-body item. The import dialog counts those bodies and identifies imported items with no recoverable geometry.

## Quick Scan 1.4.19

Analysis can measure a CAD body in a CAD-only or mixed scan project. Select a body when the project contains several. CAD area measurements use adaptive surface integration, and an open sheet reports zero enclosed volume. Scan-only measurements remain available.

## Quick Scan 1.4.18

Opening a QSF project identifies imported CAD bodies that would be omitted. For supported embedded Parasolid bodies, the import dialog can save each body as an .x_b file, including from a project with no readable scan.

## Quick Scan 1.4.17

The Imprint dialog explains recovery checkpoints, recent file paths, project backups and optional AI access. The AI connection prompt describes hosted models and the folder authorized for ChatGPT.

## Quick Scan 1.4.16

Recent Documents includes opened QUICKSURFACE projects. Reopening a STEP file repeats the last choice of Import CAD or Import Scan Data. Clearing recent files updates the start page and File menu.

## Quick Scan 1.4.15

The AI ribbon and its Assistant shortcut follow the same interface theme as the other ribbon tools.

## Quick Scan 1.4.12

Line midpoints can snap to construction lines, regular lines, endpoints and other midpoints. Select a line to move its middle grip freely. Dropping a grip checks the proposed relation while holding its target in place. Connected geometry continues to follow its existing relations and dimensions.

## Quick Scan 1.4.10

Grouped project persistence and QSF import code by purpose. Settings and STL import now share their unit-choice controls. Added a developer guide to feature ownership and tests.

## Quick Scan 1.4.9

Patch network Fill All now preserves the largest interior patch when the exterior of a closed scan extends beyond the search area.

## Quick Scan 1.4.8

Windows saves a display-unit change before showing the new selection. Existing desktop and browser unit choices carry forward.

## Quick Scan 1.4.7

Restored the unsaved-work warning after returning to an earlier download. Large recent files open without blocking the desktop throughout the read.

## Quick Scan 1.4.6

Setup protects running applications during updates and uninstall. Updated development and AI connection dependencies.

## Quick Scan 1.4.5

Expanded installer and component notices, including how optional AI data sharing works.

## Quick Scan 1.4.4

Open projects from Explorer or the start page and save them back to their original location. Verifying a project save now uses bounded memory.

## Quick Scan 1.4.3

Extract Primitives gains curvature-based Segments picking, calibrated screen-brush boundaries and repeatable curved fits and plane rectangles. Idle viewports redraw on demand. The release notes document the measured fitting and alignment exceptions across 20 scans. [Release notes](https://github.com/stuartraymor/quick-scan/releases/tag/v1.4.3).

## Quick Scan 1.4.2 | Shell opens at the measured wall from the ribbon, and Play is in the History tree

- **CAD › Shell on the ribbon opens at the wall the Thickness map measured,** as the Shell key on the CAD panel already did. From the ribbon it opened at the default wall.
- **Play History is in the End of Model marker's right-click menu.** It plays the part being built step by step. The Play key was only on the CAD panel.

## Quick Scan 1.4.1 | IGES files built from repeated parts, and hollow solids, come in whole

- **An IGES file that places its parts by subfigure comes in with every copy in its place.** Some programs write a part once and then say where each copy goes. Quick Scan read the part once, where it was written, and ignored the copies. Each copy is now read where the file puts it, including copies inside other copies. A copy placed at a scale other than 1 is left out, and the import note says so.
- **A hollow solid in an IGES file comes in hollow.** A solid written with inner shells was read as a full block.
- **The import note says when faces were hidden in the file.** They are read and shown all the same, so nothing is lost without a word.

## Quick Scan 1.4.0 | Delete faces works on surfaces, and tools that need a solid say so at once

- **Delete face on a surface takes the face off and leaves the rest.** Click a face of a surface body and Delete face is offered; the patch goes and the other faces stay as they are. If that leaves the surface in separate pieces, the step says so. On a solid nothing changes: the faces round the gap still run on to close it. Before, every Delete face on a surface was refused.
- **Shell, Hole, Thread, Draft and Move face say at once when the body is a surface.** The box names the body, says the tool works on a solid, and points to Thicken and Sew; Create stays off until a solid is picked. Before, the box could be filled in and the build then refused it.
- **Suppress and Build Again are in the History tree's right-click menu.** They were only on the CAD panel's rows, which are there only on the CAD tabs.
- A different sketch put on a sheet that is already up is framed like a newly opened one. Since 1.3.99 it could be left out of view.

## Quick Scan 1.3.99 | The sketch view stays where you put it when the reference changes

- **The sketch view no longer leaves on its own.** A sketch opened on a scan is framed on its slice, as before. After that, moving the plane to a level, Clear, or putting another section's curves under the sketch lays the sheet again and leaves the view where it is. Each of those used to fly the view back out to the whole sheet, off the corner being worked on.
- **An AI save cannot leave half a file.** A file an assistant writes over another is written beside it, read back, and only then put in its place. A project it replaces is kept beside it as `.bak`, as File › Save keeps it, and the answer says where.
- The three ways edge detection on an image can end without edges (the detection fails, the image is closed while it runs, a newer detection overtakes it) now have tests.

## Quick Scan 1.3.98 | A project opens with the scan as you left it: hidden triangles, its colour, and how the comparison was shown

- **Hidden triangles are saved with the project.** What Hide Selected, Isolate and Invert Hidden put away stays away when the project is opened again, and Show Hidden brings it back. Before, every project opened with the whole scan showing. Export Scan Data still writes the whole scan.
- **The scan's colour is saved with the project.** A colour from Auto colorize, or one picked on the scan's row in Objects, comes back when the project opens. Set Default Color takes it off again.
- **The comparison opens as it was shown.** Which part wears the deviation map (the scan or the reference), the reference drawn see-through, with its triangle edges or with its far side told apart, and an animation scale you set yourself are saved with the project. Projects saved before 1.3.98 open as they always did.
- **Hiding triangles or colouring the scan counts as a change to save,** so Quick Scan asks before you close without saving them.
- **The Export Model window always opens on its first step.** After a finished export it could, for an instant on opening again, ignore Escape and Cancel.

## Quick Scan 1.3.97 | A tube of surfaces comes back from IGES as a surface, and STEP files name Quick Scan

Found by driving the installed 1.3.96: its own IGES file, imported again, lost a surface on the way back out.

- **A surface made of several faces that does not close stays a surface when it comes in from IGES.** A sheet swept from a closed profile is a tube of four faces, open at both ends. From an IGES file it came in as a solid that was not closed, with a volume, and listed under Solids. Export Model then wrote neither a solid nor a surface for it. It now comes in as the surface it is, as it does from STEP.
- **Export Model says so when it leaves a body out.** A visible body that is neither a closed solid nor a surface is not written. The status line now says how many were left out.
- **A STEP file from Export Model names Quick Scan** as the model, the file, its author and the system it came from. The header said "Open CASCADE" in all four. QUICKSURFACE names itself the same way. The processor that wrote the file is still named.

## Quick Scan 1.3.96 | Import, Export and Save checked against QUICKSURFACE: Export Model, IGES both ways, and files other programs open

From the import and export audit. Every format was written by both programs from the same parts, then opened again in Quick Scan, QUICKSURFACE, Rhino and Blender.

- **File › Export Model is QUICKSURFACE's window.** One box with the file name, the types in QUICKSURFACE's order (STEP AP242, STEP AP214, STEP AP203, IGES, IGS, STL Binary, DXF for sketches, freeform surfaces as quads, scan or sketch points as ASC) and Map Z to Y Axis. It writes the visible solids and surfaces and never the scan, as QUICKSURFACE does. Fitted planes, cylinders, cones, spheres and tori go out with them. STL asks for its tolerance first (0.01 mm, QUICKSURFACE's own). The CAD ribbon's Export opens the same window.
- **IGES comes in and goes out.** Import CAD, Open, drag and drop and the AI's import read `.iges` and `.igs` as CAD bodies. Export Model writes them as trimmed surfaces, with the visible sketches' curves and the fitted lines beside them, as QUICKSURFACE's IGES has them. An IGES import is kept inside the project, so the project opens again without the file.
- **STEP is written as AP203, AP214 or AP242,** each body a part under its own name. The surfaces stay exact CAD geometry; nothing is turned into triangles.
- **A DXF from Quick Scan opens in other programs.** The R14 file was a header and its curves only, and Rhino refused it. It is now a whole drawing, from Export Model and from Edit Sketch's own export. The R12 file is as before.
- **Export Scan Data writes PLY and OBJ** beside STL and 3MF, each vertex once. It writes the whole scan, with the triangles Hide Selected or Isolate have hidden. The scan's right-click menu in Objects offers Binary STL and PLY.
- **ASC and XYZ point clouds open,** with blanks, commas or semicolons between the numbers, and decimal commas. Export Model's ASC writes `x,y,z` lines, the scan's points and then the sketches', as QUICKSURFACE does.
- **A PLY's colours are read,** binary or text.
- **A project with many texture maps saves.** A project could hold 16 files, and a textured scan with several maps could not be saved. It can hold 128.
- **A CAD model saved by a newer Quick Scan is refused with a message** that says to update, instead of being opened as far as this version understands it.

Not written, and why: Parasolid and QUICKSURFACE's own Nurbs and Script files are proprietary formats, and AP214 CD is the committee draft that AP214 International Standard replaced. IGES does not say whether faces are a solid; Quick Scan sews them on import. QUICKSURFACE's own IGES import leaves out cones and tori, from its own files too, and faces that are part of a sphere, so STEP is the way into QUICKSURFACE.

## Quick Scan 1.3.95 | Saved means on disk: Save reads the file back and keeps the one it replaces

From the persistence audit (roadmap 13): a save could say "saved" when nothing had reached the disk.

- **Save reads the project back from the disk before it says saved,** and keeps the file it replaces beside it as `<name>.scanruler.bak` (rename it to `.scanruler` to open it). The status line says so: "Project saved — 3.2 MB, read back and checked. The version before is kept as part.scanruler.bak." A file that does not read back as written is an error, and the session stays unsaved.
- **A save in the browser is a download, and now says so.** Where the browser puts the file is out of Quick Scan's sight, so the top bar reads "Downloaded, not confirmed saved" instead of "No unsaved changes", and the local checkpoint is kept. You are not asked again before leaving the page.
- **A save by the AI counts only once the file is written.** The ScanRuler server writes the file, reads it back and tells the page (new `project.saved`). Only then does the session count as saved. A file that does not match what the page handed over leaves it unsaved, with a warning in the answer.

## Quick Scan 1.3.94 | Undo in a 2D Sketch puts the selection back, and the AI's mirrored copies stay mirror images

QUICKSURFACE parity and the AI's sketch tools, from the open list.

- **Undo in a 2D Sketch puts back what was selected before the step,** as QUICKSURFACE's Ctrl+Z does. Undoing a Mirror brings back the pieces and the line it was made from, selected; undoing a Delete brings back the deleted pieces, selected. It let go of the selection before. Redo puts back what was selected when the step was undone.
- **The AI's Mirror keeps its copies tied to their originals,** as the panel's Mirror does. About a line of the sketch or one of the sheet's axes, each copy is held by Symmetric relations, so it follows when its original changes. Before, the copies were loose and stayed where they were made. Mirrored about two points, there is no line to hold them to, so they stay free, as does a mirror with the new `free` option.
- **The AI's Edit sketch moves a piece as the panel's drag does.** The pieces round it give way from the nearest outward, and a mirror line stays where it is while a mirrored original moves. Before, a free mirror line tilted.

## Quick Scan 1.3.93 | Menus at the foot of a panel stay open, and the AI edge count is the image's

Found by the application audit.

- **A drop-down menu at the foot of a scrolled panel opens and stays open.** Mesh Tools' Export ▾ (and any menu laid out at the bottom of a panel that is scrolled) closed the moment it opened: showing the list scrolled the panel to make room, and a menu closes on any scroll. A scroll in the first two frames after a menu opens is now taken as the opening's own; a scroll after that still closes the menu, as before.
- **The AI's Detect edges answers with the image's edge count.** The command waited for the 2D sheet's edge display to change and then reported whatever the sheet showed. If a section was put on the sheet while the image was being searched, it answered with the section's chain count (1 instead of 162 in the test). It now answers with what its own detection found, or with the newer detection that took its place. The sensitivity slider still detects once per change.
## Quick Scan 1.3.92 | Settings opens where asked, its number boxes take what is typed, and a sketch holds the view against Ctrl/Alt + arrow

Found by the application audit.

- **Settings › Mouse controls opens the Navigation page,** where the mouse controls are. It opened whichever page Settings was last left on. Options still opens the page last shown, and AI settings its own.
- **The number boxes in Settings take a value typed over a cleared box.** Ctrl + arrow and Alt + arrow steps, the save warning minutes and the AI port wrote every keystroke: cleared, a box jumped straight back to its default, so the value typed next was added on to that default, and the AI port changed at every digit (with the AI connection on, the connection was restarted each time). They now take the value on Enter or on leaving the box; left empty, nothing changes. A step typed out of range is kept to 1–180°, as the box says, rather than put back to 10°.
- **Ctrl + arrow and Alt + arrow no longer turn the 3D view during a 2D Sketch.** The sketch's sheet holds the view, as it already did for the view keys; turning the camera turned the part out from under the sheet. Outside a sketch they turn the view as before.

## Quick Scan 1.3.91 | The 2D Sketch rests when nothing moves

Found by the application audit; measured before and after.

- **The 2D Sketch no longer works on every frame while nothing moves.** The quick tools beside a selection, and the previews of Project, Duplicate/Offset, Slot, Middle line, Trim and Tangent arc, redid all their work on every screen frame for as long as they were shown, even with the sheet and the pointer still. With 2,000 pieces selected that was about 30–35 ms of work a second, idle (script time 42–47 ms/s against 12–13 with nothing selected). They now draw only when the sheet moves, what they show changes, or the pointer does: the same selection idles at 12–13 ms/s. They land exactly where they did.
- **Mesh Tools lets go of solids that are gone.** The Boolean and Trim tools keep each solid on offer meshed, so drawing it and cutting with it do not mesh it again. A deleted body's or element's mesh stayed for the whole session; it is now let go when the next solid is meshed.

## Quick Scan 1.3.90 | Parameters are saved before any feature, and View › Hide scan works in CAD

Found by the application audit.

- **Parameters are saved even when the part has no features yet.** The Parameters table is there from the start, but a part with no feature was not written to the project at all. Parameters typed in before drawing anything, or kept after deleting every feature, were lost on Save, although Save said the project was saved; the recovery checkpoint lost them too. With no scan open, Save refused with "nothing to save". They are now saved and opened like any other part of the project.
- **Feature numbers carry on after every feature is deleted.** The counter went back to 1 when such a project was reopened, so new features took the numbers of deleted ones, and a note left on a deleted body could appear on a new, unrelated one.
- **Turning Overlaps on or off is one undo step.** It was meant to be one, but no step was made, so Ctrl+Z after it undid the step before.
- **View › Show scan and Hide scan now work in the CAD and Mesh Tools workspaces, and Transparent/Opaque in CAD.** They did nothing there, because those workspaces show (and CAD ghosts) the scan their own way, through the Scan key under the view. Worse, the scan then vanished later, in another workspace. The keys now work the same switch as the Scan key, and are greyed out when it is (in CAD, until there is something besides the scan to look at).

## Quick Scan 1.3.89 | The wheel settings reach every view, and Help dialogs keep their keys

Found by an audit of how buttons, keys and settings are wired.

- **Reverse zoom direction now works.** Under the default navigation schemes (CNC Kitchen, QUICKSURFACE and most others) the setting did nothing, in the 3D view and on the 2D sheets: the wheel kept zooming out on scroll up whether it was ticked or not. It worked only under Fusion, Inventor, NX and SolidWorks. Ticked, it now turns the wheel round under every scheme. Unticked, the wheel works as before.
- **Mouse wheel sensitivity now reaches the 2D sheets.** 2D Sketch and 2D Measure zoomed at full speed whatever the setting. They now follow it, as the 3D view did.
- **Escape closes Shortcuts, System Log, Change log and About.** Before, Escape left the dialog open and went to the work behind it, which could clear a sketch selection or stand down a fit. Other keys pressed with one of these dialogs open, such as P or a view key, no longer act on the work behind it either.
- Checked: the 2D Sketch modify tests' one known failure (an arc-to-line Auto Fillet sweep) was the test's mistake, not Quick Scan's. The brushed arc and line crossed at a point on both pieces, and Corner Trim cut both painted tails there, as it should. The test now accepts that crossing.

## Quick Scan 1.3.88 | A mirrored spline stays a mirror image

These were checked in QUICKSURFACE on 2 December 2026.

- **A mirrored spline is now tied to its original, point by point.** In QUICKSURFACE, a Freeform Curve copied with Mirror carries the ")(" Symmetric glyph, and moving the original's ends or points moves the copy's to match. Quick Scan now does the same: each end and each point of the copy is tied to the original's with Symmetric about the construction line, and every point of a closed spline. Until now, mirrored splines were left untied.
  - Relations the spline shares, such as a join or a Tangent to a line, are copied with it. The ends' directions are not tied, so a copied Tangent still holds.
- **Checked: an arc's copy keeps its original's radius.** In QUICKSURFACE, changing the original's R moves the copy to match. Quick Scan already ties an arc's copy at both ends and the centre, so it does the same.

## Quick Scan 1.3.87 | Accepting a mirror leaves the view where it is

- **The view no longer jumps when you accept a mirror.** In 1.3.86, accepting a mirror whose copies reached past the rest of the sketch zoomed and panned the view to fit them. QUICKSURFACE leaves the view alone, and so does Quick Scan now.
  - The cause was not Mirror. It affected any edit that made the sketch bigger, such as drawing a line past the edge, on any sketch made with 2D Sketch, with or without a scan, since those keep their reference points (the section). Each edit copied the reference points, Quick Scan read the copy as a new section, and the view flew to fit it.
  - Each edit now keeps the reference points as they are. This also saves re-reading them on every edit, which matters on a dense section.
  - The view still flies when a new section comes in or the reference points change, for example after Clear.

## Quick Scan 1.3.86 | Mirror Entities works like QUICKSURFACE, and opens without a selection

These were checked in QUICKSURFACE on 2 December 2026.

- **Select the pieces with one construction line, then press Mirror (M): they mirror at once.** This is QUICKSURFACE's way, and it now works with every kind of selection: pieces chosen by click, Ctrl+click or a box.
  - The pieces mirror about the whole straight line the construction line lies on. They can be anywhere, past its ends or far from it.
  - Construction lines are never copied. Only the construction line you selected is used; other construction lines stay as they are.
- **Each copy stays a mirror image of its original.** Every copy is tied to its original with Symmetric relations about the construction line, drawn with the ")(" glyph. Drag an original, or change its dimension, and its copy follows. Drag the construction line and both sides move together.
  - Joins and relations among the pieces are copied. Dimensions are not, as in QUICKSURFACE: change the original's.
  - A point where a piece touches the line is shared with its copy and kept on the line, so a half profile drawn up to the line mirrors into one closed profile that stays symmetric.
  - A circle's copy is tied by its centre, as in QUICKSURFACE. A piece that is already its own mirror image (a circle centred on the line, say) is not copied again.
- **Dragging an original leaves the construction line where it is.** QUICKSURFACE lets the line itself shift and tilt as you drag. Quick Scan keeps the line still, so a short line far from its pieces doesn't swing the copies off.
- **Mirror opens even with nothing selected.** QUICKSURFACE refuses unless the pieces and exactly one construction line are selected. Quick Scan opens Mirror mode instead:
  - Pick the pieces as in Modify: click, Ctrl+click to add or remove, or drag a box. With Ctrl or Shift held, a box adds to what is already picked.
  - Click a construction line to mirror about. Clicking another one replaces it. Clicking the same one again lets it go. A box never picks construction lines as pieces.
  - The sketch axes and plane traces can also be picked. Ordinary lines are not mirror lines.
  - Hover a line to preview the copies it would make, dashed. Enter or Accept adds them in one undo step; Esc or Cancel adds nothing.
- **After a mirror, nothing stays selected**, as in QUICKSURFACE. One Ctrl+Z removes the whole mirror.
- Mirrored profiles save, reopen and extrude like any others. The Symmetric links are saved with the sketch.

## Quick Scan 1.3.85 | The plumb guide shows over the line you drag

- **The dashed guide now reads while you drag.** When a dragged line snaps level or upright, its dashed guide lies right along it. In 1.3.84 the guide was drawn under the highlighted line, so it was hard to see. Both guides, this one and the run-on of a level or upright line, are now drawn on top. They are white dashes, as QUICKSURFACE draws them, with a thin dark edge so they also show on the pale highlighted line.

## Quick Scan 1.3.84 | Select a point and fix it, and dashed guides while you drag

These were checked in QUICKSURFACE on 1 December 2026.

- **Click right on an end to select that point.** A click right on the end of a line or an arc now selects the point on its own, not the whole piece, and lights it. A click a little way off the end still selects the line. This matches QUICKSURFACE.
- **The point's quick menu has Fix position.** Fix position holds that end where it is: Quick Scan puts a Fixed point there, joined to the end. The line that owns the point refuses a drag by its middle. Lines that meet it through another piece turn about it.
  - Click the point and choose Fix position again to release it. Deleting the Fix glyph also releases it, and the Fixed point goes too.
  - Where a line meets an arc, the menu also offers **Make Tangent**, as QUICKSURFACE's does.
- **Dashed guides while you drag an end.** A dashed guide shows when a dragged end can line up with something:
  - **On the run-on of a level or upright line:** the end snaps onto it within about 2 screen pixels, and that line is drawn dashed out to the end.
  - **Level or upright:** within about 3 pixels, the dragged line snaps level or upright about its other end, and it is drawn dashed.
  - **Neither one adds a relation.** QUICKSURFACE doesn't add one either.
  - **Unchanged:** the dashed line through the dragged line's starting position, and the dots where it crosses other lines, were already shown.
  - **Hold Ctrl** to switch both guides off.
- **One QUICKSURFACE behaviour not copied.** On the filleted hexagon, the top is Parallel to the bottom and has a width dimension. In QUICKSURFACE, dragging the top's left corner slides the whole top, but dragging its right corner doesn't move it at all. Quick Scan slides the whole top from either corner. A test now covers this.

No project format, setting or AI command changed. The Fixed point is an ordinary point piece, which projects could already hold.

## Quick Scan 1.3.83 | A sized arc or circle stays put when dragged by its body

QUICKSURFACE does not move an arc or circle whose radius or diameter is dimensioned when you drag it by its body: the press only selects it. Quick Scan now does the same. This was checked in QUICKSURFACE on a 3 mm fillet (five presses), an R 6.82 arc and a Ø 8.44 circle.

- **Pressed near one of its ends, a sized arc gives you that end.** QUICKSURFACE takes the point the arc shares with the next piece when the press lands within about 20 screen pixels of it. Quick Scan now does too, by the end of the line joined there. Dragging a fillet's end this way turns the side through the mouse, and the fillet follows, tangent to both sides.
- **This explains the open "dimensioned fillet centre" case.** The earlier QUICKSURFACE reading was such an end drag. Quick Scan now matches it to 0.1 mm: centre (886.8, 516.5) px against QUICKSURFACE's (886, 516). Before, Quick Scan moved the whole fillet, and its centre landed about 1.5 mm away.
- **Unsized arcs and circles drag as before.**

No project format, setting or AI command changed.

## Quick Scan 1.3.82 | A side next to a fillet shares the drag with the fillet

In QUICKSURFACE, dragging a side that is tangent to a fillet by its middle tilts the side slightly. The fillet then slides along the side beyond it a little less far than the mouse moved. Quick Scan now does the same. This was measured twice in QUICKSURFACE on the filleted hexagon, once grabbing the side at its middle and once grabbing it near the fillet:

| Grabbed | Corner slide, QUICKSURFACE | Corner slide, Quick Scan | Fillet slide, QUICKSURFACE | Fillet slide, Quick Scan |
|---|---|---|---|---|
| Middle | about 29 px | 30.9 px | 18.8 px | 20.5 px |
| Near the fillet | 55.4 px | 61.3 px | 40.0 px | 42.2 px |

- **The side's middle follows the mouse.** Wherever along the side you grab it, its middle moves square to the mouse, and its ends move as little as that allows. The corner slides along its neighbour, the fillet slides along the bottom, and the bottom stays where it is.
- **Before, the side moved square to itself.** The fillet then slid about 0.7 mm too far.
- **Other lines move as before.** A line with no fillet joined still moves square to itself. One with an end held still turns about that end.

QUICKSURFACE lags the mouse by about 7% during this drag. Quick Scan keeps up with the mouse, so its slides run slightly further.

No project format, setting or AI command changed.

## Quick Scan 1.3.81 | A line with its own end Fixed stays put when dragged by its middle

In QUICKSURFACE, Fix holds one line's own end point. That line cannot be dragged by its middle: pressing and dragging only selects it. Quick Scan now does the same. This was checked again in QUICKSURFACE on a lone line, an open V and a triangle, and it held in every case.

- **The line that owns the Fixed point stays.** In Quick Scan that is the line whose end is joined straight to a Fixed point. Pressing its middle selects it, nothing moves, and no message appears. Its free end can still be dragged: the line turns about the Fixed end to the mouse.
- **Lines joined at that point through another piece still move.** A hexagon side or a triangle side that meets the Fixed point at a corner turns about it. Before, every line touching a Fixed point turned.
- **Other lines in the same sketch drag as before.** In an open V with one tip Fixed, the other line moves square to itself, and the corner slides along the fixed line.

No project format, setting or AI command changed.

## Quick Scan 1.3.80 | Sketch drags follow QUICKSURFACE

Dragging, snapping and dimensioning in 2D Sketch now behave as they do in QUICKSURFACE. Each rule below was found by drawing the same sketch in QUICKSURFACE, dragging it there and measuring the result: 43 cases with lines, arcs, circles, fillets, relations and dimensions. Where QUICKSURFACE and SOLIDWORKS differ, Quick Scan now follows QUICKSURFACE.

- **A line dragged by one end turns about its other end.** The other end stays put, even when the mouse is then out of reach. Dragging an L's free end keeps the corner and swings the other leg whole. Dragging the corner keeps both free ends and moves the corner only as far as the square corner allows. Before, the move was shared between the corner and the far ends.
- **Lines whose direction is set slide instead.** A Horizontal or Vertical line, or one made Parallel or Perpendicular to one, is carried whole by its dragged end. A line with a length dimension follows the mouse straight in.
- **Dimensions across a closed profile carry their far point.** On a hexagon or a rectangle, dragging one dimensioned corner moves the other across with it. On an open chain or a lone line the far point stays, and the dimension stops the mouse in that direction.
- **A line dragged by its middle moves square to itself.** The lines joined to its ends keep their direction, so its ends slide along them, and a fillet at one end rides along with it. A fillet whose other side is Horizontal or Vertical stays level and slides along that side instead.
- **Arcs.** Dragging a free arc's end keeps its other end and the point it was drawn through. An arc with a radius dimension keeps its radius and opens no wider than a half circle. A fillet with a radius dimension, dragged by its body, moves whole with its rim under the mouse. A line end on an arc slides round it, and the arc keeps its centre and radius.
- **Fixed points say nothing.** Pressing and dragging a fixed point now does nothing, with no message, as in QUICKSURFACE.

Still different from QUICKSURFACE:

- a free line with one Fixed end, dragged by its middle (QUICKSURFACE does not move it);
- how far a fillet slides when the side tangent to it is dragged (about 0.7 mm);
- which way a dimensioned fillet's centre gives when it is dragged by its body.

No project format, setting or AI command changed.

## Quick Scan 1.3.78 | Extracted sketches drag like drawn ones

Lines and arcs made by Extract Primitives can now be dragged like drawn geometry, and two separate pieces can be joined end to end.

- **Extracted pieces move.** Before, every piece fitted to slice points counted as fully defined. Its ends could be selected but not moved, and any drag that touched a fitted neighbour was refused. Now only a Fix, a dimension, a relation or a datum holds a piece. A fitted piece still keeps to its scan data while the sketch is solved.
- **Joining two lines.** Drag one line's end onto another's: it snaps, and on release one coincident is added, nothing more.
- **Corners shared with a fillet.** Dragging a corner moves every piece joined there. A fillet arc at the corner changes its radius to follow, as in SOLIDWORKS. Before, it held its size against the drag.
- **Equal circles.** Dragging one circle's rim resizes both circles; their centres stay put. A circle whose size is set by a driving radius or diameter still does not move when its rim is dragged.
- **A drop the end cannot reach.** A line with a length and a held end, dropped on a point beyond its reach, keeps its length, and no relation is added.
- **Fully defined pieces say why.** Dragging one now shows "The line 1 is fully defined, so it cannot be dragged. Change or remove a dimension or relation on it to move it." Before, nothing happened and nothing was said.

These still need a SOLIDWORKS demonstration before they change:

- which end of a line made Equal to the dragged one moves;
- whether a fillet's centre dragged between two tangent lines turns the lines or changes the radius;
- whether extracted neighbours stay on their scan data when a free piece next to them is dragged.

No project format, setting or AI command changed.

## Quick Scan 1.3.77 | Sketch drags follow SOLIDWORKS

Dragging sketch geometry now behaves the way it does in SOLIDWORKS 2026. Each rule below was recorded by building the same sketch in SOLIDWORKS, dragging it there and reading back the result.

- **A drag no longer depends on the path the mouse took.** Each step is the smallest change from where the sketch stood when you pressed the button. Before, a drag that wandered and came back left the sketch somewhere different from a straight drag. A line with a length, dragged by one end, now leaves its other end where SOLIDWORKS puts it; before, it ended up to 2.5 mm away.
- **Circles resize from the rim.** Dragging a circle's rim anywhere, not only at a quadrant, keeps the centre and sets the radius to the mouse's distance from it. Before, a rim drag without a selection moved the whole circle. A circle with a driving diameter stays still when its rim is dragged, with no error message.
- **Arc ends keep the radius.** Dragging an arc's end keeps the other end and the radius, and the centre moves. Before, the arc was reshaped through three points and the radius changed. Dragging an arc along its body still bends it through the mouse with both ends fixed.
- **Tangent arcs and circles hold their size.** A line tangent at an arc's end, dragged by its far end, slides the joint round the arc, which keeps its centre and radius. A line end lying on a free circle, dragged off it, grows the circle about its centre instead of moving it.
- **A single free line dragged by its middle moves square to itself**, as it already did with snapping off.
- **The dragged point lands exactly where the mouse is**, as far as the relations allow. Relations still hold exactly when you let go.

These drags were also recorded in SOLIDWORKS and do not match it yet:

- a dragged line that is parallel, perpendicular or equal to another line;
- a line tangent to a circle it is not joined to;
- a line joined to a fixed line.

More SOLIDWORKS recordings are needed before these can be built without guessing.

No project format, setting or AI command changed.

## Quick Scan 1.3.76 | No more shader rebuilds while zooming, refitting or picking in CAD

Zooming with an element selected no longer stutters. The white outline around a selected element is rebuilt at each zoom step so it stays the same width on screen. Each rebuild threw away the outline's drawing program, and the graphics card had to compile it again at the very next step: two compiles per zoom step, a few milliseconds each. The same happened to a fitted shape's preview each time it refitted while you marked, to the grips on it, to the rims on a cylinder's ends, and to every element's shape whenever the list of elements changed. Old materials are now disposed a frame later, once their replacements have drawn, so the compiled program is reused. In the browser checks, a zoom with every kind of element selected went from 24 compiles to none, a preview refitted 8 times from 14 to none, the grips rebuilt 8 times from 16 to none, and 5 element edits from 25 to 1.

In the CAD workspace, hovering and picking faces, edges and corners no longer compiles anything after the first time. The highlight on a hovered or picked face used to take its drawing program with it whenever the cursor left the bodies, so the next hover compiled it again. The body preview did the same each time a pick was cleared. These now keep their materials: hovering the bodies again went from 3 compiles to none, and picking after clearing from 6 to none.

Nothing looks or works differently: the outlines, previews, grips and highlights are drawn as before. No project format, setting or AI command changed.

Two new browser checks, run in CI, count the compiles while zooming, refitting and rebuilding, and while hovering and picking in CAD.

## Quick Scan 1.3.75 | Faster CAD work, overlays that redraw only when the view moves, and leftover code removed

The CAD workspace no longer redraws the whole window for every change in it. Hovering a body, dragging a grip or moving a sketch point used to re-render the entire application on each step; now only the parts that show what changed are redrawn. In a test of 60 such changes, the time spent re-rendering fell from about 2 seconds to 25 milliseconds, and the view held 60 frames a second instead of about 22.

Measure's lines and figures, the clipping box's handles and the extrude grips' labels follow the view as it turns, as before, but they are now redrawn only when the view moves. Before, each was redrawn on every frame for as long as it was open, which kept the processor busy while nothing on screen changed. With Measure open and the view still, the work done for it each second drops to none.

The Image slot on the 2D Measure tab greys while a file is being read, as the other file slots always have. Before, its Open key stayed live because the flag it waited on was never set.

Code that nothing used any more has been removed: nine functions with no callers and the settings left behind by the support card, which was taken out earlier. Nothing you can see or use has changed with it, and no saved setting, project format or AI command is affected.

A new browser check, run in CI, confirms that Measure and the clipping box stay still while the view does and follow it when it turns.

## Quick Scan 1.3.74 | Unsaved work asked about, checkpoints that follow Save, and the last panel-only keys on the ribbon

Opening a scan over measurements that are not saved now asks first, as opening a project always has. Cancel leaves the scan and the work as they were. Opening another image asks the same way when the 2D image sheet has measurements that are not saved. Work that is saved, or a scan with nothing measured on it, opens without a question.

A local checkpoint no longer outlives the save that made it unnecessary. Once what is on screen is what was saved, the checkpoint is removed, so the next start does not offer saved work as if it had been lost. A checkpoint you restore is removed once the restore has gone through. After an update, checkpoints left by the previous version come across with its preferences, so work that was not saved when the installer closed Quick Scan is offered in the new version.

A project that fails part-way through opening, after it has begun to replace the session, now puts the session back as it was: the scan, the measurements, the project name and whether it was saved. The error line says what failed and the status line says the previous session is back. Before, the old work was gone and the new project was only half there.

Exports from a project opened from a file are named after that file: check-elements.scanruler exports check-elements-elements.step. Before, they were named after the scan inside it. A name typed in the title bar still comes first, and the title bar's tooltip says which name exports will use.

The Align menu has Move / rotate by numbers, which opens the box for moving and rotating the scan by typed amounts. The agent can do the same with the new align.manual command. Restore marking and Forget marking sit beside Extract primitives on the Main and Construct tabs: they bring back, or let go of, the area marked in a box that was closed before Create. CAD › Create ends with Extract, Hole and Cut by plane. All of these were in a panel only before.

Extract primitives, the Construct keys and the Align menu are no longer greyed by the empty box that Create leaves open for the next element. Pressing one of them puts that box down and starts the new tool. Before, the Construct keys did nothing while it was open. A box you have started filling in still has to be finished or cancelled first.

A GD&T tolerance read on an element that Auto Constrain held now says so. A pin extracted near a shaft is held on the shaft's axis, so its coaxiality reads 0 by construction. The tolerance box, its row, the copied summary, the agent's reading and the pin on the part warn that the fit was held and say to untick Auto Constrain and extract the feature again to measure it as found. The status line after Create says what the element was held to.

Dimensions and GD&T tolerances are listed in the Objects tree, in their own groups after Sections. A row's eye shows or hides it. Clicking a row selects it and lights the elements it is measured between. Double-clicking opens it for editing. Delete removes it, as one undo step. While a Dimension or Tolerance box is open, clicking an element's row in the tree puts that element into the box, as a click on it in the view does. Deleting an element now names the dimensions that go with it.

Two more browser checks run in CI: the ribbon keys and Objects tree rows above, and the unsaved-work prompt with the failed-open rollback. The recovery, GD&T and export checks cover the cleared checkpoints, the Auto Constrain warning and the export names.

## Quick Scan 1.3.73 | Circle, Torus and Reset alignment on the ribbon

Circle and Torus are on the Construct tab, at the end of the Primitives group, and in the Main tab's Construct menu. Circle fits a circle through points picked around a hole rim or a boss edge; its box also offers the circle where a plane crosses a cylinder or a sphere, and a circle typed in from coordinates. Torus fits a torus to a round on the scan, such as a fillet, a bend or an O-ring seat. Before, their only keys were in the Primitives & measurement panel, which closes whenever Extract primitives does. Extract primitives keeps the same five shapes as QUICKSURFACE.

The Align menu has Reset alignment, which puts the part back in the coordinates the scanner delivered it in. Elements and dimensions move with it. It is greyed until the part has been aligned or moved. Before, its only key was in the panel too.

Circle, Torus and the Export arrow's items are no longer greyed by the empty box that Create leaves open for the next element. Pressing Circle again starts a new circle, as the panel's keys do. A box you have started filling in, or an element being edited, still has to be finished or cancelled first.

Three more browser checks run in CI: the torus fitted to a generated fillet ring, the circle (typed in, picked, exported as STEP, and used to limit a deviation map), and alignment through to its reset.

## Quick Scan 1.3.72 | Export the fitted elements and the point cloud from the ribbon and the menu

The Export key on the ribbon has a drop-down arrow beside it. It offers the fitted elements as a STEP file, as solids and faces or as construction surfaces, and the scan as a point cloud, as PLY or XYZ text. Before, these were keys in the Primitives & measurement panel only, which closes whenever Extract primitives does. The Export key itself still exports the CAD model. The element keys are greyed, with the reason in their tooltip, until there is something to write: a fitted element, something measured on a section in 2D Measure, or, as solids, a section's extruded shadow.

The app menu has Export Elements and Export Point Cloud under Export Model. Each writes the form chosen last, on the ribbon or in the panel, and names it, for example "Export Elements (solids)". Export Model's tooltip no longer says it writes the fitted geometry: it writes the CAD model.

A project opened from a file is named by that file in the title bar and the browser tab, rather than "Untitled project". After Save As, it goes by the new file. A name you type in the title bar still takes precedence.

The status bar counts GD&T tolerances apart from dimensions: "DIM 1 · GD&T 2". Before, a tolerance was counted as a dimension.

## Quick Scan 1.3.71 | Make and edit dimensions and GD&T tolerances from the ribbon

Analysis → Inspection now has Dimension and Tolerance keys, beside Section. Dimension opens the box for a distance, angle or diameter between fitted elements or sections. Tolerance opens the GD&T box: flatness, cylindricity, parallelism, coaxiality and the rest. Before, the only keys were New dimension and New tolerance in the Primitives & measurement panel. That panel closes whenever Extract primitives does and comes back only through a small chip at the edge of the view, so the keys were easy to miss. The keys are greyed, with the reason in their tooltip, until something is fitted. A section is enough for a dimension. A tolerance needs a fitted element.

A finished dimension or tolerance can be edited from the Dimension or Tolerance box. Its row there has an Edit key, which used to stay greyed while the empty box for the next one was open, so the rows in front of you could not be edited. For the same reason, Dimension and Tolerance are no longer greyed by that empty box: you can go from a flatness straight to a diameter. A box you have started filling in still has to be finished or cancelled first.

The GD&T box shows its own title, "GD&T tolerance", and is no longer hidden in the tool panel. Clicking the Analysis tab while a dimension box is open shows Compare under its own name, not under "Dimension".

Four more browser checks run in CI: the ball-bar smoke test, editing elements and dimensions, saving and reopening a project, and the GD&T check on a stepped shaft and a noisy box.

## Quick Scan 1.3.70 | Save keeps an open sketch, extrude or plane

Lines drawn in a sketch that is still open now go into the project when you save. Before, Save wrote only finished work, so a sketch you had not closed with OK was missing when the project was opened again, with no warning. The sketch now goes into the file as it stands, stays open so you can keep drawing, and the title bar reads "No unsaved changes". The same goes for an Extrude or Revolve box left open with its preview showing: the extrude or revolve is saved and builds its body when the project is opened.

Other boxes left open when you save are now named in a question rather than left out without a word. A plane typed into the Plane box but not yet OK'd, a section being placed, or a fillet or surface box all count. OK finishes them the way their own OK key does and then saves; Cancel saves nothing, so you can finish them yourself. A box that cannot be finished from there, such as an alignment in progress, is listed, and the rest is saved.

A box finished this way gets its row in History and an undo step, as if you had pressed its OK yourself.

The checkpoint kept against a crash includes an open sketch, extrude or revolve too.

## Quick Scan 1.3.69 | Clicks go where they land, and Wall thickness stays open

A click on the part now always goes to what is under it. Before, a quick click, or a pen or touch tap, could start a drag of whatever grip had last been under the pointer elsewhere. While a section was being made, a click on the part across the view tilted the plane by its ring instead of moving the plane to the spot clicked.

Clicking the Analysis tab while Wall thickness or 2D Measure is open keeps that tool open, including when you come back from the Settings tab. Before, it switched to the Compare map and the thickness map was gone. The tab's Compare key still opens the Compare map.

Five more browser checks run in CI: making sections and building on them, dimensioning to a section, the SpaceMouse, and Wall thickness. They use generated test parts when the original scans are not at hand: a pair of balls 148.64 mm apart, and a hollow box with 2 mm walls.

## Quick Scan 1.3.68 | Make a section from the ribbon again, and place 2D notes where you click

Analysis → Inspection has a Section key. It opens the Cross section box, where a cut or a shadow of the scan is kept as a section for 2D Measure, DXF and STEP. Since the ribbon redesign, the desktop layout had no way to open this box, and only an AI app could make a section.

A text note in 2D Measure now starts exactly where you click. Before, it began 34 px to the right of and 17 px above that spot, and a long note was cut off. A style meant for the AI note pins was reaching it.

The note under Trim's Tolerance now says where the number comes from: 0.5 % of the scan's longest side. It used to say "three times the median σ of the fitted surfaces", which is the rule only without a scan.

Five browser checks that had fallen behind the current layout pass again and now run in CI: Create Sketch's controls, 2D Measure, splines, section shadows and the reverse-engineering sample. Five more now reach their tools through the ribbon, but they need test scans that are not on the test machine and were not run.

## Quick Scan 1.3.67 | Drag the stacked-section arrows again

With Stacked sections on in Create Sketch, the arrows on the box's lower and upper planes and the sketch plane's own green arrow follow the mouse for the whole drag again. Since 1.3.64 they moved one step and stopped. The green arrow snaps onto the middle section again.

This release includes everything in 1.3.66: more QuickSurface projects open, every QuickSurface Fit Surface comes across, and bodies show on the tab a project was saved on.

## Quick Scan 1.3.66 | Open more QuickSurface projects and check save, reopen and export

QuickSurface sketches with arcs now open, with their tangent, radius and coincident relations. Before, these sketches were refused, and they made up over a third of native sketches. Every QuickSurface Fit Surface now opens too: those that other objects were built on, and those saved with other fitting settings or a point grid. Of the 2,669 QuickSurface projects on the test machine, 1,633 open with nothing left out, up from 1,301. A project saved with CAD bodies and no scan now says so plainly.

A project saved while the Main or Elements tab was open now shows its bodies straight away, not only once the CAD tab is opened. Clicking a face of a surface body offers only the commands that work on a surface, not Shell, Delete faces or Hole, which needed a solid. The STEP export check the AI tools use no longer reports a correct file as failed when a combined body has a round hole split at export.

A body imported from a STEP file without part names is called Solid 1, not "Open CASCADE STEP translator". The CAD Mirror buttons no longer show the scan Mirror's tooltip. Garbled dashes and symbols in some messages are fixed.

Real projects were opened, exported to STEP, saved, reopened and saved again in the app. Every feature, body, element, panel row and file member came back as saved.

## Quick Scan 1.3.65 | Preserve Auto Fillet radii

Use the continuous profile for nearly circular sections and refine the arc on its own for visibly noncircular corners. The measured plate matches in both section directions, and the elliptical corner keeps its reference radius.

## Quick Scan 1.3.64 | Preserve established Refined fits

Limit the sparse Refined Surface correction to selections with fewer than eight samples per control point. Denser selections retain their existing smoothing.

## Quick Scan 1.3.63 | Construction picks and surface fitting

Restore point replacement in construction fields, fit Auto Fillet to the measured arc, and preserve shallow curvature in sparse Refined Surface selections.

## Quick Scan 1.3.62 | Extend Surface viewport controls

Drag the yellow arrow on the selected edge to set the offset and preview on release. Selected edges remains the default scope. Whole boundary applies one offset around the sheet. Extend Surface takes over the shared tool inspector while its controls are open.

## Quick Scan 1.3.61 | Extend Surface edge picking

Pick one or more edges in the viewport, enter an offset, then Apply to preview and OK to create the surface. Create & Stay continues on the new surface. The command has a dedicated surface-extension icon and uses the shared Quick Scan tool styling. A coarser grid can recover some curved extensions when the default interpolated surface fails its area check.

## Quick Scan 1.3.59 | Extend Surface

Extend Surface starts on the selected sheet. One Undo removes the extension and restores the input sheet’s visibility. Sheets with holes are rejected so the extension cannot seal a hole in the original surface.

## Quick Scan 1.3.58 | Automatic Trim at tight scan tolerances

When a secondary intersection crosses a primary cut, split its faces in sequence and resolve the measured overlap on a finer mesh. Keep the original boundary when all pieces of that face survive.

## Quick Scan 1.3.57 | Automatic Trim on Refined surfaces

New automatic trims preserve the original fitted boundary where an off-scan intersection added an extra vertex. Separate open intersection paths supported by the scan now leave an empty automatic result. Manual piece selection remains available. Existing saved Trim features retain their recorded behavior.

## Quick Scan 1.3.56 | Refined surface boundaries

The 5 × 5 Refined fit updates both surface coordinates using local curvature. On curved regions it continues refining when the first patch tilts away from the selection plane. A measured cylindrical wall can extend along its axis while its radial deviation stays bounded. This also applies when the expansion differs from the default 40%.

## Quick Scan 1.3.18 | Objects and History reachable behind the last tool dialogs

Pipe, Extend Surface and Edit Scan's Mirror, Scale, Reduce Noise and Polygon Reduction no longer dim the window and block the Objects and History panels. With any of them open, rows can be selected, shown, hidden and recoloured as in every other tool, and Edit and Delete are held with the dialog named.

## Quick Scan 1.3.17 | Objects and History stay live inside every tool

The Objects and History panels no longer lock while a tool is open. Inside Extract Primitives, Align by Coordinate System, 2D Sketch, Fit Surface, New Freeform, Auto Freeform, Extrude, Revolve, Trim, Fillet and the other tools, rows can be selected, shown, hidden, isolated, recoloured and renamed, and their right-click menus open. Edit, Delete and the other commands that would change what the open tool is built on are greyed, and say which tool to finish first. A row selected in either panel is outlined in the view.

A new Reference Planes row under Coordinate System shows or hides the XY, XZ and YZ planes, together or one at a time. No tool turns them on: Align by Coordinate System previews the new axes alone unless the planes are ticked. The planes take no clicks, shown or hidden, and their setting is saved with the project.

## Quick Scan 1.3.16 | Revolve angle kept as typed

The Revolve panel keeps the angle exactly as typed; it used to round to a tenth of a degree. A negative angle, or the new Reverse direction key, turns a plain revolve the other way from the sketch. The AI command takes the same choice as `reversed`.

## Quick Scan 1.3.15 | Auto Freeform preview over the scan

In Auto Freeform's shaded preview the scan standing in front of the fitted skin is drawn through a fine checkerboard, as QUICKSURFACE draws it, so the skin stays readable under it. Where the skin stands proud it is solid.

## Quick Scan 1.3.14 | Scan against the surfaces modelled on it

The scan and every surface built on it are drawn solid, each showing where it stands proud of the other, as QUICKSURFACE draws them. The crossing is judged against the surface itself and no longer against the flat facets it is drawn in, so the pattern stays the same from every angle and at every zoom. The scan no longer turns see-through when a body is made; Transparent remains in the Scan key's menu. This applies to Extract Primitives, Fit Surface, New Freeform, Auto Freeform, Extrude, Revolve and every committed body.

## Quick Scan 1.2.98 | Preserve closed scan topology during Auto Freeform

Auto Freeform validates the decimated working mesh of a closed scan. It can keep a finer mesh when simplification pinches a neck or changes its Euler characteristic. Preview and the AI command report the outcome.

## Quick Scan 1.2.97 | Committed Auto Freeform surface over the scan

A newly committed Auto Freeform has a neutral CAD finish. The scan shows where it protrudes through the fitted skin. The body color and scan transparency controls remain available.

## Quick Scan 1.2.96 | Auto Freeform import order and measured openings

Auto Freeform uses source triangle order when available, including for painted selections. Concave scan apertures can now be retained when the original centre falls outside the rim. The local agent receives the same preview fault counts shown in the dialog.

## Quick Scan 1.2.95 | Auto Freeform overlay and direct STEP export

The input mesh remains visible beneath the fitted surface and its deviation map. Export Model is available on the Freeform ribbon as soon as the CAD body is built.

## Quick Scan 1.2.94 | Auto Freeform scan coverage and surface inspection

Auto Freeform checks both directions of fit before accepting an alternate coarse layout. Feature density accounts for the length of open rims and integrated curvature. Shaded and deviation previews share a depth-tested grid over the input scan. Preview statistics report unsupported samples and mesh faults.

## Quick Scan 1.2.93 | Auto Freeform symmetry, open scans and quad targets

Mirrored cages are checked against the original closed mesh. Densely perforated open scans can retry at a finer field resolution when the scan coverage improves. Feature Details follows the measured response across Low, Medium, Fine and Custom targets. The shaded preview uses the reference teal with the existing dark workspace and signed deviation colors.

## Quick Scan 1.2.92 | Auto Freeform ring closure and feature density

Coarse toroidal scans can retry at finer resolution to preserve the opening. Feature aligned allocates extra quads according to measured bends in the scan. The CAD conversion matches the transverse tangents of neighboring smooth patches while retaining their shared boundary and intentional creases.

## Quick Scan 1.2.91 | Auto Freeform fitting, deviation and CAD continuity

Basic and Feature aligned rebuild the working mesh when coarse sampling loses closed topology. The viewport reports higher resolution when it is needed. Adaptive default CAD sampling allows the 11,529-quad Highest Lego preview to commit to a body. Both modes retain the dark theme, signed deviation and AI controls.

## Quick Scan 1.2.90 | Auto Freeform seams and scan coverage

Existing Basic and Feature aligned cages now convert their regular subdivision spans using their own cubic parameters. Closed mesh retries account for topology and missing coverage. The signed, live deviation controls and dark AI workspace were exercised in the Windows application.

## Quick Scan 1.2.89 | Auto Freeform deviation visibility

The viewport deviation control isolates the fitted surface. Both modes report scan-to-surface coverage.

## Quick Scan 1.2.88 | Auto Freeform fitting

Preserve open boundaries, fit accurately at large coordinates and show signed deviation on the evaluated quad grid.

## Quick Scan 1.2.83 | Split preview and confirmation

A background CAD rebuild can update the cutter list while a mesh preview is running. Split now retains the selected cutter's preview across unrelated list updates. OK and Close follow the shared document's busy state.

## Quick Scan 1.2.82 | Split mesh and scoped alignment

Edit Scan can preview and commit a mesh partition, Cut or Combine. Prepare Scan has independent imported CAD and feature scope controls. Open CAD sheets are available when editing a newly reopened project.

## Quick Scan 1.2.80 | Hole and boundary editing

Edit Scan and Prepare Scan now support semi-hole strokes, guided bridging, hole repair from the viewport, pinned boundary smoothing, seam welding and saved 3D boundary curves. Both entry points use the shared theme.

## Quick Scan 1.2.79 | Stable scan workspace and shared theme

Opening Edit Scan and Prepare Scan keeps the normal ribbon height and Objects pane width. The command windows use the standalone Extract Primitives theme. The AI ribbon, settings, notes, Rebuild with AI and local MCP workflows are included.

## Quick Scan 1.2.77 | Dark scan tools and AI

Edit Scan, Prepare Scan and the Magic Wand menu honor the display theme. The AI ribbon, connection settings, notes and Rebuild with AI wizard remain available. The local MCP integration test paired an isolated client, measured a part, exported geometry and reopened the saved project.

## Quick Scan 1.2.76 | Edit Scan and Prepare Scan

Edit Scan and the four Prepare Scan steps use the QUICKSURFACE panel dimensions, button rows, diagnostic windows and wand menu placement. Cut & Create and Copy & Create save independent mesh objects in the project. Version 1.2.75 can also reopen selections written by the intermediate 1.2.73 and 1.2.74 builds.

## 1.2.34 - Shared Edit Sketch snap settings

Make Coincident, Dimension, Select Other and geometry measurements in Edit Sketch follow the same snap settings. Disabled centers and curves are excluded from coincident picks.

## 1.2.33 - Dimension uses Edit Sketch snaps

Dimension follows the active Edit Sketch snap switches, including All. Changing a switch in either tool updates the other.

## 1.2.32 — Edit Sketch

- Dimension picks enabled endpoints, centers, midpoints and quadrants throughout the eight-pixel pick radius. The floating editor leaves the snap switches accessible.
- Dragging a shared sketch vertex or fitted center updates its connected geometry and dependent dimensions. A selected circle can be resized from a quadrant.
- Large constrained sketches use a faster redundancy check when drawing, undoing, redoing and reopening.
- Rectangle accepts the first corner over a dimension label. Tangent Arc can start on the open sheet. Three-point arcs retain the through-point defined by the third click.
- Trim supports a red drag trail, crossed-span removal and isolated-piece deletion in one undo step. Coincident, Slot and Hexagon use revised sketch graphics.

## 1.2.31 — Auto Freeform rebuilt

Auto Freeform has a new engine and QUICKSURFACE's full dialog. On the lego test scan (268,000 triangles) at Medium, Preview takes about 3 seconds where it took 74, and OK about 16 seconds where it took 164; the window stays responsive throughout.

- **New quad layout.** The quads now follow the shape of the part (a field-aligned layout, ported from the open-source Instant Meshes, which QUICKSURFACE's Basic algorithm also uses). Counts, open or closed result and the share of irregular points match QUICKSURFACE's Basic on the test scans. An open scan now gives an open surface whose edge follows the scan's edge; before, every result was closed.
- **New fit.** The cage is solved so that its surface lies on the scan. On lego the surface is 0.03 mm RMS from the scan with over 90 % of it within 0.05 mm.
- **The dialog matches QUICKSURFACE's.** Algorithm (Basic, Feature aligned), Extract from selected triangles only, Target Quads Count, Feature Details, Symmetry, Improve holes' boundaries, Draw guide curves on the mesh with Remove Last Curve and Clear all curves, Preview, Clear Result, Actual number of quads, Surface Display, help, OK and Cancel. Basic hides the feature controls, as there. The ribbon icon has its small "A".
- **Feature aligned** gives the part's features more quads than the target, by Feature Details (Low, Balanced, Higher, Highest), at QUICKSURFACE's own counts.
- **Symmetry** lays out one half and mirrors it, so the result is exactly symmetric with points on the plane.
- **Guide curves.** Tick the box, click points on the mesh, and double-click or right-click to finish a curve. The quads' edges are steered along it.
- **Extract from selected triangles only** covers just the part of the scan you have painted.
- **Improve holes' boundaries** closes small holes and evens ragged edges before the layout.
- **Progress and Stop.** A bar names the stage (preparing, laying out, fitting, refining, measuring). Stop ends the run at once.
- **Result numbers.** After Preview the dialog shows RMS and maximum deviation, the share within tolerance, the irregular points, whether the surface is open or closed, and the time taken.
- **More ▸ Refine to tolerance** (not in QUICKSURFACE) adds rows of quads where the surface is still further from the scan than the tolerance you give, up to twice the quads.
- **More ▸ Hard edge angle** sets how sharp a scan edge must be for the layout to keep it sharp (40° by default).
- **Fewer CAD faces.** OK makes the body from the fitted surface itself. Lego at Medium becomes 295 faces where it was about 1,950; the closed basic_part becomes about 230–280 faces where a cage of that size was one face a quad.
- Scans whose file repeats vertices along a seam are joined first, and crumbs beside the part (pieces under 2 % of the largest) are left out.
- For agents: `reverse.freeform.auto` takes `algorithm`, `details`, `improveHoles`, `guides`, `selectedOnly`, `refineTolerance`, `hardEdgeAngle` and `resnap`, and answers with the fit's deviation and the time of each stage. `reverse.freeform.create` takes `fitToScan`.

Known limits: Feature aligned has about 2–3 % irregular points on the test part where QUICKSURFACE has 1.2 % (its Feature aligned engine is proprietary). QUICKSURFACE's own Basic cage fits the test part a little closer (0.14 mm RMS against 0.16–0.18). Refine to tolerance works on the whole surface for symmetric results (it lays the surface out again, finer) rather than adding rows locally.

## 1.2.30 — Geometry, selection and Measure

- Polygon checks each side before adding geometry. Three-point Rectangle keeps the angle defined by snapped points. When a side is too short, the sketch keeps the preceding clicks so you can retry. Rectangle and Polygon show their drawing methods in the sketch panel.
- Numbered sketch marks let close drawing clicks reach their targets. Spline pins still support dragging and click-to-finish. A tangent arc must have a usable radius.

- Show a reference sketch or solid from Objects or History while a new sketch stays open. In Automatic Measure, selecting the source row distinguishes points from different objects that overlap on screen. A CAD center takes precedence over a coincident sketch origin.
- Midpoints and centers on a sketch viewed edge-on can be measured in their original 3D location. Snapping a new line places its endpoints on the active plane, including when the source sketch is tilted.
- A near-horizontal or near-vertical line drawn to a previous sketch keeps the exact reference positions. Automatic axis inference still applies to freehand lines. Angled references use a screen-pixel hit radius in Measure.

- Extraction confirmation and Escape use the command's own cleanup and close lifecycle. Middle-click cannot commit behind its close question.
- Undo/Redo inspect the saved geometry instead of reporting a solved copy; geometry remains byte-for-byte unchanged.
- Destructive-edit protection continues to run after the 40-step undo buffer fills.
- The local desktop build passed the four captured Auto Fillet radius replays, 3,000 constraint workflows and 240 mouse workflows. The project audit record contains the measurements and remaining coverage limits.

- Distance form changes reject negative/non-finite typed values; driven dimensions reject typed form edits while still allowing read-only display form changes.

- Correct physical rim-gap equations for negative intermediate radii; inspect retained reference-held geometry without solving a different copy; reach a uniquely identified painted corner independently of brush width.

- Auto Fillet follows the painted crossing and reads the radius of a verified circular stretch in the scan. It keeps tangency to the fitted sides and reports when their position makes the finished arc miss tolerance.
- Sketch drags preserve fully constrained geometry and prevent collapsing previews. Releasing an impossible move restores the sketch and its undo and redo history.
- Conflicting relation and dimension edits explain the conflict in the inspector. A refused dimension displays its retained value. Repeated relation picks preserve the existing relation.
- Coincident respects explicitly picked line midpoints and circle quadrants. Body clicks away from point markers retain collinearity behavior; actual midpoint/glyph mouse regressions pass.
- Open Measure directly from a sketch and reveal previous sketches from Objects or History. Click their midpoints and centers to measure between planes. Drawing a new line snaps its endpoints to those references projected onto the active plane.
- Automatic Measure reads CAD vertices, midpoints, circular centers and quadrants, edge lengths, round sizes and face areas. It measures supported edge and plane pairs in model coordinates, and accepts mixed sketch, solid and scan point picks. Overlapping edges prefer the nearer depth when they occupy the same pixel.

## 1.2.29 — Auto Fillet works when you paint over the corner point

The user found Auto Fillet worked about three times in four, where QUICKSURFACE works every time. A new test paints corners the way a person does: lines brushed with Fit Line on five scans, then the corner point painted four ways (a stroke through it, a dab, a stroke across the round, a scribble). On 1.2.28's code it failed 546 of 889 tries; now it fails 2.

- **Painting over the corner point is enough.** Lines and arcs fitted to a scan stop where its round begins, short of the point where they would meet. A sweep on that point that did not also reach both pieces was refused ("Sweep across the two pieces that meet at the corner"). Now the lines and arcs whose carriers cross under the paint are found, up to 200 brush widths (1,400 px) from their ends, and are highlighted while the button is held. This applies to Corner Trim, Auto Fillet and Fixed Size Fillet.
- **No Accept step.** A round the scan supports only weakly was kept waiting for Accept. Now it is made at once, as QUICKSURFACE makes it, and the panel says what to check.
- **A side that bows is not taken for noise.** The sharp-corner test read the noise as the spread of the side's offsets from its line. A gentle bow inflated that, and a real round (R 5 on a 49° corner) was joined sharp. The noise is now read from point to point.
- **No "does not run continuously … Use Fixed Size Fillet".** Where the section runs no clean step from one line to the other (a small round, a line brushed into the round, a broken section), the round is read from the section round the corner point, and the panel says so.
- **The painted end of an arc moves.** Where one end of a curve piece is painted and the other is not, that end moves.
- **Pieces the paint touches come first.** A piece reached only through its corner point is used only when the touched pieces make no corner.
- **No sub-micron arcs.** A round under 0.001 mm is read as sharp, and the lines are joined. This covers a sharp corner on a mesh section, and lines brushed into the round that cross on the scan.
- **On a nearly folded-back corner, the round is kept.** There the point-to-point noise reading jumps between the two sides, so it is capped at the old spread.
- Tests: `reSketchFuzzModify` caught the last three (30 of 2,000 workflows failed before them, 0 now); `reAutoFilletUser` (five scans and 200 built line–arc and arc–arc corners, the corner point painted four ways, every result checked for carriers, tangency, Undo and a later solve); `e2e-sketch-autofillet-dab` (a 4 px dab on each corner point of the measured plate reads QUICKSURFACE's R 5.004061 and R 4.565252).

## 1.2.28 — Right-drag pans without opening a menu on Linux and macOS browsers, and CI's GUI checks fit

A second fix found by GitHub's CI while publishing. 1.2.27 passed its unit tests there but was held for these.

- **A right-drag no longer opens a menu in Linux and macOS browsers.** Windows sends the right-click menu event when the button comes up. Linux and macOS send it when the button goes down, before any drag, so the 4 px "a right-drag is a pan" rule never saw the movement. Both the sketch's right-click menu and the 3D stage's menu opened at the start of every right-drag pan in the web version on those systems. Now, when the event comes with the button still held, the menu waits for the release and opens only if the pointer stayed within 4 px. On Windows nothing changes.
- **CI:**
  - The CI job's time limit goes from 30 to 120 minutes. The browser checks added since 1.2.3 did not fit.
  - `e2e-closed-panel` no longer counts the refused connection to the agent bridge (127.0.0.1:7317), which no test runs there, as a console error. Every other console error still fails it.
- Tests: `e2e-sketch-piece-menu` replays the press-time order with synthetic events, for the sketch menu and for the stage menu (a drawing tool in hand). A drag between press and release opens neither; a release in place opens each. On 1.2.27's code both drag checks fail.

## 1.2.27 — A fillet between arcs refuses a radius far too big for the corner

A fix found by GitHub's CI while 1.2.26 was being published. The release was held until it was fixed.

- **A huge fillet radius between arcs is refused.** Typing 1,000,000 mm into the radius of a fillet between two arcs (or an arc and a line) was accepted. Between curves almost any radius still touches both pieces: the round becomes a near-straight bridge that cuts both arcs far back. Corner Trim now refuses a round larger than ten times the longer of the two pieces. It says "That radius does not fit on these pieces. Enter a smaller radius." and changes nothing. Between two lines nothing changes: there the round must already lie on both lines.
- Found by the random 2D Sketch modify workflows (`reSketchFuzzModify`, workflow 2608, a fillet between brushed arcs). CI reached that workflow; the local runs had stopped after 2,000 completed workflows without reaching it. Workflows 0 to 3199, the whole range CI reached, now pass locally.
- Core, plugin-owned: `curveRound` in `core/curveFillet.ts` refuses r above `MAX_ROUND_PER_LENGTH` (10) × the longer piece. This covers the swept Fixed Size Fillet, Auto Fillet's read radius and the radius edit, which all go through it.
- Tests: a new case in reCurveFillet rebuilds workflow 2608's sharp corner. It passes the original R 1.234 round and refuses 1e6 mm and anything over the ceiling. On 1.2.26's code it fails: a 1,000,000 mm round was made.

## 1.2.26 — Sketch right-click menu: circle and arc commands, Select other where things overlap, and relations of the selected only

Three items the brief left open in its Part 8 (constraint interface) and test C16, all following the user's first report about concentric circles.

- **A right-click menu on circles and arcs.** With the arrow, a relation or the Dimension tool in hand, a right click on a circle's or an arc's rim opens its menu:
  - **Select centrepoint:** picks the centre for Coincident (or for the Dimension tool, when that is in hand). Then click what it meets.
  - **Concentric with…** and **Equal radius with…:** the relation is armed with this circle already picked. Click the other circle.
  - **Fix / Unfix.**
  - **Dimension diameter** and **Dimension radius:** the dimension is in hand, to put down with a click. Greyed when the circle already has a size dimension; the tooltip says so.
  - **View relations:** selects the circle and lists only its relations and dimensions.
  - Each command is enabled only when it can act. Concentric and Equal are greyed when there is no other circle or arc.
- **Select other.** Where several things lie on top of each other under the cursor, the right-click menu lists them all, for example the two circles of a concentric pair at their one centre, or both centres with Coincident in hand. The one a plain click takes is listed first, marked "(nearest)". Choosing another is that click, taking the chosen thing. This is the brief's selection cycling for overlapping centres (test C16).
- **Selected only.** A tick box above the sketch's relations and dimensions lists only those of the selected pieces. With nothing selected it says so.
- The menu opens only over the sketch and only with a tool that picks. With a drawing tool in hand, or away from the sketch, the view's own menu opens as before. A right-drag still pans. A spline keeps its own menu.
- Core, plugin-owned: the click takes an optional `prefer` pick (`SnapContext.prefer`). The arrow, the relations and the Dimension tool take it instead of the nearest. The list comes from the new `core/pickOther.ts`.
- Tests:
  - new unit file rePickOther, 16 cases: what is offered at a shared centre for the arrow, Coincident and the Dimension tool; the nearest first; a lone piece; the labels; the click taking the chosen piece or centre; which tools open the menu; the circle menu's order, greying, Concentric with…, Equal radius with…, Select centrepoint, Dimension radius, Fix and View relations;
  - new GUI script e2e-sketch-piece-menu, 26 checks by mouse and keyboard.
- Not done:
  - right-click menus on lines and on relation rows (Part 8.8's constraint menu);
  - a separate Constraint Manager with filters and search (Part 8.9);
  - checks in the installed app.

## 1.2.25 — Sketch dimensions: driven (reference) dimensions, and an arc given by its length

Two items the brief left open in its Parts 6–7 (Smart Dimension), and a small fix found while testing them.

- **Driven dimensions.** Each dimension row in the sketch panel has a **Driving / Driven** key.
  - A driven dimension is a reference: it holds nothing and reads what the rest of the sketch makes. It is updated after every solve.
  - It is written in brackets on the sheet and in its row: (25), (R 5), (⌒ 20), (30°). Its number is drawn lighter and in italics.
  - Its row has no field to type in. Typing a value into a driven dimension by other means is refused with a message.
  - Pressed again, the dimension drives once more, at the value it last read, so nothing moves.
  - Making a dimension driven lets go of its expression. Ctrl+Z puts it back as it was.
- **"Make driven" for a dimension that fights the others.** A dimension that overdefines the sketch stays and turns yellow, as in QUICKSURFACE. Its row now also offers **Make driven**, which keeps it as a reference and lets the sketch solve. The overdefined hint mentions this.
- **Arc length.** An arc's radius or diameter row has a form list: **Radius, Diameter, Arc length**.
  - Arc length is the length round the rim from end to end (radius × sweep). It is written with ⌒ and drawn as an arc outside the arc, about its centre.
  - Changing the form keeps the arc as it is. The new dimension takes the value the arc has.
  - Typed, it sets the arc's length. It may also be driven.
  - A circle keeps its R/Ø key: it has no ends, so no arc length.
- A dimension row keeps its name whole. With an arc's form list beside it, the row wraps instead of cutting the name to its symbol.
- MCP and agent input: a dimension may carry `driven: true` (not with an expression), and `arcLength` is a new dimension kind on one arc.
- Tests:
  - new unit file reDrivenDimension, 13 cases: the solver holds nothing for a driven dimension, a fighting dimension made driven, no redundancy added; arc length read, driven and driving; its text and its drawing; reading every kind; the store's form change, refusal on a circle, driven with undo, and driving again;
  - new GUI script e2e-sketch-driven, 29 checks by mouse and keyboard.
- Not done:
  - placing an arc length directly with the Dimension tool's clicks (it is chosen in the row);
  - an arc-length letter while typing on the sheet (R and Ø only);
  - if the solver swaps an arc's ends, a driven dimension on those ends is not swapped with them;
  - checks in the installed app.

## 1.2.24 — Measure on sketches: Smart Dimension's pick switches, no scan needed, a preview before the click

Three items 1.2.23 left open in the brief's Part 14, and one found while testing them.

- **The snap bar shows the Pick switches during the Sketch way.** While Analysis > Measure > Sketch is chosen, the bar at the bottom of the view shows the same switches as Smart Dimension (End, Mid, Centre, Quad, Curve, All) instead of the mesh's Vertex and Surface. Measure picks by them: with Quad off, a click on a quadrant square takes the circle, as Smart Dimension would. The quadrant and middle squares are drawn on the sketch while the Sketch way is chosen. The mesh's ways keep their own switches.
- **Measure works without a scan.** With a sketch shown and no scan open, Analysis > Measure can be pressed. The dialog opens on the Sketch way, and the three mesh ways are greyed with a tooltip saying a scan is needed. With neither a scan nor a sketch, Measure stays greyed.
- **A preview before the click.** In the Sketch way, the piece or closed loop under the cursor is outlined in light blue, and its main figure is boxed beside it (R 3.0000 on a circle's rim, say). With a first pick waiting, the pair's figure is shown before the second click: the chord between two quadrant points, or the distance between two centres. Nothing is listed until the click. The preview goes when the cursor leaves the view, when the way changes and when the dialog closes.
- **A second click on the thing already picked starts over.** It reads the thing by itself again. Before, with Quad off, two clicks on one circle measured the circle against itself (a distance of 0).
- Core, generic: a plugin's Measure way may name the snap bar's set it picks by (`snap`) and offer a `hover` preview; the store keeps one `preview`. No core-to-plugin import.
- The closed loops of a sketch are found once for each state of its pieces while the cursor moves, not once a frame.
- Tests:
  - new unit files reMeasurePreview (7 cases: Quad, Curve and Centre switches; outlines of a circle, a quadrant square, a centre and a plate with a hole; loops found again after an in-place edit) and measurePreview (3 cases);
  - new GUI script e2e-sketch-measure-preview, 24 checks: no scan; the bar's Pick switches; the preview on a rim, on a pair, off the view; Quad off; a second click on the same circle.
- Not done:
  - measuring CAD body edges and faces;
  - unit and precision options in the dialog;
  - checks in the installed app.

## 1.2.23 — Measure on sketches: circles, centres, quadrant points and closed loops, read only

This is the brief's Part 14, the next step after 1.2.22. Analysis > Measure could only measure the scan. It can now read sketch geometry, both inside an open sketch and on the part once the sketch is finished. It uses the same pick rules as Smart Dimension and never changes the sketch.

- **New: Analysis > Measure > Sketch.** The Analysis tab opens the Compare workspace, where sketches are not shown. Pressing **Sketch** brings the CAD workspace back, the ribbon staying on Analysis (as Zebra Stripes does), with an open sketch still open. The CAD tab keeps QUICKSURFACE's groups: no Measure group was added there.
- **One click reads the thing itself:**
  - a circle: radius, diameter, circumference, the area of the disk it bounds, and its centre;
  - an arc: radius, sweep angle, chord, arc length and its ends;
  - a line: length, ΔX, ΔY and its angle;
  - a point: its position.
- **Two clicks read the pair:**
  - two quadrant points of one circle: the chord, the central angle, and the arc length the short way and the long way round, each named;
  - centre to centre: the distance with ΔX and ΔY, and "concentric" when it is zero;
  - a point to a line: the distance to the segment and to the line extended;
  - two lines: the angle and its supplement;
  - two circles: the closest and farthest distances between them, and the difference of their diameters;
  - the sketch origin counts as a point, so centre to origin works.
- **A click inside a closed loop** reads the outer perimeter, each hole's perimeter, and the area less the holes. These are calculated from the true lines and arcs, not from sampled points.
- **What a click picks** is what the Dimension tool would pick from the same click:
  - ends, centres, middles and quadrant squares;
  - a whole piece, which on its own reads as the piece and, when paired, reads as the square's point.
- **On the part**, every shown sketch is measured in its own plane, tilted ones included. Two points from different sketches give their 3D distance with ΔX, ΔY and ΔZ.
- **Results** are listed in the dialog with a Copy button, which copies every value at full precision. The first result is boxed over the view, with a line between its points. Estimated values (a spline's length) are marked "≈", and pieces fitted to scan points say how many points they were fitted to. Delete Last and Delete All work as before.
- **Measuring never changes the sketch.** While the Sketch way is chosen, the left mouse button on the view belongs to Measure: a click does not select a piece, and dragging across a piece does not move it. The other buttons still turn and pan the view.
- Tests:
  - new unit files reMeasureEval (11 cases) and reMeasurePick (9 cases), covering the brief's M01–M11 and M21 values: radius 20 gives circumference 125.663706, a quadrant chord of 28.284271, a 90° central angle and a short arc of 31.415927; centres at (0, 0) and (3, 4) give 5, with ΔX 3 and ΔY 4; a 40 × 20 plate with a 5 mm hole gives a perimeter of 120 and an area of 800 − 25π;
  - new GUI script e2e-sketch-measure (20 checks, by mouse from Analysis > Measure, on the sheet and on the part).
- Not done:
  - measuring CAD body edges and faces;
  - live hover previews before a click;
  - unit and decimal options in the dialog (values follow the app's display units, to four decimals);
  - the snap bar still shows the mesh switches while the Sketch way is on;
  - Analysis > Measure still needs a scan loaded to open, so a project with only CAD and sketches cannot use it yet.
- Reference CAD programs were not run here.
- Evidence: analysis/quick-scan-v1.2.23.

## 1.2.22 — Two circles about one centre: Concentric, Coincident centres, centre to origin, and both keys on the Constraints row

The user's report: two circles could not easily be given the same centre, whether by picking the two centres and Coincident, dragging one centre onto the other, or selecting the two circles and Concentric. Each way was run through the sketcher on two circles before any change; this release fixes what was found.

- **Fixed: Concentric and Coincident moved both circles halfway.** Two circles at (20, 30) and (80, 70) both ended at (50, 50). The first circle picked now keeps its centre and the second comes to it, radii unchanged, as SOLIDWORKS and Inventor do it. If the second is held (fixed, dimensioned or tied to something else), the first goes to it instead.
- **Fixed: two circles selected with Coincident put one centre on the other's rim and grew its radius** (5 mm to 21.46 mm in the test). Their centres now meet, which is the same as Concentric.
- **Fixed: a centre clicked onto the origin with Coincident was held on one axis only.** It is now held at the origin itself (both coordinates).
- **A relation that cannot be met is refused.** Two fixed circles made Concentric used to get the relation added and left unmet without a word. Now nothing changes and the panel says why ("both fixed where they are. Unfix one of them first"). A second relation saying the same thing (Coincident centres on circles already Concentric, or Concentric twice) is refused too.
- **Coincident and Concentric are on the Constraints row.** They were text buttons in a closed section of the panel. Both are now icon keys at the start of the row, with tooltips. Keys that do not apply to what is selected are greyed, and their tooltip says so: two circles selected offers Concentric and Equal, not Parallel or Horizontal. With one piece selected, a two-piece relation key takes the relation in hand with that piece as the first pick.
- **Concentric takes a circle clicked at its centre**, as well as on its rim.
- **The first point picked for Coincident stays marked** on the sheet while the second is awaited.
- Unchanged, now tested: dragging one circle's centre onto another's snaps onto it and holds it there; with Ctrl it is placed only.
- Tests: new unit file reCentreRelations (15 cases, from the brief's C01–C15, reading the stored geometry); new GUI script e2e-sketch-concentric (21 checks, by mouse). See the release record for the full suite and regression runs.
- Not done: Analysis > Measure still measures the scan only; it cannot yet pick sketch circles, centres, quadrants or perimeters (next). No driven (reference) dimensions, arc-length dimension, Constraint Manager, or selection cycling between overlapping centres. Reference CAD programs were not run here.
- Evidence: analysis/quick-scan-v1.2.22.

## 1.2.21 — Snap bar in the bottom left corner, All (smart snap), and squares on every snap point

Asked for by the user after trying 1.2.20: the snap bar moved to the very bottom left, an All button first in it, and handle squares on quadrants and midpoints so there is something to click when drawing from them or dimensioning to them.

- **The snap bar stands in the bottom left-hand corner of the graphics window.** The view keys keep the bottom right; where the window is too narrow for both on one line, the view keys step up above the bar.
- **All, the first switch: the smart snap.** Every kind is in play at once and whichever point is closest to the cursor is taken, instead of ends first, then quadrants, then middles at half the reach. It is on for drawing tools from the start. Pressing one of the single switches takes over from All and gives back the switches as they were left. For Analysis > Measure, All takes the mesh vertex when the click is within 10 pixels of one and the surface otherwise.
- **A square on every point that can be snapped to.** Quadrant points of circles and arcs, the middle of each line and the centre of each arc wear a light-blue square whenever their kind is switched on, beside the black squares the ends and circle centres always had. They show for the drawing tools and for Dimension and Coincident.
- **Quadrants and midpoints are on from the start**, for drawing and for dimensioning. (In 1.2.20 Quad was off, and Mid was off for the Dimension tool.) A switch someone already changed in 1.2.20 keeps its setting.
- **The Dimension tool on a square.** Clicking a line or a circle still gives its length or diameter, even when the click lands on a square. Clicking a second thing then makes the dimension run from that square's point: a circle clicked on its left square and then a wall is the distance from the circle's edge to the wall, where a circle clicked anywhere else gives the distance from its centre, as before. Two squares of one circle measure across it. Two lines are always the angle between them (or the distance between parallels), wherever on them they were clicked. With Curve switched off the squares are points and nothing else.
- Tests: full unit suite 4,958 passed, 42 skipped, none failed (reQuadrantPicks grown to 23 cases; eight older Dimension and Coincident cases that clicked exactly on a midpoint or quadrant now click beside it). GUI: e2e-sketch-snap-select 27 checks and e2e-measure-snap 10 pass; regression 52 of 53 (e2e-closed-panel: agent bridge port, as before; three scripts that started before the dev server was up passed on rerun). Randomised sketch workflows on real scans: 60 of 60.
- Not done: QUICKSURFACE has no snap bar that was seen, so there is nothing of its to compare this with; intersection and tangent snaps are not there yet; the bar still does not reach the 2D Measure sheet or picks on CAD bodies.
- Evidence: analysis/quick-scan-v1.2.21.

## 1.2.20 — 2D Sketch: steady constraint icons and dimensions, dragging dimensioned pieces, a snap bar with quadrants, dimensions selected and deleted

The user's reports from using the sketcher by hand: constraint icons and dimensions flickering as the mouse moved or the view zoomed, a dimensioned line that would not drag properly, a dimension that could not be selected and deleted, a Dimension tool that could not be pointed at a quadrant, and a curvature slider some combs ignored.

- **Fixed: constraint icons and dimension numbers jumped about and flickered.** Three causes. (1) A pass that lifts overlapping labels clear of each other ran over the sketch's icons and numbers after every redraw, so they hopped up and down as the mouse and the zoom changed what overlapped what; they now stand where their geometry puts them. (2) Every icon and number was taken off the page and made anew on every change to the sketch, so they blinked while a piece was dragged; they are now kept and moved. (3) Icons that marked the same spot were stacked on top of each other and which one was on top changed as the view moved; they now stand side by side in a row, in a fixed order.
- **Fixed: a piece that carries a dimension could not be dragged properly.** A line with a length, dragged by an end, changed length by up to 0.2 mm from frame to frame, fell behind the hand and could be left unsolved. The solver's step scaling favoured moving whichever coordinate a relation was least sensitive to (a 1 mm length error "corrected" by moving the end 19 mm sideways), a step it then refused over and over. The scaling is now levelled within each piece, and a drag follows the hand first and then closes the relations exactly at every step. A dimensioned line now keeps its length exactly while it is dragged and its end stays under the hand.
- **A dimension is selected by a click** with the arrow (its number is outlined),**Delete removes it**, a drag moves its number, and a **double-click opens it for typing**, as in SolidWorks. With the Dimension tool a click on a number still opens it at once. Tests and habits that clicked a number once to type must now double-click.
- **Snap bar at the bottom of the graphics window.** A row of switches for what a click may land on, shown for the tool in hand: for drawing tools End, Mid, Centre, Quad, Curve, Scan (where a drawn or dragged point snaps); for Dimension and Coincident End, Mid, Centre, Quad, Curve (what is picked); for Analysis → Measure Vertex and Surface. Remembered on this computer. Quadrants are off until switched on, and Mid is off for picking, so a line clicked at its middle is still the line and a circle clicked at its top is still the circle.
- **The Dimension tool takes quadrant points, centres and midpoints.** With Quad on, the 0°, 90°, 180° and 270° points of a circle or an arc are points to dimension from and to: the edge of a hole to a wall, across a round end. The dimension drives the geometry by that point. A circle's or an arc's centre is now a point of its own to click. Quadrant points are new anchors in the sketch (`q0`…`q3`); a project that uses one opens in an older Quick Scan with that end read as the centre.
- **Drawing tools snap to an arc's centre**, as they did to a circle's, and to quadrant points when Quad is on.
- **Fixed: the curvature slider left some combs unchanged.** The longest tooth was a fixed 20 mm, so at higher scales every bend tighter than a few millimetres of radius stood at the limit while the slider moved the rest. The limit now scales with the slider.
- **Explained, not changed: purple and black lines.** Black is a line or circle still fitted to the scan's points; purple is a piece drawn or moved by hand that is still free to move; white is one fully held by relations and dimensions. A fitted line dragged by hand lets go of its scan points and turns purple.
- Tests: full unit suite 4,945 passed, 42 skipped, none failed (new: reDragDimensioned 3, reQuadrantPicks 10, one more in reExactComb). New GUI scripts e2e-sketch-snap-select (22 checks) and e2e-measure-snap (8). GUI regression 52 of 53 (e2e-closed-panel: agent bridge port, as before). Randomised sketch workflows on real scans (Corner Trim, fillets, trims by mouse): 60 of 60. The solver fuzz harness counts 542 defect hits against 636 in 1.2.19.
- Not done: QUICKSURFACE was not read for these behaviours this round (the dimension click follows SolidWorks, as asked); the snap bar does not yet reach the 2D Measure sheet's own Snap to edge switch or picks on CAD bodies; no reference or arc-length dimension.
- Evidence: analysis/quick-scan-v1.2.20.

## 1.2.19 — Extrude beside QUICKSURFACE's Extruded dialog: exact typed depths, Cut into the solid, Set sketch on Top/Bottom plane, and its words

QUICKSURFACE 8.0.128's Extruded dialog was read on this PC (its result, extent and direction lists, and "Set sketch on"), and Quick Scan's extrude was driven end to end against existing solids: a block, a hole cut through it, a boss joined on, a separate body, the hole's sketch edited, save and reopen.

- **Fixed: a number typed over the same rounded figures was ignored.** A box shows a rounded number. An extrude opened at 5.9999997 mm showed "6", and typing 6 was taken as no change, so the block ended 0.3 µm short and a boss sketched at 6 mm did not touch it: Combine (Join) left two bodies. The same happened to a dimension typed on the sheet (20 over a measured 19.9999993). A box that was typed in now takes exactly what was typed; a box only looked at still changes nothing. This applies to every number box in the CAD tools and to the shared number field.
- **Fixed: Cut opened pointing away from the solid.** Choosing Cut turned the extrude over, which is right for a sketch on a body's top face but wrong for a sketch on the plane the body was built up from: the cut pointed into empty space. Cut now points into the solid, and Join or New Solid away from it, whenever the solids all stand on one side of the sketch's plane. Where they stand on both sides it turns over as before.
- **Set sketch on: Top plane / Bottom plane,** as in QUICKSURFACE's Extruded dialog. It moves the sketch along its normal onto that end of the body and re-reads the depths, so the body stays where it is (Depth 1 6 / Depth 2 0 becomes 0 / 6). One undo step. It is refused, with the reason, when another feature also uses the sketch.
- **QUICKSURFACE's words in the extrude box.** Result reads New Solid, Combine (Join), Cut, in that order (was Join, Cut, New body). The extent Symmetric is now Mirrored. Direction's first choice reads From sketch. What they do is unchanged, and saved projects and the AI's commands use the same values as before.
- Tests: new unit tests reExtrudeSketchOn (7) and reBossOnFace (2, through the CAD kernel). New GUI script e2e-extrude-boolean (22 checks: the lists' words, an exact typed depth, Set sketch on both ways, Cut opening into the block and previewing, Combine (Join) of a boss on a face, New Solid, the hole's sketch edited from Ø6 to Ø8 with everything after it rebuilt, save and reopen, the cut reopened from History).
- Still different from QUICKSURFACE: its Extruded dialog extrudes a sketch's open and closed pieces together in one feature, has an "Up to" tick on each depth, a Draft slider with Inverse, and X/Y/Z Axis and From object directions by name; Quick Scan extrudes picked regions as a solid or the whole sketch as a surface, and offers its own direction and up-to choices.
- Evidence: analysis/quick-scan-v1.2.19.

## 1.2.18 — 2D Sketch: a surface extrude with its wall and arrows, Trim that keeps things joined, and clicks that reach the drawing tool

The second pass over the 2D Sketch audit begun in 1.2.17.

- **A surface extrude shows its wall and its two end arrows,** as QUICKSURFACE's Extruded dialog does on an open sketch. With Solid unticked (or a sketch that closes no region), the view previews the swept surface, see-through, with "Top plane / Depth 1" and "Bottom plane / Depth 2" arrows through the middle of the profile. Drag either arrow to set that end, or type the depths. In 1.2.17 a surface extrude had typed ends only and nothing in the view.
- **Trim keeps what it leaves joined.** A trimmed piece used to lose every relation: a rectangle's side trimmed back lost its corner and its Horizontal, and the outline came apart at the next drag. Now the kept pieces keep their untouched ends' joins and the relations that still describe them (Horizontal, Vertical, Parallel, Perpendicular, Colinear, Concentric, an arc's radius or diameter, Fix), and each new end is held on the piece that cut it, so moving the cutter carries the trimmed end along. A cut made exactly at the cutter's own end is joined to that end. A length, distance or angle given to the whole piece is still dropped, since it no longer describes it. One undo step, as before.
- **Fixed: a relation glyph could swallow a drawing tool's click.** With Line, Arc, Circle or any other tool in hand, a click that landed on a constraint glyph selected the glyph, and the tool lost that point (an arc begun beside a rectangle's side was not drawn). Glyphs now take clicks only with the Modify tool; with another tool in hand they are shown and the click goes to the tool.
- Tests: new unit tests reTrimKeeps (4). New GUI script e2e-sketch-trim-keeps (13 checks: the glyph click, the trim, its relations, the cutter dragged with the trimmed end following, Undo). e2e-extrude-surface now also checks the kernel preview, both arrows and their words, and an arrow dragged by the mouse (20 checks). The seeded mouse-and-keyboard workflow harness e2e-sketch-gui-workflows found the glyph defect; it passes its drawing and corner workflows after the fix.
- Evidence: analysis/quick-scan-v1.2.18.

## 1.2.17 — 2D Sketch beside QUICKSURFACE: horizontal and vertical dimensions, the overdefined sketch, and Extrude's Solid box

Quick Scan's 2D Sketch, its dimensions and its extrude were audited against a written analysis of QUICKSURFACE's 2D Sketch, and the Dimension tool was read live in QUICKSURFACE 8.0.128 on this PC. Three differences were closed.

- **A dimension between two points is horizontal, vertical or straight by where you put it down,** as in QUICKSURFACE. With the Dimension tool, click two points. While the number is in hand, move the cursor above or below the pair for the horizontal distance, beside the pair for the vertical one, and anywhere else (between the points included) for the straight one. The click puts that one down, drawn level or upright with an extension line from each point. Before, only the straight distance could be given. The dimension's row has an Aligned / Horizontal / Vertical switch that re-reads the same points without moving them. Saved with the project; older projects open unchanged.
- **An overdefined sketch says so, as QUICKSURFACE's does.** A dimension or relation that contradicts the others is still kept, as before. Now its number turns yellow on the sheet, the line above the Sketch status reads "The sketch is overdefined", and **Select overdefining constraints** asks "N constraints overdefine the sketch. Do you want to delete them?". Yes deletes them in one undo step; No leaves everything. Before, the key only selected the first relation that was off, and several numbers could be off for one contradiction. The key now finds the newest constraints whose removal lets the rest be met.
- **Extrude's Solid box works.** Ticked, the closed regions are extruded as a solid, as before. Unticked, the sketch's lines and curves are extruded as a surface. A sketch that closes no region now opens Extrude with Solid unticked, so an open profile extrudes straight into a surface (QUICKSURFACE's "Wall (Surface)"); before, the sketch's Extrude key was greyed until a region closed, and a surface needed the separate Sheet tool. The surface is the same Sheet feature in History, edited there. A surface extrude is straight and by a distance or symmetric; taper, a set direction and up-to ends are for solids.
- Tests: new unit tests reDistanceAxis (10). New GUI scripts, all by mouse and keyboard on the rendered controls: e2e-sketch-dim-axis (18 checks), e2e-sketch-overdefined (18), e2e-extrude-surface (15) and e2e-sketch-rebuild-reopen (10: circle Ø20 → extrude with both ends set → save → reopen → diameter to 30 → the solid rebuilds with its ends kept → Undo and Redo).
- Still different from QUICKSURFACE, found in the same audit and not changed here: no reference (driven) dimension or arc-length dimension; a surface extrude has no end arrows in the view; Extrude has Join, Cut and New body but no Intersect; no Ctrl snap of an extrude end to a plane while dragging; Trim leaves the kept spans unjoined; mirrored and patterned copies do not stay linked.
- Evidence: analysis/quick-scan-v1.2.17 (the audit, the QUICKSURFACE readings in native/NOTES.md, and the test logs).

## 1.2.16 — Zoom to Fit frames the CAD bodies, and a locked plane reads "Locked"

The installed 1.2.15 was put beside QUICKSURFACE 8.0.128 again. Two differences were found and fixed.

- **Zoom to Fit frames everything shown,** as QUICKSURFACE's does. The CAD bodies and sketches now count with the scan. Before, with a scan loaded, Zoom to Fit framed the scan alone, so a body modelled away from it (for example on a world plane at the origin) stayed off screen. A hidden body is still left out, so the scan fills the view.
- **Fixed: a locked datum plane's row did not show "Locked".** The label was there, but the panels' rule that hides a row's small tags hid it too. It now reads "Locked" beside the name in Objects and History, as in QUICKSURFACE.
- Tests: the new GUI script plugins/reverse/scripts/e2e-zoom-fit-locked.mjs opens the project used side by side. It shows the body at the origin, runs Zoom to Fit, then hides the body and fits again, then locks and unlocks the plane. It passes 9 of 9. Against the 1.2.15 code it fails both defects. The 1.2.15 script e2e-explorer-parity-3 now checks the "Locked" label is really on screen, not only in the page.
- Evidence: analysis/quick-scan-v1.2.16.

## 1.2.15 — Objects and History beside QUICKSURFACE: Parent/Child view, plane Flip and Lock, sketch Duplicate, one body Transparent, eyes saved

The finished 1.2.14 panels were compared with QUICKSURFACE 8.0.128 side by side on this PC, menu by menu and workflow by workflow. These are the differences that were found and closed.

- **Parent/Child view now nests the way QUICKSURFACE's does.** Each feature is at the top with what it was built from inside it (Wall ▸ Profile ▸ Plane(1)), and the rows open closed. Before, it was the other way round (Profile ▾ Wall) and opened expanded. An input used by several features sits under the first of them, and its tooltip names them all. Expand all, Collapse all and each row's arrow open and close it.
- **New on a datum plane's menu (QUICKSURFACE's plane menu):**
  - **2D Sketch** opens a CAD sketch on the plane.
  - **Flip** turns the plane over: its normal points the other way, and what is built on it follows. It is one undo step and saved. A plane fitted again later stays flipped.
  - **Lock / Unlock.** A locked plane cannot be moved: Edit is greyed, and a double-click or the Elements panel's Edit is refused with a message. Rename, colour, show/hide, Flip and Delete still work, as in QUICKSURFACE. Its row reads "Locked". One undo step, and saved.
- **Duplicate on a sketch.** It adds "Sketch(1) - Copy" on the same plane, shown, at the end of History, as QUICKSURFACE does. One undo step. A duplicated element is now named "<name> - Copy" too (it was "<name> copy").
- **Transparent on one body.** A body's Transparent applies to that body alone, or to the bodies selected, and is saved with the project. The Solids and Surfaces group menus still switch every body.
- **Clicking a body in the view selects its rows,** as in QUICKSURFACE: the body's row in Objects, the feature that made it in History, and the dependency card.
- **Every delete warns about dependents.** The Elements panel's delete key now opens the same confirmation as the Objects panel, listing everything built on the object, including CAD sketches on a datum plane and what was made from them. The AI's `element.remove` now refuses an element that CAD work is built on, naming that work, until it is called again with `alsoDependents: true`; it then deletes it all as one step and reports what went (`dependentsRemoved`). The new input is optional, and every other call answers as before.
- **Fixed: the scan's eye and the master eyes were not saved.** The scan hidden in Objects (or by the CAD workspace's Scan key), the elements' master eye and the all-bodies eye now open as they were saved. Older projects open with them shown, as before.
- Under the hood, `PluginRuntime.explorerCoreItems(key)` lets a plugin add commands to a core row's menu (the CAD workspace adds 2D Sketch). The browser publishes its History entries (`explorerEntries()` in src/state/explorerStore.ts), so deletes made elsewhere find the dependents it lists. `historyTree` in src/core/explorerDependencies.ts builds the Parent/Child view. Elements gain optional `flipped` and `locked` fields, and a body style gains `transparent`. The scan part and the CAD part gain optional `scanHidden`, `elementsHidden` and `bodiesHidden`. All of them are additive: older files and readers are unaffected.
- Tests: new unit tests explorerParity1215 (10: the Parent/Child nesting, Flip, Lock, flips kept across refits and saves, eyes saved) and reExplorer1215 (5: CAD eyes saved, sketch Duplicate, one-body Transparent), plus a commandsMeasure case for the AI delete. The GUI scripts e2e-history-tree (the new nesting; a used sketch deleted with its extrusion and brought back by one Undo), e2e-explorer-parity (sketch Duplicate) and e2e-explorer-access (menus found the 1.2.14 way) are brought up to date. New GUI script plugins/reverse/scripts/e2e-explorer-parity-3.mjs: the Parent/Child view, the plane's 2D Sketch, Flip and Lock, sketch Duplicate, one-body Transparent, the Elements panel's delete confirmation and a body clicked in the view, then save, reopen in a fresh page and the same again.
- Evidence: analysis/quick-scan-v1.2.15 (the side-by-side notes are native/SIDE-BY-SIDE.md).

## 1.2.14 — Objects and History: QUICKSURFACE's object menus, rename, delete with dependents, Disable All Next

- Right-click menus now depend on what was clicked, as in QUICKSURFACE 8 (each kind's menu was read from QUICKSURFACE 8.0.128 on this PC). A command a kind cannot do is left out rather than shown greyed.
  - Sketches: Edit, Hide All But This, Hide/Show, Extrude, Revolve, Rename (F2), Delete, Properties.
  - Features: Edit, Edit Sketch, Hide All But This, Hide/Show (their bodies), Rename, Delete, Properties.
  - Bodies: Edit, Edit Sketch, Hide All But This, Hide/Show, Color, Set Default Color, Transparent, Rename, Merge (two or more Freeforms), Delete, Properties.
  - Datums and other fitted elements: Edit, Hide All But This, Hide/Show, Color, Rename, Duplicate, Delete, Properties. Sections have the same, without Duplicate.
  - Scan: Edit, Hide All But This, Hide/Show, Color, Set Default Color, Wireframe, Transparent, Export, Properties.
  - Group rows (Planes, Surfaces, Solids, Sketches…): Show All, Hide All, Color, Delete. Bodies' groups add Set Default Color and Transparent.
  - Several rows selected: Hide All But This, Hide, Show, Color, Delete. Before, measured elements had Edit only, and sketches and features Edit and Delete only.
- History rows have the same menu as their Objects row, plus "-> Disable All Next", which puts End of Model just after that row. A row below End of Model has "<- Enable To Here" in its place, which brings the model forward to that row. End of Model's own menu has Place at Start and Place at End. Each is one undo step.
- Rename in place: F2, or Rename in the menu, edits the name in the row, in Objects or History. Enter keeps it and Escape cancels. Both panels show the new name, it is one undo step, and it is saved. A name another feature or body already has is refused with a message, because names are how the panels and the AI tell objects apart.
- Delete asks first and lists what goes with it: "This action will also delete the following entities, since they depend on the above ones", in QUICKSURFACE's words. Yes deletes the object and everything built on it, directly or through others, as one undo step. Before, a sketch with an extrude on it could not be deleted at all, and a datum plane, section or element deleted from the panel took no notice of the CAD features built on it, which then failed on a missing plane. Those features are now listed and go with it. The Delete key does the same for the selected rows. While the model is rolled back, Delete explains why it cannot go ahead.
- A dependency card at the top left of the view shows the selected row's parents (<--) and what is built on it (-->), as QUICKSURFACE's does. A reference that no longer exists reads "Unavailable reference".
- Properties for every kind:
  - scan: points, triangles, size, surface area, and volume if closed;
  - elements: type, what made them, what they are built on, their fit and size;
  - features: type, what they are built on and used by, and the build status, with the failure message if the build failed;
  - bodies: solid or surface, made by, component, colour, faces, triangles, volume (open shells are said to have none), size.
  A feature that failed to build is marked ⚠ in the panels, with the reason in its tooltip.
- Hide All But This hides the scan, every element and every CAD object but the one(s) picked, as one undo step. Undo shows them all again, the scan included.
- Fixed: hiding or showing a CAD body did not mark the project as changed and was not saved, so a body hidden by hand came back on reopen. Body eyes, the scan's eye and the eye for all CAD bodies are now undo steps, and a body's eye is saved with the project.
- Fixed: a body's name or colour changed in the panel was not an undo step.
- Fixed: a project saved before the common End of Model (1.2.x), with only the CAD features rolled back, opened with End of Model at the end while features were still held back, and End of Model could not bring them forward. It now opens with End of Model where the CAD rollback stood. If measured elements come after it, End of Model stays at the end, and placing it at the end now builds the held-back features.
- Rows below End of Model can be selected and renamed, and their menus opened, as in QUICKSURFACE. Before, they were greyed. Editing and modelling are still refused there.
- Under the hood, core and plugin rows share one menu, rename, delete confirmation, isolate and dependency system (src/state/explorerStore.ts, src/ui/ExplorerMenu.tsx, src/core/explorerDependencies.ts). Plugins add History entries with `parents`, `remove` and `setVisible` through PluginRuntime.explorerHistoryEntries. The AI's commands are unchanged and act on the same stores.
- Tests: new unit tests explorerDependencies (4), reExplorerBoundary (4: Disable All Next, Enable To Here, Place at Start, older rolled-back files) and reExplorerEdits (5: rename, body-eye undo and saving, colour undo). New GUI scripts plugins/reverse/scripts/e2e-explorer-parity.mjs (44 checks: menus per kind, F2, the dependency card, Properties, colour, Hide All But This, Disable All Next / Enable To Here, delete with dependents, undo; then save, reopen and the same again) and e2e-explorer-parity-2.mjs (28 checks: group rows, several rows selected, body rename and default colour, Transparent, the scan's Properties and eye, End of Model's menu, Delete refused while rolled back, a datum plane deleted with the sketch on it). e2e-explorer-core (22 checks) and e2e-explorer-delete updated for the new menus and delete behaviour.
- Evidence: analysis/quick-scan-v1.2.14.

## 1.2.13 — Extrude: the tolerance map while you drag, snapping in every view, arrows in reach when zoomed in

- The tolerance map (Analysis) now follows an end arrow while it is held. Every move recolours the scan without letting go: 24 of 24 moves in the test, a median of 47–83 ms after each move across runs. Before, nothing changed until the arrow was let go, and then it took about a quarter of a second. For a straight extrude (from a sketch, along its normal, untapered, to a distance or two-sided), the map is worked out directly from the profile and the two depths, as fast as the mouse moves. The kernel's reading of the built ghost still replaces it once the arrow is let go, and the two agree to within a micron. Other extrudes keep the old behaviour.
- Smoother map. The colours are blended across each triangle from the readings instead of from colours at the corners, and the scanner's noise on a flat face is averaged out between neighbouring points that read alike (within half the range). A real step, such as a face at the wrong height or an edge the ghost misses, stays as sharp as it was read. The box's figures (within / points) are the readings' own and unchanged.
- Fixed: scan points just outside a wall, at the height of the face above it, could read inside by their distance to the wall (blue instead of red). The kernel meshes each face of a body on its own, so at the seam between two faces the sign came from one face only. The live map and Compare to bodies now join the seams when they sign a distance. This was already in 1.2.12 as faint dark dots along a rim; the smoother map turned them into dark rectangles.
- Snapping: the end goes through the scan point under the cursor in any view, including looking straight down the arrow (the Top view of a top-face extrude), where 1.2.12 read nothing. Sliding off the scan, the end carries on from the snapped depth instead of jumping back to where the drag would have put it. Zooming while the arrow is held reads the point under the cursor again. The snap point is a yellow dot with a dark ring, so it shows on light and dark surfaces alike.
- Arrows stay in reach when zoomed in. Zoomed in so far that an arrow's own place (the profile's middle) is off screen, the arrow slides along its end face into view, its label with it. The drag is unchanged (the same depth for the same mouse movement), and nothing about the geometry moves.
- Fixed: an arrow that had slid onto the profile lit up under the cursor but did not show the grab cursor, because the profile's own highlight going out reset it. A grip under the cursor now always shows grab.
- The number by the arrow follows a depth set anywhere else (the box, Reverse direction, undo, the AI), unless you are typing in it. Before, it kept the old number after a drag, while it still had the keyboard focus.
- A new extrude on a 24 mm profile opens at 7.2, not 7.199999999999999, and the Full depth box shows no floating-point noise.
- Tests: new reExtrudeLiveMap (12), comparing the direct map with the kernel's on a prism meshed face by face, plus the seam join, the facing rule, shared profile sides, smoothing that keeps steps, and the arrows' end faces. reStore's "extrude Snapping" now expects the carry-on behaviour. New GUI scripts in the evidence folder drive the extrude by mouse on a 230,400-triangle scan: extrude-check (live map, snapping, zoomed-in arrow, the number by the arrow) and workflow-check (typed depth, Reverse direction, Create, undo/redo, edit from History, save and reopen).
- Evidence: analysis/quick-scan-v1.2.13.

## 1.2.12 — CAD: the selection card with the panel shut, and a way back from a rollback

- Fixed: with the CAD tools panel shut, a face, edge or corner clicked on the part said nothing. Its card (Flat face, area, normal, distances, the angle between two faces) and its keys (Fillet, Shell, Move face…) were drawn inside the shut panel, which hides everything in it. They now stand by the cursor whether the panel is open or shut, in the same dark panel colours.
- Fixed: the same for the agent's note box (AI): Note on the selection's card opened a box that could not be seen with the panel shut. It now opens by the cursor.
- Fixed: a model rolled back could leave you with a greyed ribbon and no visible reason. Rolled back, the ribbon's modelling tabs and the CAD tools panel are off by design (only looked at until End of Model is at the end), but the ribbon's explanation was a tooltip on an element that can no longer be hovered, and the panel's own To end and rollback bar were off with the rest. Now a strip under the ribbon says the model is rolled back, with To End of Model; the panel's lock line has the same key and stays at the top of the panel however far it was scrolled. The panel's To end, which could not be pressed while rolled back, is no longer shown.
- Fixed: the rollback bar's tooltip and the feature list's help said a feature made with the bar up goes in at the bar. Since History's common End of Model, it is refused ("The model is rolled back. Move End of Model to the end…"). They now say what happens.
- History: End of Model dropped on a row goes before it on the row's upper half and after it on the lower half, as the CAD panel's bar lands in the gap nearest the cursor. Dropped on the lower half of the last row it goes to the end and the whole model is built again; before, only a 10 px strip under the last row did that, often scrolled out of sight in the short History panel. That strip is now at least 24 px.
- Tests: new qsModelRolledBack (4); new GUI script plugins/reverse/scripts/e2e-closed-panel.mjs (the card, its keys and the note box with the panel shut, the strip and To End of Model, theme and AI tab kept); e2e-reverse-select and e2e-reverse-history brought up to date (the block is made 10 mm high, as they assume — the default depth is measured from the profile; the rollback bar scrolled into sight before it is dragged; an edit refused while rolled back) and added to plugins/reverse/ci.json; e2e-history-tree checks the lower-half drop.
- Evidence: analysis/quick-scan-v1.2.12.

## 1.2.11 — 2D Sketch: "Solved" means solved, refusals you can see

- Fixed: a distance typed to an arc's end could leave the sketch reading "Solved" while the distance was far off: 0.001 typed came out 62.8 mm apart, and 535 typed read 497. On the way to the answer the solver can turn an arc's radius negative. Writing the arc back flipped the radius positive without turning the arc, so both ends landed on the far side of the centre. The arc is now turned half a turn with the sign, so its ends, its grip and its run are where the solve put them.
- Fixed: the same with an arc's sweep walked negative, which came back as the arc run from its other end: its two ends traded names, so a dimension or a join on one end then measured the other (151.912 typed read 154.101 and "Solved"), and one arc collapsed to no sweep at the next edit. The relations that name the arc's ends are now renamed with it, and its grip keeps its place.
- Fixed: Symmetric picked in hand, with a coordinate plane's line as the mirror, could shrink both lines of a polyline to a point and still read "Solved". That pick skipped the check that Symmetric from the panel already had. It is now refused with the reason, and nothing changes.
- Fixed: two lines that meet at an end (a V drawn as a polyline) were sometimes paired end to end the wrong way round for Symmetric, which the solver could only meet by collapsing them. The joint now pairs with itself: it goes onto the mirror line and the far ends mirror each other.
- Edits that would lay one piece exactly on top of another are refused with the reason, as edits that shrink a piece to a point already were: "it would lay line 1 on top of line 2. Nothing was changed."
- An angle dimension outside its range is refused with a sentence and nothing changes. Between two lines that is 0° to 180°; for an angle put down in a corner, 0° up to (not including) 360°. Before, 360°, 400° or −30° was taken silently, wrapped to another angle and left the sketch unsolved. The store's addDimension, which takes a value directly (only tests and the dev hook call it with one), checks it the same way.
- The sketch window's hint line is now on screen, just above the Sketch status box. It was inside the closed "Sketch settings and additional tools" section, so the reason an edit was refused, and the relation tools' step-by-step prompts, could not be seen without opening that section. A refusal is shown in amber. Where a long list of relations makes the panel scroll, the line stays pinned to the panel's bottom edge, so it is on screen without scrolling.
- Constrain fuzz (1500 random workflows of relations, dimensions and drags): workflows with solver findings 282 → 239. Out-of-range angles taken silently: 29 → 0.
- Tests: new reSketchSolveHonest (9), built from the constrain fuzz's shortest reproductions, and a GUI script, plugins/reverse/scripts/e2e-sketch-solve-honest.mjs, that drives the same cases by mouse and checks the hint line is visible.
- Evidence: analysis/quick-scan-v1.2.11.

## 1.2.10 — 2D Sketch: corner tools working again, edits that refuse to wreck the sketch, gap dimensions between arcs

- Fixed: Corner Trim and Auto Fillet refused any corner whose far end had been snapped onto a coordinate plane or another piece while drawing ("would move a far end"). A far end held on a line, a curve or a plane is not moved by a corner, so the tools now go ahead.
- Fixed: a short stub running past the corner was trimmed on the wrong side, deleting the long side instead. The end nearer the swept area is now the one that moves.
- Fixed: Ctrl+Z and Ctrl+Y did nothing after Tab had moved the focus to a tick box in the Corner Trim panel. A tick box, a slider or a button has no text to undo, so the keys now go to the drawing.
- Fixed: Corner Trim swept over a polyline corner that was already joined added an undo step that changed nothing you could see. Its two ends differed in the 14th decimal, and the trim made them identical. Ends within a millionth of a micron now count as already joined, and the panel says "These pieces already meet at this corner."
- Fixed: a sweep that starts on a relation glyph or a dimension number now still sweeps.
- Edits that would wreck the sketch are refused with the reason, and nothing changes, as Corner Trim already did. The solver used to report these as solved:
  - a relation or dimension that contradicts the others: Horizontal on a vertical side, Collinear on two sides of a rectangle, an angle a rectangle cannot take. These shrank a piece to a point.
  - a Coincident that moved a Fixed piece;
  - a fillet, chamfer or sharp corner that pulled the lines off where they were drawn.
- Horizontal and Vertical say what is in the way: "Line N is held vertical. Remove Vertical first". Lines that already have the relation are skipped, and a relation already on a pair is not added twice. A short stub is swung level about its far end, not collapsed. Collinear (and Coincident on two lines) lays the freer line along the other at its own length.
- Auto Join explains itself: select the two pieces; the ends are already joined; or they already meet through arc N (use Make sharp).
- Undo, Redo and reopening a sketch now give back exactly the sketch you had. Before, each was solved again and could move pieces by up to 0.16 mm.
- Dimensions between arcs: clicking two arcs on their rims (or an arc and a circle) now gives the gap between their edges. Two full circles still give the distance between centres, as holes are pitched, and a line to an arc or circle is still from the centre. Every distance to an arc or circle has a new switch in its row: Centre, Nearest edge or Farthest edge. Switching reads the number again and moves nothing, and Ctrl+Z steps it back. Typing a new gap moves the arcs and keeps their radii. Where the edges overlap there is no gap, and the switch says so. Stored as an optional `edge` on the distance dimension. Older projects open unchanged, and agent sketches may pass `edge: "near" | "far"`.
- Fixed: a double click to end a polyline drew a short extra line when the last segment had been made level or upright while drawing. The end was compared where the solver had moved it, not where you clicked. A second click within a third of the pick reach of that spot now ends the chain, as it already did for Spline.
- Fixed: Pattern (circular or angular) of a level or upright line crushed the turned copies to almost nothing and bent the arcs joined to them. The copies kept the original's Horizontal or Vertical, so the solver forced them back level or upright. As with Mirror, a copy turned 90° now swaps Horizontal and Vertical, and a copy turned any other way drops them.
- Fixed: each sketch window opened and closed left about 400 page elements and 90 event listeners behind, so a long session slowed down. The view's camera controls kept a keyboard listener on the page after the sketch closed. They now let it go, and the counts stay flat however many sketches are opened.
- Tests: new reDimensionEdge (9) and the random-workflow suites reSketchFuzzDraw, reSketchFuzzModify and reSketchFuzzConstrain, which drive the stores through thousands of seeded workflows. Lower the counts with FUZZ_WORKFLOWS (draw), FUZZ_N (modify) and RE_FUZZ_CONSTRAIN_N (constrain); the constrain suite reports its findings and fails only with RE_FUZZ_CONSTRAIN_STRICT=1. A new GUI harness (plugins/reverse/scripts/e2e-sketch-gui-workflows.mjs) draws and sweeps corners by mouse in the running app.
- Evidence: analysis/quick-scan-v1.2.10.

## 1.2.9 — Bigger constraint glyphs, selection under Analysis, extrude Snapping, faster tolerance colouring, extrude kept off the CAD tab

- Constraint glyphs in the sketch window are larger: 22 px boxes with 19 px icons and heavier lines (were 16 px and 14 px). The tangent glyph is now a circle resting on a line, on the sheet and on the ribbon button. Before, a long diagonal grazing a small circle read like a looped "d".
- Selected pieces stay highlighted with Analysis on. The green and red tolerance colours were drawn over the selection and the hover, so pieces picked with the Select tool (click, Ctrl+click, box) looked unselected. The selected or hovered piece now shows its selection colour, and every other piece keeps its tolerance colours.
- Extrude Snapping, as in QUICKSURFACE: a new Snapping box in the Extrude panel, off by default and remembered. With it ticked, an end arrow dragged over the scan puts that end through the scan point under the cursor, marked with a yellow dot while held. Off the scan the arrow drags freely. It works for both the start and end arrows.
- Faster tolerance colouring while extruding: the Analysis map no longer recomputes at every step of an arrow drag. It holds while the arrow is held, as QUICKSURFACE's does, and is read once on release. Its nearest-point search also stops at the map's reach.
- Fixed: after OK on an extrude, leaving the CAD tools (Main, Construct, Scan Data) removed the solid from the view and left the scan opaque, and the solid did not come back. Bodies now stay shown on every tab, drawn solid off CAD as in QUICKSURFACE. On the CAD tab the scan is still shown as a ghost, as before.
- Tests: Snapping through both arrows and the free drag off the scan; the held-grip state reset when the editor closes; deviation runs naming their piece. A dev GUI probe (analysis/quick-scan-v1.2.9/probe-129.mjs) covers the glyph size, two Ctrl+clicked lines with Analysis on, a real arrow drag onto the scan (end at the scan height, dot shown, map held, then read 280 ms after release) and the solid shown on every workspace.
- Evidence: analysis/quick-scan-v1.2.9, analysis/native-2026-11-20.

## 1.2.8 — 2D Sketch: fillet radius you can change, a fit check on every Auto Fillet, live angle in the panel

- Fillet radius after the fact: in Corner Trim, the fillet you just made keeps an editable radius. Type it in the panel's new Fillet radius field, or drag the square handle at the middle of the arc. While you drag, the fillet is previewed dashed at the new radius, with its value next to the handle. On release it is rebuilt exactly at that radius, tangent to both pieces, with the far ends unchanged. Dragged radii land on 0.01 mm (0.001 in). Esc during the drag changes nothing. Each change is one undo step, and Undo or Redo onto one of the fillet's earlier radii shows that radius in the field and the fit text, ready to change again. The fillet is rebuilt from the joined corner, never pulled through the solver, so lines and arcs brushed with Fit Line and Fit Arc stay where they were fitted. Any other edit ends radius editing for that fillet, until Undo goes back to it.
- Auto Fillet now says when its arc misses the scan. As in QUICKSURFACE, the fillet is always a circular arc. The panel now shows how far the scan points the round was read from lie off the finished corner: largest distance and RMS, against the sketch tolerance (Display › Analysis). When the scan round is not circular and the best arc is off by more than the tolerance, it says so ("the scan round is not circular…") and points to Fit Curve. While you sweep, scan points beyond the tolerance are drawn red in the preview. On the 3 × 9 elliptical test corner, 59 of 71 points are outside ±0.1 mm. On an R5 round, all are within (largest 0.0007 mm).
- Angle dimension in hand: the panel's number field now reads the same sector as the sheet while the dimension follows the cursor (60°, 120°, reflex 300°). It used to show the folded value until the dimension was put down.
- New agent command reverse.sketch.corner: Corner Trim, Auto Fillet or Fixed Size Fillet on two pieces, through the brush's own geometry. It returns the radius, the arc and the scan-fit check. One undo step ("Agent: corner trim").
- Tests: new reFilletRadiusEdit (6 tests: helpers; R5 plate corner fitted, then 3 and 7.5 typed, undone and redone, the field following; refusals, and Undo of another edit giving the fillet back; the elliptical corner; 150 built line–arc and arc–arc corners brushed, filleted and given a new radius, all tangent with far ends held and one undo step each). 4 new agent tests for reverse.sketch.corner. New GUI test e2e-sketch-fillet-radius (in plugins/reverse/ci.json): Fit Line by mouse on a scanned R5 plate, Auto Fillet, the typed radius, Esc mid-drag, the handle drag, Undo, then the elliptical corner. e2e-sketch-angle-sector now also checks the panel field.
- Desktop check through the UI only (analysis/quick-scan-v1.2.8/ui-fillet-check.mjs): on the packaged app, a polyline corner, Fixed Size Fillet R2 swept by mouse, 3.5 typed, the handle found on the canvas, Esc mid-drag, the drag, then Ctrl+Z and Ctrl+Y through the radii and past the fillet.
- Evidence: analysis/quick-scan-v1.2.8.

## 1.2.7 — 2D Sketch: corner tools work on brushed lines and arcs

- Fixed: Corner Trim, Auto Fillet and Fixed Size Fillet refused the corner between a line and an arc made with Fit Line and Fit Arc ("This operation would move a far end. Nothing was changed."). A brushed piece keeps the section points it was fitted to, and the sketch solver holds it to them. The solve the corner tools ran refitted the arc to those points and moved it, and the tools then refused their own result. They now put the corner in exactly as built, on the carriers the pieces already have, as Fit Line and Fit Arc do when they add a piece. 1.2.6's tests placed their arcs by script, without section points, and missed this.
- Fit Arc and Fit Circle now give the least-squares circle. The fit stopped after 100 slow steps, short of it by millimetres on a short arc when the brush took in stray points; the arc then jumped to it at the next edit. A brushed arc now stays where it was fitted.
- A short piece swept whole (both ends in the swept area) now moves the end towards the other piece. Between a line and an arc it always moved its first end, and could run off to the far side of the arc.
- Test: every case now goes through the app's own actions, with pieces brushed and corners swept, never placed by script. 2250 cases: 1350 on QUICKSURFACE's example scan basic_part as aligned by the user (9 sections across the cylinder, both corners, 5 stretches of line and 5 of arc, tidy and sloppy brushes, each of the three tools, three kinds of sweep) and 900 on corners built from their answer (line to arc, arc to line, arc to arc). Each checks that the tool does not refuse, both pieces stay where they were fitted, the join or the tangent fillet is exact, Undo restores the sketch, and the next edit moves nothing. 1.2.6 fails 1947 of them, all 1350 on the scan; 1.2.7 fails none.
- A new GUI test brushes Fit Line and Fit Arc on that scan with the mouse and sweeps the corner with each tool.
- Evidence: analysis/quick-scan-v1.2.7, analysis/autofillet.

## 1.2.6 — 2D Sketch: Auto Fillet on real scans, and between lines and arcs

- Real scans: Auto Fillet now finds the round on real scanned corners with lines of any length, short of the corner or far from it, and on flats that are not perfectly straight. The lines are extended to the corner and filleted. 1.2.5 joined many of these sharp, gave them a tiny radius, or refused them ("The scan section does not run continuously…").
- Tested on QUICKSURFACE's example scan basic_part: 9 section planes, 44 corners, 5 line stretches per side (whole flat, near half, far half, a short piece far from the corner, a line brushed into the round) and 3 sweeps (box over both ends and the corner point, a stroke through the corner point, ends only). 1047 cases: 1.2.5 failed 368, 1.2.6 fails none. Each fillet is checked against the best tangent arc any radius could give on those lines: the median is that arc exactly, the worst 17 % from it.
- Line–arc and arc–arc: Auto Fillet and Fixed Size Fillet now round a line and an arc (inside or outside the arc) and two arcs, with the same rules as two lines: paint over both ends and the corner point; Auto reads the radius from the scan section; two undo steps (join, then fillet); corner point left unpainted joins sharp. Where a line meets an arc's circle twice, the crossing painted over is used. A randomised test of 300 corners (1454 cases) of every kind passes.
- Unchanged: QUICKSURFACE's reference radii, R 5.0040614 (R5 round) and R 4.5652523 (3 × 9 elliptical corner).
- Evidence: analysis/quick-scan-v1.2.6, analysis/autofillet.

## 1.2.5 — 2D Sketch: Auto Fillet mirrors QUICKSURFACE exactly

Measured in QUICKSURFACE 8.0.128 on the same mesh (analysis/corner-sweep-2026-11-19) and copied:

- Corner point decides: Auto Fillet and Fixed Size Fillet round a corner only when the painted area contains the corner point (where the two lines cross). Otherwise they join the lines sharp, however much of the scan round was painted. 1.2.4 used its own 25 % round-coverage threshold instead.
- Radius: the least-squares tangent arc over the section points that lie on the arc, between its tangent points. The whole section round is used, painted or not. The results match QUICKSURFACE:

  | Corner | Quick Scan | QUICKSURFACE |
  |---|---|---|
  | R5 round | R 5.0040614 | R 5.004061 |
  | 3 × 9 elliptical | R 4.5652523 | R 4.565252 |

- Always an arc: a corner that is not circular gets its best tangent arc, as in QUICKSURFACE. 1.2.4's tangent blend curve and chamfer line are removed.
- Undo: a fillet between two separate lines is two undo steps, the join and then the fillet, as in QUICKSURFACE. A fillet between lines already joined, a Corner Trim and a sharp join are one step each.
- Preview: the held sweep's preview now updates the moment the area reaches the corner point. Before, it could show a sharp join that release then replaced with a fillet.
- Kept as before: a sweep over the line ends alone joins sharp. A sharp scan corner is joined sharp; QUICKSURFACE leaves a 0.000134 mm fillet there. Stray scan spikes are set aside; when they are a large share of the round, the result waits for Accept or Discard.
- Hints: Auto Fillet reads "Hold left mouse down and paint over the corner point to get an automatic fillet…", as natively; Fixed Size Fillet says the same.
- Evidence: analysis/corner-sweep-2026-11-19, analysis/quick-scan-v1.2.5. A new GUI test fits the lines by Fit Line brushing (Instant Fit), sweeps both corners and matches the two native radii to within 5e-7 mm.

## 1.2.4 — 2D Sketch: Corner Trim swept selection and Auto Fillet from the scan

- Selection: Corner Trim, Auto Fillet and Fixed Size Fillet select by sweeping. Hold the left button where you press, move up and across: the whole area fanned from the press point fills at once (not only the cursor's track), in any direction, and the lines, arcs and open curves it crosses are found exactly. With more than two pieces in the area, the pair that makes the closest corner is taken; the rest are left alone. A corner already made is passed over.
- Corner Trim: joins two lines that stop short, overshoot or cross, and a line with an arc, at their exact crossing, with no gap or duplicate; one undo step.
- Auto Fillet reads the corner from the scan section between the two lines, as QUICKSURFACE does. The round's radius is the tangent least-squares fit to the section's own points (mesh vertices and edge crossings). On the same test mesh Quick Scan reads R 5.0040614 mm and QUICKSURFACE 8.0.128 reads R 5.004061 mm. A sweep over the line ends alone, leaving the scan round unpainted, joins the lines sharp, as in QUICKSURFACE; sweep over the round as well to fillet it.
- Beyond QUICKSURFACE: a non-circular corner becomes a tangent blend curve fitted to the scan, and a straight one a chamfer line (QUICKSURFACE's Auto Fillet says it does not work on freeform curves). Scan noise and stray spikes are set aside; when the scan only weakly supports the shape, the result is shown with Accept and Discard instead of being applied.
- Preview: the selected pair, the ends that will move, the dashed result and the scan points it was read from are drawn while the button is held.
- Evidence: analysis/corner-sweep-2026-11-19 (QUICKSURFACE captures), analysis/quick-scan-v1.2.4.

## 1.2.3 — Launch polish: startup screen, installer and website

- Startup: Quick Scan opens with a branded loading screen (logo, version, progress bar) while the workspace loads, instead of an empty window. The main window appears once it is ready; on a start-up failure, or after 15 s at most, it appears at once so nothing is hidden.
- Installer: a dark wizard matching the app, with a welcome page, new artwork drawn at 100–250 % display scaling, and a clearer finish page. Install location, per-user default, shortcuts, file association, in-app update and uninstall are unchanged.
- Website: a new project page (GitHub Pages) whose Download button links straight to the latest installer and shows its version, size and SHA-256, with install steps, the SmartScreen explanation, system requirements and an FAQ.
- Build: the 1.2.1 lockfile listed meshoptimizer as 1.2.1 (the version bump had replaced it too), so `npm ci`, CI and the licence check failed on that release; it is 1.2.0 again.
- 1.2.2 was a local build only and was not published; its splash minimum counted from window creation, so under heavy load it could flash. It now counts from when the splash is visible.
- README: limitation notes brought up to date (freeform surfacing and stacked sections exist now; early 0.0.x wording removed) and a current screenshot.

## 1.2.1 — New Freeform: joins on a cage with a crossed quad

- Joining: a point join was refused ("This move would fold a quad") on any cage that already had a quad crossed on itself anywhere, however far from the join. Only a quad the join itself crosses or turns over is refused now. Found on a user's impeller cage, where two tab corners would not join.
- Quick release for testing: the focused tests, type check, build and packaged smoke test ran; the full suite runs with the next version.

## 1.2.0 — New Freeform: joins, displays and a sound surface

- Joining: a point dropped on another now joins across a slope (the depth allowance grows with the drag instead of a fixed 1 mm band); quads drawn in opposite directions join, one part being turned to fit, in point and side joins, D-pull welds, Add face, Close 4-sided hole and Bridge.
- D handle: the join the ring shows while a pull is held is the join made on release; a pull dragged back over its own quad is refused ("Pull outward to add a quad"); the handle shows on every boundary edge at a low viewing angle.
- Rectangle tool: a corner landing on an open point of the surface joins to it (within the 11 px join band).
- Refused instead of made: a join that would fold the dragged quad over its neighbour, or lay two quads on one another ("This move would fold a quad").
- Displays: a new quad always faces the viewer, whichever way it is drawn, so Shaded, Tolerance and Zebra show its front; a transparent surface keeps its front finish and its Zebra stripes.
- Editing a control surface: points and edges are drawn and picked on the surface being edited, not on a finished body some quads behind it.
- Undo and Redo: Undo back past the first quad and Redo return the surface to the editor instead of leaving a finished body that cannot be edited.
- Don't move neighbours with Snap Mode on: the snap is part of the same move, as measured on the reference app; on a curved scan the surface round the dragged point moves 0.23 mm where it moved 0.73.
- Finished CAD: a joined cage with a T join or notch is sampled more finely and sewn (four patches with three shared seams and under 0.02 mm from the edited surface, where it had no shared seam and stood 0.38 mm off).
- Evidence: analysis/quick-scan-v1.2.0, analysis/freeform-refine-2026-11-18.
## 1.1.98 — 2D Sketch: full audit, agent sketch tools, stability

- Audit: every sketch button was driven on the sheet (create, modify, constraints, display, keys); each draws or changes what it should, Ctrl+Z / Ctrl+Y round-trip it, Esc part-way leaves nothing, and every relation changes the solve when applied and when removed.
- Fixed: Ctrl+Z right after a Fillet or Chamfer (the radius field had the focus and kept the key) now undoes it; Esc now closes the Project prompt.
- Agent tools (MCP): reverse.sketch.mirror, .pattern, .spline (add, remove, rebuild, end direction), .select (selects in the open editor, the status bar saying the assistant picked them) and .analyse (deviation from the scan within a tolerance, true curvature, loose ends, regions, solve), through the same geometry as the panel. Agent steps are labelled "Agent:" in the undo history.
- Stability: every sketch tool refuses a piece with a non-finite position (a damaged file) by name instead of copying it, and the curvature reading never throws on bad spline knots.
- Pattern: the default spacing starts just clear of the selection (about 1.2 × its size) instead of up to 3.3 ×.
- Evidence: analysis/quick-scan-v1.1.98.
## 1.1.97 — 2D Sketch: Pattern panel, curvature comb, spline editing

- Duplicate → Pattern…: linear in two directions (X, Y or a picked line), circular, angular and along a curve by true arc length, with a dashed live preview, draggable spacing arrows, mm/inch fields, Accept and Cancel, one undo step.
- Display → Curvature: the comb is drawn from the true curvature, evenly by arc length, with Options for scale, density, maximum length, signed teeth, noise filter, an offset reference line and a smallest-radius label; it breaks at corners and has no teeth on lines.
- Spline: right-click while drawing offers Finish, Close and finish, Remove last point and Restart; a double-click finishes. Right-click on a spline offers Modify, Add point here, Remove this point, Rebuild…, Fixed, Construction and Delete. End tangent handles set the direction by drag (snapping upright), and a double-click frees it; hand-set ends now survive the solver.
- Evidence: analysis/quick-scan-v1.1.97.
## 1.1.96 — 2D Sketch: Corner Trim, Mirror, angle sectors and live tolerance

- First public build of the 2D Sketch work below (1.1.95 was built but not published).
- Corner Trim's held stroke is drawn in its opaque grey again; 1.1.95 had made it slightly see-through, which the corner paint browser check caught.
- Evidence: analysis/quick-scan-v1.1.96.

## 1.1.95 — 2D Sketch: Corner Trim, Mirror, angle sectors and live tolerance

- Corner Trim has its own icon (two sides joined by a rounded corner) and a brush: a ring follows the cursor, the ends it would take are ringed, and the result is previewed while the button is held. Release commits it as one undo step; Esc cancels.
- Corner Trim now joins lines, arcs and open curves in any pair at their exact crossing nearest the painted ends. Far ends never move, and curves keep their shape.
- Auto Fillet fits the whole rounded corner from the scan (robust to stray points) at acute, square, obtuse and nearly straight corners. It refuses a blend that is not circular instead of guessing, and the panel shows the fitted radius and RMS.
- Construction lines, circles and arcs are drawn dotted at any zoom.
- Mirror: select pieces, press Mirror, then click any line, a construction line, a sketch axis or a plane trace. The copies are previewed and added on Accept, at any distance from the line. Selecting one construction line with the pieces still mirrors at once.
- Angle dimensions follow the cursor: the angle, its supplement or a corner's reflex angle, with the arc and number live. The sector is kept when the number is moved later.
- Display, Analysis colours each portion of the sketch green within tolerance and red outside (or a gradient), measured against the section. Options set the tolerance in mm or inches; a legend and min/max/mean/RMS are shown.
- Evidence: analysis/quick-scan-v1.1.95 and analysis/sketch-overhaul.

## 1.1.94 — Safer in-app updates

- "Restart to update" no longer starts the installer while Quick Scan is still open. The installer used to close Quick Scan by force, even after "Keep working" at the unsaved-changes prompt. It now starts only once Quick Scan has really quit; keeping your work open cancels the install and leaves "Restart to update" ready.
- Preferences carry over to an updated version: the first launch of a new version copies the newest older version's preferences (never a newer one's, never recovery checkpoints, never over an existing profile).
- README: an Updating section, and the early-release notice now matches 1.x.
- Evidence: analysis/quick-scan-v1.1.94.

## 1.1.93 — D-handle joins, neighbour moves, line selection

- A D-handle pull dropped on another boundary joins it, as QUICKSURFACE does: each new corner within the capture band welds, with Merge and the ring showing while held. Paired with a QUICKSURFACE held drag; faces identical, poles within 0.004 mm.
- Moving a point never drags other control points by distance any more. As in QUICKSURFACE, Control Net on moves only the picked points; Control Net off with "Don't move neighbours" corrects only the quads round the picked point (was the whole cage, rippling outward). Paired on a 5 × 5 grid to 5e-7 mm.
- Double-clicking an edge selects the whole row through bends of up to 45° at each point (was 25°), so curved sides select in one go.
- Evidence: analysis/quick-scan-v1.1.93 and analysis/side-joins-2026-11-17.

## 1.1.92 — Join reach and ring, concave hole closing

- New Freeform joins from further away: a dragged boundary point captures another within 11 screen pixels, as QUICKSURFACE does (measured with held drags at two zooms; was 5), and a ring is drawn round the point it will join while a release would join. A corner of the dragged point's own quad no longer blocks the move.
- Close 4-sided hole closes a hole with one corner bent inward, as QUICKSURFACE does; crossed or collapsed holes are still refused.
- Evidence: analysis/quick-scan-v1.1.92 and analysis/side-joins-2026-11-17.

## 1.1.91 — Seam joins, no rebuild after every quad, window close

- New Freeform joins two strips side to side as QUICKSURFACE does: a side dragged onto another welds one end, and each remaining seam point dropped on its partner welds. A drop under 2 px from where the point was grabbed was treated as a click and discarded; it now welds. With Control Net off, the welded point stays where it was dropped on the surface (it was 0.97 mm off). Paired with fresh QUICKSURFACE held drags; the middle weld matches its poles to 1.2e-7 mm.
- While a control surface is edited, its CAD body is built when the editing pauses (2.5 s), when the editor closes or before an export, not after every quad. Rebuilds reuse unchanged block faces and measure each face's area once.
- Closing the window with unsaved work asks Close without saving / Keep working; the close was silently ignored before.
- Evidence: analysis/quick-scan-v1.1.91 and analysis/side-joins-2026-11-17.

## 1.1.90 — Selected four-sided hole closure

- Close a complete selected four-edge opening even when it touches another boundary at one point. Preserve its existing poles, surrounding faces and creases; retain collapsed, crossed, folded and overlapping-quad rejection. The reported local six-face case matches fresh QUICKSURFACE closure.
- Carry forward the uninstalled 1.1.89 candidate: consistent capture between drag preview and release before Closest Point projection, the observed Ray Projection point join with Control Net off and Don't move neighbours on, and independent valid fan repair beside an asymmetric one-quad/two-quad point junction.
- Keep existing capture radius/depth safeguards and face-winding repair refusal. Full native snapping thresholds, arbitrary branching/joins and visual parity remain under investigation. Evidence: analysis/quick-scan-v1.1.89 and analysis/quick-scan-v1.1.90.

## 1.1.89

- Keep boundary capture decisions consistent between drag preview and release before Closest Point projection; retain the existing screen capture radius and depth guard.
- Allow the native-observed Ray Projection point join with Control Net off and Don't move neighbours on; preserve non-contact ray dragging.
- Repair an independent valid fan beside an asymmetric one-quad/two-quad point junction, retaining its warning and the face-winding safety guard.
- Fresh QUICKSURFACE comparisons, regression and packaged workflow evidence: analysis/quick-scan-v1.1.89. Broader ray/edge joins and exact native zoom thresholds remain under investigation.

## 1.1.88 — Quad connectivity and object Merge

- Object Tree multiselection now exposes Merge for editable Freeform objects. It combines their cages without proximity welding, preserves coordinates, winding and creases, and participates in global Undo/Redo and project persistence. Unsupported dependencies and incompatible evaluation settings refuse atomically.
- Close 4-Sided Hole rejects collapsed or folded closure faces. D extensions reject inward coplanar overlaps and new faces folded by mesh projection, retaining a recoverable preview during the same drag.
- Shared-edge welding, subsequent editing, Undo/Redo and saving/reopening are checked by source and packaged workflows. Full QUICKSURFACE equivalence remains incomplete; arbitrary/ray contacts, camera-dependent capture, global intersections and complex repair remain documented limits. Tolerance-color mapping is unchanged.

## 1.1.87 — Surface-point snapping and visible tolerance scale

- Closest Point release with Control Net off projects the visible surface anchors through their local limit response. It no longer mistakes a pole on the scan for a surface point on the scan. Free movement, explicit surface fitting, contact joining and undo remain separate.
- Show the native-style vertical tolerance scale beside the viewport, with signed thresholds and explanations for off-scale and reverse-side appearance. Keep Mesh Display, Opacity and Offset when closing and reopening Edit Surface in the same session.
- Reproduced 0.138 mm and 0.765 mm shared-anchor gaps in the saved aerosol example. Six actual pointer trials release within numerical precision, with exact Undo restoration. Full native curved surface and visual equivalence remain under investigation.

## 1.1.86 — Control surfaces independent of scan fitting

- New manual Freeform patches follow their control points, including nonplanar corners. Placing/snapping points no longer silently fits the evaluated surface to the scan. Existing projects keep their shape; Use control surface provides an explicit undoable conversion, and Refit to tolerance remains explicit.
- Keep the evaluated control surface and measured tolerance stable while CAD builds. Reuse unchanged surface buffers and signed-distance cells; prepare live charts asynchronously and reuse immutable CAD face areas.
- Native aerosol geometry comparison, nonplanar B-spline STEP round trip, native joining/repair cases and installed project/history checks pass. On the saved 124-quad production trial, first motion improved from 319 to 50.6 ms; median movement was 16 ms. Control-surface release first paint was 40.1 ms; stable completed CAD remained about 4.5 s. Full QuickSurface parity, every-frame response, curved multi-patch agreement and exact visual matching remain incomplete.

## 1.1.85 — Measured gradients before quad placement

- Show the evaluated, measured candidate surface while positioning the fourth corner or a rectangle, before committing the new quad.
- Sample regular tolerance charts during D-handle and point movement, independently of CAD conversion. Reuse unchanged cells and render smooth per-pixel color interpolation without adding geometry to the CAD model.
- Completed CAD measurements remain separate from preview measurements. Background CAD conversion and exact QuickSurface curved color placement remain under validation.

## 1.1.83 — Local live freeform evaluation

- Reuse subdivision connectivity during pointer movement and recalculate only affected subdivision and limit masks, including neighboring smooth/creased surface dependencies. Unchanged evaluated points keep their exact coordinates and cached measured deviations.
- Retain surface and selection shader materials through dragging, avoiding repeated shader/program setup. Topology changes, winding, creases and Undo receive a distinct evaluation plan.
- Full QuickSurface parity and instant completed large-part CAD analysis remain incomplete.

## 1.1.82 — Stable tolerance gradients after quad extension

- Keep measured CAD color charts when tessellation differs from its surface by less than the requested mesh chord; a tiny discrepancy on one face no longer changes the whole part to triangular color interpolation. Actual CAD probes and reported distances remain unchanged.
- Reuse exact-coordinate deviation measurements across local edits, with bounded storage owned by each reference scan. Scan replacement, winding and alignment changes invalidate those measurements.
- Compared the same native Lego scan and six-quad cage at matching front-view scale. Native gradient placement remains imperfect; instant large-part completed analysis remains unfinished.

## 1.1.81 — New Freeform editing responsiveness

- Commit quad edits and Undo/Redo immediately while CAD rebuilds in the background; coalesce pending revisions and reject stale surface colors.
- Remove repeated whole-body edge lookup for rectangular freeform CAD faces, preserving connectivity and seam checks.
- Blend live and fallback tolerance sample colors consistently; bound synchronous preview queries on large cages while retaining full finished CAD measurement.

Full QuickSurface parity and instant large-part finished analysis remain incomplete.

## 1.1.80

- Tiled tolerance color charts support large manual freeform parts, including the saved 100-quad / 1600-CAD-face case, with gradual measured color fades.
- Reuse measured charts when only the tolerance threshold changes; geometry and reference changes still invalidate measurements.
- Reduce redundant CAD sampling and coordinate extraction on known rectangular freeform faces while preserving CAD tessellation, statistics and trimmed-face checks.

## 1.1.79

- Complete single-edge contact welds both boundary endpoints in one correction, matching the saved native aligned-edge result.
- Tolerance interpolates colors on regular samples of eligible CAD faces, producing gradual curved bands while retaining the original CAD geometry and numerical statistics.
- Unsupported color charts retain measured adaptive refinement, now in the worker so it does not block viewport input.

## 1.1.78

- Closest Point duplicate-handle and vertex/edge drags move freely off the scan while held and snap on release, following native observations.
- Measure the lifted preview during dragging and preserve snapping when release occurs outside the scan silhouette.

## 1.1.77

- Repair the native-observed 9- and 12-face irregular boundary fans.
- Repair supported fans beside three-way point-only junctions while retaining unresolved junction geometry and its warning.

## 1.1.76

- Preserve input orientation for open reference scans, including curved OBJ sheets; retain closed inside-out correction.
- Repair adjacent irregular boundary fans together using the native-observed shared strip.
- Refine measured tolerance colors across curved references without moving the CAD surface or biasing CAD-sample statistics when display thresholds change.

## 1.1.75

- Fit curved Closest Point contacts after joining, following observed point/chain and Control Net behavior. Keep captured targets through release when the fitted preview covers their original poles.
- Repair observed seven/eight-quad irregular boundary fans, including a nonplanar eight-quad case.

## 1.1.74

- Repair supported irregular boundary fans with interior or boundary creases while retaining the original crease edges.

- Preserve crease connectivity during native-observed point and boundary-chain joining.
- Retain the measured tolerance material and shader across hover/selection redraws, avoiding repeated GPU program disposal.

## 1.1.73

- Extend irregular-boundary repair to the native-observed five- and six-quad fans.
- Repair supported boundary components alongside point-only junctions, retaining the unresolved junction and its warning.

## 1.1.72

- Match native evaluated point and corner dragging with Closest Point snapping enabled.
- Allow the observed snapped point contacts to preview and merge shared boundary vertices with Control Net off.

## 1.1.71

- Repair multiple irregular boundary points on a connected surface using native-observed sequential boundary strips.
- Extend repair through regular boundary rows to corners while preserving shared topology and atomic failure behavior.

## 1.1.70

- Allocate complete surface normals when finished CAD replaces a smaller tolerance preview.
- Retain measured analysis geometry and GPU buffers across hover/selection instead of rebuilding them.
- Preserve physical deviations and invalidate cached geometry when data or tolerance changes.

## 1.1.69

- Keep resolved New Freeform tolerance measurements visible during hover and selection.
- Measure the current surface preview while finished CAD loads, including Snap OFF and non-refit surfaces.
- Give selected edges and face boundaries bright screen-space highlights with dark contrast outlines.

- New Freeform repairs independent irregular boundary regions together, including mixed three/four-face patterns.
- Multi-region repair stays atomic: unsupported adjoining or folded regions retain the complete original cage and history.

# 1.1.67

- New Freeform shows the reverse side of clockwise native cages in orange in Shaded and Zebra.
- Tolerance shows the reverse side in neutral gray while retaining signed measurements and thresholds.
# 1.1.66

- New Freeform face-selection and smoothing brush symbols now follow the observed brush and circular-tool shapes.
- Shaded, Tolerance and Zebra use independently drawn spherical icons in the existing display positions.

# 1.1.65

- Direct point dragging with Control Net off, Snap off and Dont move neighbours preserves neighboring evaluated surface anchors using the measured five-step correction.
- Boundary-point Merge now follows that evaluated movement and preserves precontact anchors, including final seam closure.

# 1.1.64

- Manual New Freeform open boundary chains preview and merge one contacting endpoint while preserving selected edges and shared connectivity.
- Empty-selection contextual Delete dismisses without creating history.

## 1.1.60 — Irregular boundary repair

## 1.1.63

- New Freeform boundary-point contact merges shared topology with four evaluated-surface preservation corrections, matching three native seam stages.
- Direct control-net point drags show Merge within the measured five-pixel capture band; cancellation and history remain atomic.

New Freeform identifies irregular boundary points and repairs the isolated, uncreased three- and four-face patterns measured in QUICKSURFACE. Repairs add the observed two-quad boundary strip, preserve history and project persistence, and refresh finished-CAD tolerance. Unsupported or degenerate configurations leave geometry unchanged. Full drag-to-Merge equivalence remains open.

## 1.1.62 — 2026-11-15

- New Freeform Smooth uses the native-observed 10% neighbour step and processes the whole cage when nothing is selected; selected edits retain their selection.
- Snap to Mesh is available without a selection and applies the same five limit-surface corrections to all poles.
- Manual Split adjusts regular adjacent control rows by one third toward their continuation, matching two saved native refinements. Shared API splitting, Auto Freeform and creased/extraordinary fallback behavior are unchanged.
- Paired Smooth, snap and repeated Split geometry, independent finished-CAD tolerance, Undo/Redo and persistence checks pass. Full Merge, irregular/creased Split equivalence and remaining visual differences remain open.

## 1.1.61 — 2026-11-15

- New Freeform Boundary selection picks the connected visible perimeter; right-click adds another perimeter and empty Boundary clicks clear selection without starting an edge marquee.
- Bridge Edges remains available for multiple selected edges and reports a connected single-chain refusal in a modal dialog, preserving geometry, selection and history. Invalid topology still refuses atomically.
- Empty-viewport right-click now exposes the native-order five-tool floating toolbar.
- Verified against installed QUICKSURFACE 8.0.128. Closed-loop bridge output is not reproduced: tested native fixtures produced degenerate or disconnected faces. Complete Merge and remaining parity work remain open.

## 1.1.59 — Selected smooth-surface snapping

Snap to Mesh applies five selected limit-anchor corrections and holds unselected poles fixed independently of Control Net and neighbour drag settings. Native point/chain coordinates, finished-CAD tolerance, contextual snap, Undo/Redo and persistence pass paired checks. Native deformation/refinement comparisons are recorded; full merge remains incomplete.

## 1.1.58 — Complete Freeform deletion and Undo measurements

Deleting the entire cage retains an editable empty feature. Undo restores the cage, selection and finished-CAD tolerance analysis. Empty geometry reports no surface to measure; save/reopen and four-corner recreation pass. Full tests, packaged and installed checks passed.

## 1.1.54

- Retain the measured Freeform drag preview and the quad guides while rebuilding the finished CAD after release.

## 1.1.53

- Paint Tolerance on the same refitted Freeform preview shown during supported D-handle and vertex drags, and keep the boundary, internal quad lines and active entity distinct.
- Reject drag positions that would fold a refitted quad. Leave the previous surface and its history intact when a blocked gesture ends.

## 1.1.52

- Refit eligible snapped sheets against dense scans using the tolerance in Edit Surface. Preserve the editable cage and verify CAD seams and deviation before accepting the fit.
- Keep quad points available in Solid, and show a finer projected surface with distinct Tolerance readouts while dragging and after the CAD rebuild.

## 1.1.51

- Keep the quad outlines visible while dragging. Preserve scan clipping and compositing as the camera changes.
- Paint Tolerance on a dedicated fine CAD tessellation, with edge-midpoint samples and a clear status when measurement fails.
- Refit eligible open snapped sheets as sewn cubic B-splines when the regular fit exceeds 0.01 mm. Verify seam counts and measured deviation before accepting the refit.

## 1.1.50

- Keep the cage strokes visible on the finished Freeform sheet in Solid with edges. Pick along the same visible curves and keep the raw cage when Control Net is enabled.
- Hide the original CAD body edges during editing. Bring the starting mesh offset closer to the reference control's observed position.

## 1.1.49

- Show finished CAD in the stable Shaded Freeform viewport. Provide Solid, Solid with edges, and Transparent surface views.
- Add separate mesh offset and mesh opacity controls for the scan behind the edited sheet. Keep the scan used by snapping and deviation in its measured position.
- Refine Right-view Shaded lighting and keep the primitive offset menu label and numeric input readable.

## 1.1.48

- Add New Freeform boundary offsets against reference planes and tolerance-based offsets against geometric primitives.
- Use local limit-surface facets for primitive offset directions at twisted boundary corners.
- Measure the visible Freeform preview during manipulation and the finished CAD after rebuilding. Add RMS and align signed scale labels with their color thresholds.
- Match the verified Edit Surface deviation sign and color bands. Use a calibrated Zebra projection on finished CAD normals and soften side-on Shaded lighting.

## 1.1.47

- In Snap Mode, fit the new split boundary anchors to the mesh while preserving existing poles. The linked CAD body rebuilds from the edited cage.

## 1.1.46

- Keep the existing single-argument scan placement callback when Add face is placing a new pole.

## 1.1.45

- Add the signed Offset Quad Surface command using the reference corner-normal rule. Preserve the offset through CAD rebuild and keep pointer snapping available.

## 1.1.44

- Add four-point and rectangular face placement, brush face selection, and brush smoothing to Edit Surface.
- Clear all faces from an active cage from Commands, with confirmation and Undo.
- Rebuild Convert to CAD bodies from subsequent edits of the original Freeform cage.

## 1.1.43

- Put shared Edit Surface tools in their reference slots and add the Commands menu for visibility and hole closing.
- Record conversion in the main Undo/Redo history.

## 1.1.42

- Convert the editable cage into a separate verified CAD body while retaining the original snapped Freeform in History.

## 1.1.41

- Pick the nearer Freeform pole or edge when projected targets overlap. Bring common Edit Surface tools closer to the native order.

## 1.1.40

- Follow the scan hit under the cursor for a snapped single-pole drag in Control Net mode.

## 1.1.39

- Add bounded normal-ray projection for New Freeform surface samples and a lightning glyph for Auto Freeform in the ribbon.

## 1.1.38

- Keep hovered and selected face boundaries visible across New Freeform display modes.

## 1.1.37

- Show mesh hits, placed corners and the forming boundary while creating the first Freeform quad. Reject repeated corner clicks and make shaded quad outlines dark.

## 1.1.36

- Recover open snapped Freeform surfaces with excess unsewn boundary using CAD cells with shared edges.

## 1.1.35

- Light Shaded New Freeform surfaces, resolve coincident scan draw order, and add Surface Only inspection.

## 1.1.34

- Use the same finished CAD samples for the Tolerance map and range, and indicate whether the sampled surface exceeds tolerance.
- Tighten New Freeform Zebra spacing based on the registered sphere comparison.

## 1.1.33

- Measure New Freeform Tolerance against the finished CAD tessellation and include triangle interiors in the reported range.

## 1.1.32

- Cancel snapped New Freeform drags when a moved point has no valid mesh projection.

## 1.1.31

- Add Pass / Fail tolerance colouring and apply tolerance bands to interpolated signed distances.

## 1.1.30

- Add signed tolerance mapping and reflection stripes to New Freeform.

## 1.1.27

- Simplify Edit Surface tools and improve dark theme display and visibility icons.

## 1.1.26

- Open an existing New Freeform cage directly from History, body maker or face Edit actions. The new-command path still starts a new cage.
- Start Control Net off on the observed QUICKSURFACE test cage, with the raw control polygon available through its toggle.
- Make surface-mode Snap to Mesh and Horizontal/Vertical Align move the visible limit-surface anchors through the pole-response solver, with neighbour movement honored.
- Retain the scan snap projector through selection redraws to avoid repeated full-surface resampling. Preserve the dark theme and AI workspace.
- Exact native numerical snapping, display modes, dense-cage performance and the full 100 paired interactions remain under comparison.

## 1.1.25

- In New Freeform surface mode, direct vertex and multi-vertex dragging now converts the requested surface-anchor movement into the pole movement required by the limit surface. Neighbour falloff is included in the conversion.
- Place the drag plane and rotation/scale manipulator at the visible surface anchors when Control Net is off. Control Net-on editing still acts on the raw poles.
- Keep the dark Edit Surface panel and AI workspace. Exact QUICKSURFACE 8 gesture and geometry parity remain under comparison.

## 1.1.24

- New Freeform: Shift-click removes a selected entity, and Shift rectangle selection subtracts enclosed entities while Ctrl rectangle selection adds them.
- New Freeform: Alt-drag extends a boundary edge when the D handle is hidden, using the existing edge extension geometry and preview.
- Retained the dark Edit Surface theme and AI tab. QUICKSURFACE 8 modifier parity and the broader geometry comparison remain under test.

## 1.1.23

- Add the missing New Freeform surface display strip from the reference Edit Surface panel. Shaded is shown as the current mode; tolerance, zebra/shadow and display options are clearly disabled until their editing behavior is implemented.
- Add Mesh Display Offset, shading and level placeholders in the reference order, retaining the working Surface Transparency slider.
- Add Symmetry plane and help placeholders, with explicit planned labels and a footer layout that stays reachable in short windows. Preserve the Quick Scan dark theme and AI tab.

## 1.1.22

- Make the New Freeform D handle translate copied boundary endpoints together, matching two consecutive saved QUICKSURFACE pulls on the same sphere cage.
- Keep the contextual Extrapolate gesture on its separately observed outgoing face-tangent path. Both gestures retain live previews, selected new edges and undoable commits.

## 1.1.21

- Match the saved QUICKSURFACE edge pull's equal travel at both endpoints by normalizing each outgoing face tangent before extension.
- Average normalized tangent directions at shared boundary vertices so a longer adjacent cage edge does not bias a multi-edge pull.

## 1.1.20

- Widen the New Freeform right-click Selection submenu so every mode label fits its own 20-pixel row.
- Prevent label wrapping and pointer overlap when the submenu is constrained by a small window. Verify all six modes by real pointer input.

## 1.1.19

- Let a visible sloped face's boundary edge be selected throughout its seven-pixel pick band, including a few pixels inside the face.
- Apply the matching depth allowance to nearby control points, with camera zoom included in the pixel-to-world conversion.
- Track the hit face's ownership, keeping a vertex behind a separate foreground face unselectable even when that face is closer than the pixel-depth allowance.

## 1.1.18

- Make interactive New Freeform edge pulls follow each adjacent face's outgoing tangent. The same-cage normalized reference example reduces endpoint error from 1.134 to about 0.082 model units.
- Preserve the visible extension distance for oblique D-handle drags. Repeated pulls keep copied vertices welded, with Undo restoring each step.
- Exact pointer-to-model distance and native repeated-pull geometry remain unverified.

## 1.1.17

- Show the five contextual New Freeform tools only when right-clicking selectable geometry, matching the observed QUICKSURFACE edge and miss states.
- Give the New Freeform context menu the reference application's readable width, row height, text size and top placement while retaining Quick Scan's dark theme.
- Native D-handle extrusion and exact numeric geometry remain unverified; full New Freeform parity is incomplete.

## 1.1.16

- Stop New Freeform connected-edge double-click selection at significant 3D bends, matching the observed deformed two-quad QUICKSURFACE sphere cage while retaining straight-line selection.
- Keep Show Hidden available in the New Freeform right-click menu when no faces are hidden; in that state it closes the menu without changing geometry or selection.
- Exact bend threshold, native D-pull geometry and full interaction parity remain unverified.

## 1.1.15

- Give New Freeform a warmer, matte reference scan with a temporary opacity suited to surface editing; restore the prior scan presentation when the editor closes.
- Keep the scan solid while placing the first four freeform corners, then show the completed patch over the scan during editing.
- Same-model numeric geometry, all selection modifiers, Control Net behavior and full interaction parity remain unverified.

## 1.1.14

- Restore New Freeform selection across Undo and Redo, including Crease and repeated boundary duplication.
- Match the observed additive right-click edge selection on the reference sphere.
- Allow zero Drag Strength and keep a zero-strength edge drag out of geometry history.
- Size the dark contextual menu and five-icon toolbar closer to QUICKSURFACE.
- Temporarily show the reference scan with warm neutral, faceted shading in New Freeform and restore the prior appearance on close.
- Native-equivalent geometry, all contextual states, viewport color and opacity, snapping and deviation accuracy remain open; no full parity claim.

## 1.1.13

- Add enclosed box selection with filters, cancellation and additive modifier behavior.
- Suppress the D handle when its anchor is occluded by foreground cage geometry.
- Preserve hidden faces during topology-preserving edits.
- Retain Control Net choice across editor reopen within the session.
- Remove a redundant toolbar action and arrange the 18 main tools more compactly.
- Full paired-model, numerical and performance parity remains incomplete.

## 1.1.12

- Match the observed five-command contextual toolbar while retaining the dark theme.
- Add Manipulate/Extrapolate modes, selected Smooth (Q), and one-shot Snap to Mesh with Undo.
- Retain the floating toolbar on hover Escape and fit expanded tool rows inside the panel.
- Native numerical equivalence and 120/100 paired acceptance remain incomplete.

# 1.1.11 — Surface-mode picking and contextual refinement (unreleased)

Control Net OFF retains sampled surface boundaries/seams and visible anchors, with matching picking. D follows the displayed edge and live extension preview. Main context menu supports keyboard navigation. Contextual Increase Resolution and Ctrl+R use the shared subdivision operation; shortcut recovers correctly after rebuild/Undo. Six related fixes; dark theme and AI preserved. Exact native inverse anchor editing, remaining floating-icon meanings and full120/100 parity remain open.

# 1.1.10 — Connected-edge selection and duplication (unreleased)

Double-click follows regular quad-net lines; boundary selections retain a D handle on the clicked segment. Dragging extends selected segments as one welded row, keeps new outer edges selected for repeated pulls, and shows a copy cursor over the handle. Dark theme and AI retained. Complex poles, exact native timing and full numerical parity remain unverified.

# 1.1.9 — Dark freeform workspace and selection refinement (unreleased)

Restore Quick Scan theme inheritance in Edit Surface, Auto Freeform and contextual controls. Add bounded side-popup manipulator frames, preserve their disabled inspection with Snap ON, and cache topology between unchanged frames. Existing AI code/settings preserved. Native Control Net, Feature aligned and full120/100 parity remain incomplete.

# 1.1.8 — Freeform panel and manipulator refinement (unreleased)

Light freeform panels with compact two-row tools, rectangular sliders and aligned inputs; separate repositioned contextual toolbar/menu; Boundary selection; Snap-dependent World/Screen/Local frame controls; constrained translation, rotation and scale handles; Auto header close and persistent initial Surface Display group. Existing geometry operations/history remain connected. Original vector assets.

Known gaps: exact native toolbar mappings, planar manipulator handles, local frame/ring parity, Control Net representation, manual Zebra/deviation, Feature aligned reconstruction, performance and full 120-model/100-interaction comparisons remain incomplete. No full parity claim.

# 1.1.7 — Freeform visual and display refinement (unreleased)

Compact original command icons and context grouping; Auto target/preview/footer layout; shaded/deviation icon group; manual Control Net and transparency; white boundary feedback. Native manipulator, Feature aligned and full parity remain incomplete.

## 1.1.6 — Auto Freeform correction batch

- Use local adaptive splitting for snapped CAD conversion instead of increasing global subdivision; the captured Lego cage now converts to a valid sheet and STEP reads back valid. Topology, continuity, performance and exact native deviation parity remain incomplete; one tiny tessellation fault remains in the captured-cage validation.
- Require a successful current preview before Auto Freeform OK.
- Commit the exact previewed cage through the existing freeform creation command, without rerunning reconstruction.
- Allow closing a pending preview and discard its late result. This does not preempt synchronous cage generation or terminate the CAD worker.
- Keep the Auto Freeform panel scrollable and its controls reachable in short windows.

Local validation candidate; not yet installed or published. Full120-model/100-interaction acceptance is not achieved.

# v1.1.5 — Freeform selection submenu and picking reliability

Adds the contextual Selection submenu with checked modes, keyboard navigation and retained selection. Fixes picking after viewport layout changes before a rendered frame. Removes exactly repeated sample strips before freeform CAD interpolation, preserving all distinct samples.

Lego Basic remains blocked by wholly collapsed snapped patches; no valid full-model CAD or geometry/performance parity is claimed. Boundary selection and complete native feature parity remain incomplete. This is a local validation candidate, not an installed or published update.

# v1.1.4 — Freeform selection and picking

Adds Points only, Edges only and Point / Edge / Face filters, preserving existing selections when switching filters. Duplicate handles respect the active filter. Face picking follows the displayed subdivision surface rather than the raw cage polygon. Keeps the editor panel accessible at short window heights. Full native parity remains incomplete.

# v1.1.3 — Freeform context-menu correction

Preserves the manual editor increment from withheld local v1.1.2. Constrains contextual menus to the viewport, compacts command rows, and keeps overflow commands reachable. Adds small-window pointer regression coverage. Native workflow equivalence remains partial.

## 1.1.2 — Interactive New Freeform editing (partial parity)

- New Freeform now creates a real subdivision cage and CAD feature from four scan picks. Reopen existing freeform cages in Edit Surface.
- Select points, edges or faces directly; Ctrl adds/removes selections. Context commands include Split, Crease, Remove Crease, boundary-edge Bridge, Close 4-sided hole, Delete, screen alignment and temporary Hide/Isolate/Show Hidden.
- Drag selected geometry, or drag the boundary D handle to add a quad. Preview, Escape cancellation, Snap Mode and document Undo/Redo are connected to real geometry.
- Editor overlays remain plugin-owned, with shared CAD building and history. Manual edits to a surface generated from a sketch detach its generating sketch dependency.
- This is an incremental implementation, not full QUICKSURFACE parity. Exact contextual icons/tool modes, Local/World manipulators, native neighbour falloff, section clipping, display/deviation modes, general intersection checks, algorithm equivalence and the 120-model/100-interaction paired campaign remain incomplete. The editor's two-level triangle preview is not the final CAD B-spline tessellation. Deleting the last face is currently refused.

## 1.1.1 — Stacked sections between two planes in the view, and the coordinate grid back

Everything from 0.0.212 to 0.0.215 (local builds), released together.

- **Stacked sections (Create Sketch)** is now set up in the view.
  - A translucent box runs between two planes, its yellow arrow moving the bottom and its blue arrow the top, both at its centre and pointing apart.
  - Handles on its corners, sides and centre size it and move it, to isolate part of the scan or take in more. The scan inside the box is tinted orange.
  - Sections sets how many cuts: one on each plane, the rest evenly between, kept inside the box and flattened onto the sketch. They are re-cut live as anything is dragged or typed.
  - The sketch's own plane keeps a green arrow beside the box. It snaps to the bottom, middle and top sections, and the Sketch plane on: Bottom / Middle / Top buttons put it there in one click.
- **Outline Mesh with Stacked sections** gives the outline of the part between the planes, inside the box.
- **Coordinate System shows its grid again**, a fixed solid-line square about the origin, and Grid … draws over it only while Coordinate System is shown, as in QuickSurface.
- Two browser tests drive all this with the mouse as a person would (e2e-stacked-reference, e2e-stack-box) and now run in CI.

## 0.0.215 — The sketch's plane keeps its own arrow while stacking, and snaps to the stack's sections

- With Stacked sections on, the sketch's plane has its own arrow again, in green, just outside the box's side, beside the box's yellow (lower) and blue (upper) arrows.
- Dragged, it snaps onto the stack's bottom section, its middle or its top section once it comes within about 10 pixels of one.
- The panel's Sketch plane on: Bottom / Middle / Top buttons put it there in one click. The box's planes stay where they are.
- e2e-stack-box drags the green arrow to 0.3 mm short of the middle with the mouse and checks that it lands exactly on it, then that Top and Bottom put it exactly on those sections, with all ten cuts kept.

## 0.0.214 — Stacked sections' yellow arrow moves the box's lower plane

- With Stacked sections on, the box has its own lower plane. It starts on the sketch's plane, and its yellow arrow moves it the way the blue arrow moves the upper plane. Both arrows stand at the box's centre, one above the other, pointing apart.
- The sketch's plane (its big sheet) stays where it is: the cuts run between the box's two planes and are flattened onto it. The Offset field still moves the sketch's plane.
- The panel shows Lower plane beside Upper plane, both measured from the sketch's plane, and either can be typed.
- e2e-stack-box drags the yellow arrow with the mouse: only the lower plane moves, and the sketch's plane and the upper plane stay put.

## 0.0.213 — Stacked sections' box can be sized and moved

- The box between the planes has handles: a square on each corner, one on each side and one at its centre, halfway up the box. A corner moves its two sides, a side handle its own side, the centre the whole box, across the plane; sides never pass each other.
- The box isolates part of the scan: the cuts (or, with Outline Mesh, the outline) keep only what lies inside it, and only the scan inside is tinted orange. It starts on the part's own footprint, a little wider all round.
- Checked as a person would use it (e2e-stack-box): 2D Sketch from the ribbon, plane and offset typed, Stacked sections ticked, then handles dragged with the mouse — the cuts stop at a side pulled in, a corner moves its two sides only, the centre moves the box with its size kept, a middle-button orbit leaves the box alone, and unticking takes the box away. Both stack tests now run in CI.

## 0.0.212 — Stacked sections between two planes in the view; the coordinate grid shows again

- **Stacked sections (Create Sketch).**
  - Ticking it puts a second, blue plane in the view with its own drag arrow. The sketch's plane, with its yellow arrow, is the lower one. The two arrows point away from each other, one at each end.
  - The region between the planes is a translucent box with its edges drawn and the planes of the cuts across it. The scan inside the box is tinted orange, so it shows at a glance which part of the mesh the stack goes through.
  - Sections sets how many cuts (10 by default): one on the lower plane, one on the upper, the rest evenly between. They are flattened onto the sketch as reference points, as before.
  - Dragging either arrow, typing the upper plane's distance, or changing Sections re-cuts the stack live. Apply still re-cuts at once. Moving the sketch's plane leaves the upper plane where it is in the part.
  - The upper plane starts just inside the far side of the scan. The live re-cuts no longer add undo steps to the sketch.
- **Outline Mesh with Stacked sections** gives the outline of the part between the two planes, its two cut faces filled in so straight walls show. Before, Outline Mesh was silently ignored while stacking. Outline Mesh on a single section is unchanged.
- **Coordinate System shows its grid again.** The axes and grid at the origin were cut away by the camera's depth range whenever the part sat away from the origin; they now stay in view. The grid is a fixed, solid-line square about the origin sized to the scan, about 16 cells, no longer rescaling with the zoom. Grid … draws its own spacing over the same square, and only while Coordinate System is shown, as in QuickSurface.

## 0.0.211 — Align with several primitives at once, as in QuickSurface

- Align by Coordinate System was checked against QuickSurface 8.0.128 on 124 more set-ups, run in QuickSurface's own dialog and in Quick Scan's panel from the same saved project. The project holds one part with four planes (one a 30° chamfer), three cylinders, two spheres and two cones, turned to an arbitrary pose with small fitting errors. Copies of it tilt a cylinder 0.5–3° out of the base plane and move and tilt a side plane. The set-ups use several primitives in every row, in every order, with tiles and Flips. QuickSurface applied 120 of them (it greys the tiles for the other four, and so does Quick Scan). Before these fixes, 31 of the 120 came out in a different pose, up to 9 m off or turned. Now all 120 land in QuickSurface's pose (rotation within 1e-6, position within 0.001 mm). The tests that hold the 102 set-ups of 0.0.209 and 0.0.210 still pass.
- An axis lying almost along a plane: QuickSurface takes no crossing from an axis within about 0.57° of a plane (0.55° none, 0.6° a crossing 1.9 m away). Quick Scan had taken the crossing down to 0.2°, so a cylinder 0.4° off the primary plane put the zero 7 m away. The same limit applies to a plane nearly alongside a cylinder primary.
- A tertiary plane after an axis primary zeroes the axis where it crosses the plane, not at the plane's centre. One running alongside the axis cannot, and QuickSurface then moves the part not at all: it only turns it about the world origin. Quick Scan now does the same.
- A tertiary cylinder or cone after an axis primary zeroes the axis at the foot of the common perpendicular. One parallel to the primary's axis sets nothing, and the secondary's zero stands.
- A tertiary plane after a plane primary that cannot fix the one coordinate still open (a chamfer, or the secondary chosen again): QuickSurface keeps only the primary plane's own zero, and Quick Scan now does too. Before, it zeroed the chamfer's centre.
- A tertiary axis lying along the primary plane and running along the open coordinate sets nothing: the part is centred on the primary as with no tertiary. The primary chosen again as the tertiary is ignored.
- A plane secondary after a sphere or Origin primary starts on Top, as in QuickSurface. Before, it started on Front and the part came out turned.
- The secondary row works as QuickSurface's does when the primary changes. Its greyed tile is the primary's tile from when the secondary was chosen, so the primary's later tile can be clicked there (the secondary is then ignored). A new primary tile puts the secondary back on its starting tile, worked out from the primary's previous tile, and greys that previous tile. Choosing another primary feature starts it on Top or Z Axis, Flip off. A plane secondary starts on Front after a Top primary and on Top otherwise. The secondary's Flip stays when another feature is chosen there.
- A tertiary cylinder or cone after a secondary that turns the part has its tiles available when it stands well off the primary plane, as in QuickSurface. They turn nothing.

## 0.0.210 — Align with cones, spheres, points and the built-in planes and axes, as in QuickSurface

- Align by Coordinate System was checked against QuickSurface 8.0.128 on 49 more set-ups: cones, spheres, Origin, Top / Right / Front and X / Y / Z Axis in every row, cylinders tilted either side of QuickSurface's parallel limit, and point secondaries and tertiaries. They ran on a saved project with three cylinders, two spheres and two cones, on bearinghousing, on the tilted-planes fixture and on copies with cylinders tilted 4.99°, 5.01°, 10° and 30°. Before these fixes, 13 of the first 19 came out differently (up to 1243 mm, or turned); now all 49 give QuickSurface's pose and tile states. The 53 set-ups of 0.0.209 give the same results as before.
- A cone as the primary: zero along its axis is at the cone's apex, as in QuickSurface. Before, it was 6 to 16 mm off on the test cones.
- Two directions within 5° of each other count as running the same way, as in QuickSurface. Before, the limit was 0.2°, so a cone 1.5° off the primary cylinder turned the part about 44°.
- A secondary of the same sort running the primary's way (a cylinder or cone along the primary's axis, a plane parallel to the primary plane) is ignored, and the tertiary with it: the part lands on the primary alone. Its tiles are all greyed. Before, a tertiary sphere or cone after it still set the zero along the axis, up to 146 mm off.
- A sphere or a point (including Origin) can be the primary or the secondary, as QuickSurface lists every feature in every row. As the primary, its centre goes to the origin and the secondary turns the part as a primary on its own would; it has no tiles and no Flip. As the secondary, it sets the coordinates still open, and the tertiary turns the part about the primary.
- Top / Right / Front, X / Y / Z Axis and Origin can be chosen in every row.
- A cylinder or cone primary with a cylinder secondary that turns the part: zero along the primary's axis is at the foot of the common perpendicular of the two axes. With a plane secondary running alongside the axis, it is at the plane's own point. A tertiary point, when there is one, sets it instead, also for a plane secondary that crosses the axis.

## 0.0.209 — Align lands the part where QuickSurface does

- Align by Coordinate System was checked against QuickSurface 8.0.128 on 53 set-ups across basic_part, bearinghousing, machine_part, lego and a fixture with planes tilted about two axes. Each was set up in QuickSurface's dialog and in Quick Scan's panel, and QuickSurface's transform was read back from its saved mesh. All 53 now give the same pose (rotation within 1e-6, position within 0.001 mm), apart from two that only QuickSurface's own stale tile greying allows (below). Before these fixes, 15 of the first 25 came out differently.
- A primary on its own, plane or cylinder: QuickSurface keeps the old axis least along the primary's direction where it was, leaving out the axis the primary lands on, and Flip turns the part half round that axis. Quick Scan kept Y for Top and Right and X for Front, and turned a cylinder by the smallest rotation.
- A cylinder primary with a plane secondary: the coordinate along the axis is zero where the axis crosses the plane, as in QuickSurface. Before, it stayed at the cylinder's middle, up to 17 mm off.
- A secondary starts on QuickSurface's tile: Front for a plane and X Axis for a cylinder, cone or line, or Top / Z Axis when that one is the primary's own. Before, a cylinder started on Y Axis and the part came out turned 90°.
- Changing the primary's tile no longer moves the secondary. A secondary left on the primary's own axis is then ignored, and the part lands on the primary alone, as in QuickSurface. Before, the secondary jumped to another axis.
- Not copied: QuickSurface greys the secondary's tiles for the primary as it was when the secondary was chosen, and does not update them when the primary's tile changes afterwards, so there the primary's own axis can be clicked (and is then ignored). Quick Scan greys the primary's current axis.
- A plane opened from a QuickSurface project, or constructed, aligns on its own point and its normal, as QuickSurface does. Before, it was centred on the scan's box, up to 14 mm off, and Flip turned it about another axis.

## 0.0.208 — Align’s tertiary feature has QuickSurface’s tiles and Flip

- The tertiary feature in Align by Coordinate System has Top / Right / Front tiles for a plane and X Axis / Y Axis / Z Axis for a cylinder, cone or line, and a Flip that stays pressed, as QuickSurface 8.0.128 has.
- When the secondary runs the primary’s way (a cylinder and its end face), the tertiary turns the part about the primary: its normal or axis lands on the chosen tile’s axis, Flip on the negative side. The tile on the primary’s axis is greyed and the first available one is chosen. Checked against QuickSurface’s saved results on its controlled fixtures: the same transform with each tile, with and without Flip.
- Otherwise the tiles turn nothing, as in QuickSurface. They are greyed with no secondary, and for an axis after a secondary that turns the part; a plane’s stay available.
- With a primary and no secondary, the tertiary is ignored, as in QuickSurface: a plane, axis or point chosen there no longer sets any coordinate, and the part lands on the primary alone. A zero point with no primary still moves the origin. `align.datum` reports such an origin as ignored.
- The primary row shows its chosen tile pressed, as the secondary row and QuickSurface do.
- The `align.datum` command takes `originAxis` for the tertiary tile and Flip.

## 0.0.207 — Extract primitives and Align match QuickSurface on four test parts

- Checked against QuickSurface 8.0.128 on four saved test parts (basic_part, bearinghousing, machine_part, lego): the same wand regions, constraints, primitives and alignment, compared on the numbers QuickSurface saves and exports.
- A plane held perpendicular to another (by Auto Constrain or the constraint list) keeps its own fitted normal, turned square to the other, as QuickSurface does. Before, the normal was fitted again across the points, up to 0.008° off QuickSurface on bearinghousing.
- A plane’s point (the centre of its patch, used as the origin when a plane sets it) is boxed along the coordinate axis least along the plane’s normal, as QuickSurface does. A plane whose normal is within a few degrees of Y was 0.07 mm off on bearinghousing.
- Planes and cylinders are fitted on the marked vertices, each once, as QuickSurface does: a hole on machine_part lands on QuickSurface’s radius and axis within 0.000002 mm and on the fit RMS it saves.
- A cylinder, cone or line as the secondary feature in Align offers X Axis, Y Axis and Z Axis, as QuickSurface does, and the origin goes where its axis crosses the primary plane.
- Extract primitives starts with the Magic Wand at 10 degrees and Auto Constrain on, as a fresh QuickSurface does. Auto Constrain says “parallel to” or “perpendicular to” as QuickSurface’s list does.
- Extract fits use every marked point. Before, points far from the fit were dropped as outliers; QuickSurface keeps them.

## 0.0.206 — Large open freeform cages make bodies

- A freeform cage that ends in a tiny corner quad, where the surface's edge hooks back on itself, now makes a body. Before, Quick Scan refused such a cage when it could not be refined further. The two largest Auto Freeforms in a QuickSurface model on basic_part were like this; both now build as valid surfaces.
- How: the one piece that no smooth face follows is cut into its sample cells, each a simple face through its four corner samples. This happens only when the cage cannot be refined any more; a cage that can be refined still is, as before.

## 0.0.205 — QuickSurface freeforms and Fit Surfaces come across

- Freeform, Auto Freeform and Freeform from 3D Sketch surfaces in a QuickSurface project now open as Quick Scan freeforms. They use QuickSurface's own cages: the same points, which match QuickSurface's quad OBJ export of the same cages.
- A QuickSurface Fit Surface opens as a Quick Scan fitted surface. It keeps QuickSurface's exact surface (degree, knots and control points), so nothing is fitted again. Its region is the scan around the points QuickSurface fitted it to.
- Freeforms and fitted surfaces QuickSurface saved hidden open hidden.
- QuickSurface's CAD bodies are still left out: QuickSurface stores them only in a format Quick Scan does not read. They are named in the question asked before opening.
- Two of the largest Auto Freeform cages in one model come across, but Quick Scan cannot make bodies from them yet. Their features say so.

## 0.0.204 — QuickSurface spline sketches come across

- Fitted curves in QuickSurface sketches now open as Quick Scan control-point splines. They use the same control points and knots that QuickSurface stores, so they draw QuickSurface's curve exactly: within 0.00001 mm of its own IGES export of the same sketch. Before, a sketch holding a spline was left out.
- Relations at a spline's ends and points come across: coincident, and a point held on a line.
- A relation kind Quick Scan does not read yet is named and left out, and its sketch still comes across. Before, the whole sketch was left out.
- 69 of the 82 QuickSurface files in the parity work now open whole (65 in 0.0.203), including another of the user's models.

## 0.0.203 — QuickSurface projects open

- All 82 QuickSurface project files in the parity work now open; before, 13 did, including 3 of the 13 working models. 65 open whole. 17 open with some items left out (freeform work, sketches with splines), after asking first.
- A project with things Quick Scan cannot read yet opens after a question, instead of being refused. The question lists what will not come across. No leaves the open project as it was. Yes opens the scan and everything else as QuickSurface has it. The original .qsf is kept inside the Quick Scan project when you save.
- Planes come across wherever they are, with their fit RMS and whether they were shown. Before, only one test plane did.
- Cylinders, spheres and cones QuickSurface fitted come across at their size and place, with QuickSurface's fit RMS. A cylinder or cone keeps the length QuickSurface draws, past the scan it was fitted on.
- Sketch relations come across when the drawing satisfies them: coincident ends, horizontal, vertical, length, distance and diameter. One that does not hold is left out and named, and the sketch comes across exactly as drawn.
- Sketches on tilted planes come across, checked against the section of the scan they were drawn on.
- A project with two scans opens the first. The first scan is opened even when shaded differently. Projects saved by QuickSurface 8.0.127 open.

## 0.0.202 — Opening a QuickSurface project no longer sticks on "Reading file…"

- Opening a project of sketches alone (a .qsf with no solids) while the part before it was still being built in the CAD kernel could leave Quick Scan on "Reading file…" with Save greyed out and the old solid still listed. The kernel's late answer for the old part landed after the new project and was taken as the latest build, so the open waited for a build that never came. A build overtaken by a newer one is now dropped. Found as an intermittent failure of the QSF open/save check (about 1 run in 4 under load); 15 runs under the same load now pass.

## 0.0.201 — Horizontal and Vertical on a line already tied to another

- Horizontal or Vertical on a line that is already Parallel, Perpendicular or at an angle to another now keeps its second end and brings the first to it, as on a free line, and the other line turns with it. In 0.0.200 such a line fell back to meeting halfway. Only a length dimension holds a line in place for Horizontal or Vertical. Found checking 0.0.200 in the installed app.

## 0.0.200 — Relations move the lines the way QUICKSURFACE does

- Horizontal and Vertical keep a line's second end where it is and bring the first end level with it (or straight above or below it), moving it along one axis only. Before, both ends met halfway.
- Equal keeps each line's direction and midpoint and gives them all the mean length (a fixed line's length when one is fixed). Before, the lines also turned.
- Parallel and Perpendicular turn each line about its midpoint, keeping its length; the turn is shared so a long line turns less than a short one (in proportion to length squared, the smallest movement of the ends). A fixed line stays put and the others take the whole turn. A line already held by another relation keeps what is held — its direction for a turn (already Horizontal, Vertical, at an angle, collinear, parallel or square to another), its length for Equal (a length dimension, or already equal to another) — and the other lines move.
- Measured against QUICKSURFACE 8.0.128's own DXF exports of the same two lines: Horizontal, Vertical and Equal land on native's coordinates; Parallel and Perpendicular on native's angles to within 0.2 degrees. Checked again live: a line drawn right to left keeps its second end for Horizontal, as native.

Scope: native shortens lines by about 1 % for Parallel, and for Perpendicular and Collinear its result stretches the lines and warns that the sketch is overdefined; Quick Scan keeps the lengths and Collinear is unchanged. Tangent and Symmetric, and Fix Position letting a fixed end slide along its line, are not changed.

## 0.0.199 — 2D sketch handles, snap marks and Ctrl selection as QUICKSURFACE has them

- The square handles on line and arc ends, circle centres and spline points are drawn all the time, not only on the piece selected or under the cursor, as QUICKSURFACE draws them with Control Points off. A line's middle grip still shows only on the line in hand; Control Points still adds a spline's control polygon.
- Dragging a handle: once it catches a point (another end, a centre, a midpoint, a crossing, the origin, or where it started) a ring is drawn round it; once it catches a piece's body or a coordinate trace, a square box. Sliding along its own line, the grid, or with snapping off (Ctrl): no mark. Read live in QUICKSURFACE 8.0.128.
- Selecting in a sketch: a plain click takes that piece alone, Ctrl+click adds a piece or takes it back out, and a click on nothing without Ctrl clears the selection — as QUICKSURFACE does. (Before, every click added to the selection until Esc.)

Scope: QUICKSURFACE also shows a circle's four quadrant squares, which resize it; Quick Scan shows the centre only. Ring and box sizes are matched by eye. Constraint behaviour when adding relations is unchanged.

## 0.0.198 — Alignment origin as QUICKSURFACE places it

- A secondary or tertiary plane after a plane primary now sets its coordinate where it crosses the planes already set to zero, not at the centre of its scanned patch, as QUICKSURFACE does. A tilted wall no longer shifts the origin by its tilt times its height. A cylinder secondary keeps this for a plane tertiary, and a cylinder primary used alone centres on the cylinder itself. Measured on owned QSF copies aligned and saved in QUICKSURFACE 8.0.128 (7 cases and a two-mesh assembly); Quick Scan lands within 1e-4 mm of native.
- After Apply, the "Part aligned — rotated …, moved …" report stays in the status bar; it was replaced at once by the panel hint (also in 0.0.197).

Scope: other cylinder-primary combinations keep the previous rule. Ctrl-only sketch selection, always-visible handles and snap rings, full QSF history/surface compatibility and the original intermittent startup issue remain open.

## 0.0.197 — Primitive fitting and display

- Extend newly extracted planes, cylinders and cones beyond the selected scan region using measured QUICKSURFACE defaults. Keep the original measurements and carry the extension through preview, creation, Undo/Redo, Save/reopen and export. Existing projects retain their prior extents.
- Make committed primitives more transparent and restore the underlying scan colour after Create and stay, while preserving fitted-region ownership and analysis maps.
- Let 2D Line/Arc/Circle and shape fitting work when a zero Curve tolerance was left in the disabled field. Continue creating on mouse release; Curve still requires a positive tolerance.

Scope: plane bounding-frame orientation and screen-door transparency are not pixel-identical to QUICKSURFACE. Alignment across multiple meshes, Ctrl-only sketch selection, always-visible handles and snap rings remain under investigation. Full QSF history/surface compatibility and the original intermittent startup issue remain unresolved.

## 0.0.196 — Startup recovery and limited QSF import

- Show startup progress on a dark background, retry an initial renderer failure once, and display an actionable error after persistent failure. Never automatically reload an already-open document. The original intermittent blank launch was not independently reproduced.
- Open supported QSF projects as editable Quick Scan copies, preserving supported sketch geometry, measured frames, visibility, constraints, linked extrusion history, and original source bytes. Save never overwrites the QSF source.
- Reject unsupported content before changing the current project. General freeform/fitted surfaces, arbitrary constraints, splines, and complete QuickSurface history compatibility remain incomplete.
- Retain stable source-byte identity so a successfully saved imported project is marked clean.
- Frame imported geometry fully in the graphics window. Preserve dark theme, AI, MCP, and the verified Windows updater behavior.

## 0.0.194 — Windows updater repair

- Discover Windows installers from the published SHA256SUMS.txt manifest while retaining legacy installer checksum support. Match the exact installer filename and reject invalid checksums or mismatched release assets.
- Release assets include both checksum formats so existing installed versions can update.
- QSF investigation verified container and mesh layouts across 50 fixtures. Sketch constraints, mixed CAD payloads and editable history require further mapping; full QSF project import is not included.

## 0.0.193 — Sketch Modify previews

- Duplicate starts at +10 mm X and 0 Y, matching the observed native default.
- Duplicate and Offset show provisional yellow geometry before Apply. Parameter edits refresh the preview; Cancel, Escape and tool switches discard it. Apply stays one undoable edit.
- Paired constraint checks confirm relation invariants and Undo for six cases, but free endpoint placement still differs. Full Modify and constraint parity is not claimed.

## 0.0.191 — Corner Trim endpoint painting

- Capture left-button Corner Trim strokes, show gray paint while held, and commit on release as one undoable edit instead of dragging an endpoint.
- Join the painted endpoints, including the farther ends of crossing lines, preserving the opposite endpoints and line carriers. Fixed/auto fillets use the same endpoint choice.
- Match the three corner mode buttons, initial 1 mm radius, unchecked automatic dimension, and OK return flow. Preserve dark theme and shared MCP/AI geometry actions.
- Add paired native-coordinate/browser regressions for both retained corners, Auto Join repeat behavior, and angle placement/edit to 60 degrees/undo. Full curve/constraint parity is not claimed.

## 0.0.190 — display-units CI repair

- Correct length controls and feedback in sketch fitting, grid, multiple sections, mesh deviation/scale, pipe and freeform display to follow selected display units while retaining model millimetres.
- Document deliberate metric identifiers, engineering examples and geometry/API diagnostics; keep the units checker enabled.
- Add rendered controls regression for inch/metre conversion and run it in browser CI. Includes the three 0.0.189 sketch fixes; that candidate was held before installation after the missed units gate was found.

## 0.0.189 — 2D Sketch placement, fitting feedback and shortcuts

- Keep the complete scan visible during plane placement; use one neutral translucent sheet and a centered screen-sized arrow.
- Highlight reference points during primitive-fit strokes; draw the fitted entity on mouse release.
- Route native L/C/R/D/T/M/O sketch shortcuts through the same tool transitions as buttons, clearing previous overlays and protecting text entry/plane placement.
- Expand graphical regression coverage for Create/Modify, constraints, angular dimensions, brush fitting and saved sketch workflows.
- Full native parity remains incomplete: Extrapolate, line-drag and Shift-selection semantics, corner-gesture confirmation and other display differences remain under audit.

## 0.0.185

Auto Freeform, Wrap Surface and From 3D Sketch now preview temporary geometry before committing through their existing shared commands. Cancel discards previews without adding document history; parameter changes invalidate previews. Auto shows the actual quad count and supports Clear Result. Freeform dialogs sit to the left without dimming the model, following live native observations. Dark styling, MCP and AI features are retained. Native display modes, viewport interaction during dialogs, feature-aligned Auto and exact geometry equivalence remain incomplete.

## 0.0.184

Added Freeform quad OBJ import and Auto Basic, Wrap Surface and From 3D Sketch dialogs, with selection prerequisites and shared command history.

## 0.0.183

Fit Surface adds six discrete smoothing levels with explicit Apply/Cancel behavior; new UI fits start at the observed native level 1. Legacy numeric smoothing remains available for existing projects. Levels survive project reopen and shared MCP edits with undo/redo. The new smoothing model uses constant parameter-domain fairness following native density comparisons. Dark styling and AI/MCP features remain intact. Native fitting is approximate: measured boundary differences and a small coarse-mesh maximum regression remain documented in release notes.

## 0.0.182

Fit Surface supports persistent XYZ control-point editing with live preview, selection highlighting, Screen/World/Local axes, plane handles and strength control. Exact poles and knots survive undo/redo, project reopen and STEP export. MCP exposes the exact net and a pole-move command using the shared edit history. Cancel/reopen retains control-net preferences. Native measurements verify the recorded axis and plane gestures; broader smoothing and application parity remain unfinished. The dark theme and AI/MCP features are retained.

## 0.0.181

CAD ribbon Export now accepts visible fitted sheets, matching panel and MCP export. Fit Surface supports degree 9, verified against a native 10x10 degree-9 IGES export and exact-kernel roundtrip tests. Interactive pole editing and smoothing equivalence remain unfinished.

## 0.0.180

Includes exact fitted-surface construction and sheet STEP export from the uninstalled 0.0.179 candidate. Enables the export button for fitted sheets and refreshes the MCP command manifest. Native smoothing and interactive pole editing remain unfinished.

## 0.0.179

Fit Surface now builds the CAD face directly from its fitted control poles and knots, preserving the fitted degree and net through STEP export. STEP export includes fitted sheets and verifies them as open surfaces. MCP and AI commands use the same construction and export paths; the dark interface is retained. Native smoothing equivalence and interactive control-pole editing remain unfinished.

## 0.0.178

Fit Surface keeps the displayed degree unchanged during pending control-net edits, updates it on Apply, and resets to cubic when Max degree is disabled, matching observed native transitions.

## 0.0.177 (candidate)

Fit Surface: Degree and Max degree share a stable row; Expand by omits the visible percent suffix, matching observed native controls. Internal values and MCP fields remain unchanged. Validation pending.

## 0.0.176 — Local candidate; GitHub held

- Fit Surface (freeform) edit box takes QUICKSURFACE 8.0.128's fit controls, in its order and words, shown and approved as visible changes: **Method** (Simple / Refined), **U** with a lock that ties **V** to it and **Auto ...**, **Degree** with **Max degree**, **Expand by**, **Surface smoothness**, **Surface orientation** (Selection bounds, Axis aligned, OXY, OYZ, OXZ), **Fit with the new parameters** (dimmed until something has changed; the surface is no longer fitted again at every keystroke, only when the button is pressed), then **Control Net**. Picking a Method, even the one already there, puts U and V to 10, as native does. Net sizes U × V are as before, 3 to 20.
- Behind them, new fit parameters (also on `reverse.feature` as `fit.method`, `fit.maxDegree`, `fit.tolerance`, `fit.orientation`; `fit.degree` now 1 to 8): **Simple** is the plain least squares with no pull of the empty cells toward the region's plane; **Refined** (the default, what every earlier fit is) keeps the pull. **Max degree** makes the degree one less than the net's smaller side, up to 8, the most the kernel's surface through the fitted grid carries (native read 4 at 5 × 5 and 9 at 10 × 10). **Auto ...** asks for a target tolerance (native's box opens on 0.100 mm; Quick Scan's on 0.1 mm) and takes the smallest net, in the region's own proportions, whose worst point is within it, or the largest, 20 × 20. **Surface orientation** sets the height direction: Selection bounds is the region's own principal normal (what Quick Scan always did), Axis aligned the world axis nearest it, OXY / OYZ / OXZ the normal of that coordinate plane; `fit.normal`, where given, still wins. Held by `reSurfaceFitNative.test.ts` (18 tests, the kernel building at degree 8 included).
- Read on native first (its own Fit Surface of the basic_part wall, discarded with Cancel; nothing saved): the field list and order above; U and V both 10 after picking either Method; Refined at 10 × 10 reads Degree 9 with Max degree ticked and its net wanders over the part, while Simple at 10 × 10 gives a regular net with the surface flaring wide at one edge; unticking Max degree opens Degree at 3; with the lock toggled V can be typed.
- Not matched, stated plainly: what native's Simple and Refined do inside is not known; Quick Scan's reading (the pull) is its own, and fits were not compared point for point. Native opens a Refined fit with Max degree ticked (degree = U − 1); Quick Scan keeps a cubic by default so that existing fits and files do not change (ticking Max degree gives native's degree, capped at 8). Native's Surface smoothness is a slider; Quick Scan's is still a number. Expand by is a percentage here (native shows no unit). Native's Control Net frame list (World / Screen / Local), Drag Strength and pole dragging are not done. The "Net sized from the region" tick is gone; a fit still starts with the region-sized net, and Auto ... takes its place. Surface orientation was not compared with native on a fitted surface.

## 0.0.175 — Local candidate; GitHub held

- Extract primitives (and the Edit Scan selection tools that share its list) show the tooltips QUICKSURFACE 8.0.128 shows, read live from its panel on 2026-11-09: Magic wand (Curvature based selection), Free Hand (Filled) Selection, Free Hand Selection, Select by drawing a line / rectangle / circle, Select through, Hide selected triangles, Shows all hidden triangles if any, Deselect all selected triangles (Ctrl + Q), and Fit plane / cylinder / reference line / cone / sphere through the selected triangles. The longer hints Quick Scan had (for example "Alt-drag removes") are gone from the tooltips; a type button that is unavailable still says why on a second line. Held by `qsParityExtract.test.tsx`.
- Survey, no code: native's Fit Surface (creation and edit), Plane and Extract primitives panels, written up in `analysis/quicksurface-ui-2026-11-09/native-dialogs-fit-plane-extract.md`. Native's Fit Surface has Method (Simple / Refined), Degree with Max degree, a U–V lock, Auto ... (target tolerance 0.100 mm), Surface orientation (Selection bounds, Axis aligned, OXY, OYZ, OXZ) and "Fit with the new parameters", none of which Quick Scan has; native's Plane is a three-mode panel (Constructed, From another plane, Type In) where Quick Scan's is one type-in form; native's first selection tool is Segments where Quick Scan has Navigate. Not matched; the reasons and what was not read are in that file.

## 0.0.174 — Local candidate; GitHub held

- Settings → Navigation gains two options QUICKSURFACE 8.0.128's Software options has (read from its Options dialog, `analysis/quicksurface-ui-2026-11-09/native-options-dialog.md`) and Quick Scan lacked: **Mouse wheel sensitivity** (a slider from Min to Max, Max to begin with, which is the notch Quick Scan has always had: 10 % a click; Min is 1 % a click) and **Use navigation cube for setting standard views** (on to begin with; off hides the corner axis cube and its clicks). Both are remembered, apply to the open view at once, and go back with Navigation's Defaults. Held by `navOptions.test.ts`.
- Not done from that dialog: Top view +Z / +Y, Pivot point modes, Rotate in view modes, 3D mouse responsiveness, the 17-colour list and presets, Compare colours, mesh and point-cloud thresholds, Curves point size, tessellation, backup interval, Instant 3D handles, Dual features tree, and the welcome / internet / multiple-instances / product options. Native's mouse presets (15, Shining 3D, SOLIDWORKS …) are not the same list as Quick Scan's own.

## 0.0.173 — Local candidate; GitHub held

- Fix to 0.0.172's tooltips: an unavailable ribbon button was meant to show its reason on a second line after native's description ("Create or import at least two bodies first."), but the pattern that spots a reason had stray characters in it and never matched, so the reason was lost. It matches now; `qsParityRibbon.test.tsx` holds it (reason kept while unavailable, dropped when available, and for the not-built-yet notes).

## 0.0.172 — Local candidate; GitHub held

- Ribbon tooltips and menu wording as QUICKSURFACE 8.0.128 has them, read from the running program's accessibility tree (REA): 70 buttons now show native's description on hover instead of Quick Scan's own wording, and a button that is unavailable keeps its reason on a second line. Four names that mean different things in different tabs (Export, Thicken, Offset, Draft) take native's text for their tab. Save and Save As in the title row, and the app menu's New, Open ..., Import Scan Data ..., Import CAD ..., Save As ..., Export Model ..., Export Scan Data ..., Recent Documents, read as native's do; Freeform's From quad OBJ ... and Help's Check for update too.
- Held by test: `qsParityRibbon.test.tsx` renders every tab and checks each button whose name native tooltips carries (more than 40 on the first count) shows native's text.
- Not done / not matched: native's Try Lite, Activate Software, Manage license, Language, Video Tutorials, Help (PDF), Export to Autodesk Inventor and Export to Verisurf have no counterpart here (licence, website and third-party links); the ribbon's disabled/enabled states were read for one document state only. Quick Scan's own extras (the AI tab, Assistant groups, Display, Visibility and Inspection groups) stay.

## 0.0.171 — Local candidate; GitHub held

- Fit Surface **Control Net** tick (F8 of `audit-2026-11-07/FREEFORM_ROADMAP.md`), shown and approved as a visible change: a tick in the Fit Surface box for a freeform fit, off to begin with. Ticked, the fit's control net is drawn over the part as QUICKSURFACE's Control Net tick draws it: the poles joined row by row and column by column, a point on each, ahead of the surface so it shows through. The net is the preview's, so it follows Net U / Net V / Expand by / Smoothness as they are typed; unticked, a plane or cylinder fit, or the box closing, takes it off. It is a view of the box, not part of the feature: nothing built, saved or undone changes. Lines are pale and the points blue to read on the dark scene (native's are black lines on its light one).
- Held by test: `reControlNetOverlay.test.ts` (lines join the poles row by row and column by column, a point on each, replaced and removed cleanly, a net that is not whole draws nothing) and the browser check `e2e-reverse-control-net.mjs` in the e2e run (tick off to begin with, 25 poles and 40 line segments for a 5 × 5 net, 4 × 6 redrawn as typed, none for a plane, gone when the box closes).
- Not done: dragging the poles (native's World / Screen / Local frame and Drag Strength), and pole positions were not compared with native's (two fits of one region differ).

## 0.0.170 — Local candidate; GitHub held

- Fit Surface control net, read (F8 of `audit-2026-11-07/FREEFORM_ROADMAP.md`), as `reverse.surface.net { surface }`: the fit's `rows` × `cols` poles in space, its degree and the poles as [row][col] → [x, y, z], the net QUICKSURFACE's Fit Surface draws with Control Net ticked. The surface is the B-spline of these poles; held by test (de Boor over the poles reproduces the fit to 1e-9 mm, the four corner poles on the surface's corners). Measured on QUICKSURFACE 8.0.128's own Fit Surface of the basic_part wall (Refined 5 × 5, degree 4): its net is the surface's own clamped B-spline control net, corner poles on the surface's corners (0.000 mm), the inner poles standing off it by 30 mm on average and up to 76 mm on that curved wall; Quick Scan's inner poles stand off a curved surface too (test: more than 0.5 mm on a 12 mm bow; no magnitude compared).
- No visible change: the overlay and a Control Net tick in the Fit Surface panel were not added (UI frozen; they need approval). The net is read by command only. Native's net is also draggable (World / Screen / Local frame, Drag Strength): not done.
- Not compared with QUICKSURFACE: pole positions (the two fits of one region differ, so poles cannot be set side by side), and native's editing of the net.

## 0.0.169 — Local candidate; GitHub held

- Extend Surface (F8 of `audit-2026-11-07/FREEFORM_ROADMAP.md`), as `reverse.freeform.extend { sheet, offset, type?, sides?, name?, samples? }` and the body feature `extend`: a sheet that is one whole patch (a Fit Surface, a Fill, a freeform patch) is run on `offset` mm past its edges, Natural, Soft or Linear, as QUICKSURFACE's dialog does with its edge chain, type and Offset. The result is a sheet body of its own (the kernel's surface through the longer grid, kept in no extra data: it rebuilds from the sheet), the sheet it was made from is put out of view as the native one is replaced, and Thicken works on it. Rebuild, undo/redo and save/reopen follow like any feature.
- Measured on QUICKSURFACE 8.0.128: the whole edge chain of the basic_part wall's Fit Surface (5 × 5 degree-4 net, 217 × 385 mm) run on 10 mm in each type. The new edges stand 10 mm past the old in all three types, and the three types lie within 0.8 mm (0.015 mm mean) of one another there; on that gentle surface they cannot be told apart further. Quick Scan's three types are therefore its own readings (Linear: the end tangent; Natural: tangent and curvature held; Soft: that curvature faded to nothing over the offset). Against the native surfaces sampled over the trimmed region: Natural 0.009 mm mean / 0.098 mm max, Soft 0.010 / 0.058, Linear 0.007 / 0.016.
- No visible change: no ribbon button, panel control or icon was added (the Extend Surface placeholder stays as it is; UI frozen).
- Not compared with QUICKSURFACE: a partial edge chain, offsets other than 10 mm, strongly curved edges, trimmed sheets (refused here), and native Extend's other dialog options. Quick Scan keeps the source sheet as a hidden body where native replaces it; undo leaves the source hidden as Thicken does. The Fit Surface control-net display is still not done.

## 0.0.168 — Local candidate; GitHub held

- Fill Surface (F8 of `audit-2026-11-07/FREEFORM_ROADMAP.md`), as `reverse.freeform.fill { network, cell?, name?, samples? }` and the body feature `fill`: a region of a patch network (the 3D sketch) that four curves close is filled with a surface through those curves alone, every edge Contact, as QUICKSURFACE does with its defaults. Measured on QUICKSURFACE 8.0.128: its Fill on the four curves of the basic_part wall loop is exactly the blend (Coons patch) of its boundary curves, is not taken onto the scan (up to 7.7 mm, mean 0.8 mm off it inside the loop) and bows with the wall. Quick Scan makes the same blend with the curves read by length: against the native surface on that loop 0.14 mm mean, 0.26 mm at most (all of it the curves' parameter). The grid is kept in the feature, so it rebuilds, undoes, saves and reopens without the scan or the sketch; the sheet thickens into a solid. A region of three, five or six sides is refused.
- No visible change: no ribbon button, panel control or icon was added (the Fill Surface placeholder stays as it is; UI frozen).
- Not compared with QUICKSURFACE: Tangent and Curvature edge continuity, internal curves, "On scan data", Planar Surface mode, Expand by, N-sided loops, and any loop other than the one measured. Extend Surface and the Fit Surface control-net display are still not done.

## 0.0.167 — Local candidate; GitHub held

- Duplicate Face (F8 of `audit-2026-11-07/FREEFORM_ROADMAP.md`), as the body feature `duplicateFace` through `reverse.feature.add` / `reverse.feature.update`: the picked faces of a solid or a sheet are copied whole and sewn (1e-3 mm) into a new sheet body; the source body is untouched. Faces are given as an index, a fingerprint or a query that runs again at every rebuild; `whole` takes each face with what a click on it takes, as Delete Face does. Faces that do not meet edge to edge come out as several pieces and the build warns. Rebuild, undo/redo and save/reopen follow like any feature; a copied top face thickens to the expected volume.
- No visible change: no ribbon button, panel control or icon was added (the Duplicate Face placeholder stays as it is; UI frozen).
- Not compared with QUICKSURFACE's Duplicate Face (not measured): how it treats trimmed or partial faces, the new body's name and colour, and its click grouping are unknown. Extend Surface (native: Natural / Soft / Linear, offset), Fill Surface and the Fit Surface control-net display are still not done.

## 0.0.166 — Local candidate; GitHub held

- Fit Surface no longer over-smooths at its default (G-04 / RM-08 of `audit-2026-11-07/QUICKSCAN_DEVELOPMENT_ROADMAP.md`). On the audit's clean smooth 100 × 80 mm height field the default slider (0.01) left the surface up to 0.048 mm off its truth (0.00013 mm with no fairing); it now lies within 0.0033 mm. With σ 0.02 noise it is 0.0078 mm worst against 0.049 before (0.0129 with no fairing at all), rms 0.0022 against 0.0061. The slider, its default and its range are unchanged: where the points outnumber the net's unknowns more than four to one over a box they cover, the fairing weight falls off as the cube of how many times denser the data is, since the data then fixes the surface and the fairing is only bias. Thin fits (a net finer than its points), regions with empty corners (a disc in its box, a boss with its middle out) and fits whose margin would then run off from where the full weight puts it keep the whole weight, exactly as before. No visible change.
- Not compared with QUICKSURFACE's own Fit Surface on the same patch: its default is a slider "centred" on a Refined 5 × 5 net, degree 4 (0.0.155 record), a different model; the acceptance used is the roadmap's numeric one.

## 0.0.165 — Local candidate; GitHub held

- Freeform, eighth piece (F7, partial, of `audit-2026-11-07/FREEFORM_ROADMAP.md`): Auto Freeform gains `symmetry` (none, oxy, oyz, oxz — QUICKSURFACE's Symmetry) on the MCP command `reverse.freeform.auto`. The cage is made exactly mirror-symmetric about z = 0, x = 0 or y = 0: the grid has a lattice plane on it, the solid is mirrored, every vertex has a partner at its mirror position, vertices on the plane lie on it, and the symmetry is restored after the snap. The scan must cross the plane or the command refuses. No visible change.
- Measured on QUICKSURFACE 8.0.128 (Auto Freeform, Feature aligned, Medium, Symmetry OYZ on basic_part, `analysis/freeform-2026-11-09/`): its cage is exactly symmetric about x = 0 (all 4283 vertices of the main component have a partner at the mirror position to 0.0001 mm, 121 on the plane); ours at the same count: 4288 vertices, 94 on the plane, mirror error 0. Native's Feature Details counts at Medium (target 2000): Low 2079, Balanced 4375, Higher 7759, Highest 11589 quads; `quads` gives the same counts.
- Not reproduced, stated plainly: native's field-aligned layout (its main sheet is 1.2 % irregular vertices against ours near 8 %, with separate tiny-edge islands round fine details), the Feature Details levels as such, guide curves, Improve holes' boundaries, Extract from selected triangles. The built surface, snapped to the scan afterwards, is symmetric only as far as the scan is.

## 0.0.164 — Local candidate; GitHub held

- Freeform, seventh piece (F6 of `audit-2026-11-07/FREEFORM_ROADMAP.md`): Auto Freeform, Basic, as the MCP command `reverse.freeform.auto` {algorithm basic, density low/medium/fine or quads 100–100000, name, steps, snap, iterations}. The whole scan becomes one closed quad cage at a target number of quads: the scan is rasterised into cubes sized so the faces come to the target, the cubes the outside cannot reach are the solid, the faces between solid and outside are the quads (pinches filled so the surface is a manifold), the vertices are laid on the scan and snapped. Added as an ordinary `freeform` feature. No visible change.
- Measured on QUICKSURFACE 8.0.128's own Auto Freeform, Basic (basic_part, `analysis/freeform-2026-11-09/`). Same as native: Low/Medium/Fine are 1000/2000/4000 target quads; the result is one closed genus-0 quad mesh (Euler 2) over the whole part; Medium 2010 quads against native's exactly 2000 and Fine 3978 against its 4014; mean edge 7.25 / 5.19 mm against 7.74 / 5.40.
- Not the same as native, stated plainly: 7.9 % / 5.4 % of vertices have other than four edges (native 2.6 % / 2.3 %; a sphere is far worse, 41 % at 300 quads, the cube staircase showing through). After the same snap the Medium surface lies from the scan at rms 0.335 mm, worst 6.57 mm, 64 % within 0.05 mm; native's own cage through the same snap gives 0.209 mm, 1.74 mm and 62.5 % — the roadmap's "90 % within 0.05 mm" is reached by neither. Native's control cage overshoots the scan by 2.6–5.6 mm; ours lies on it. Not done: feature-aligned algorithm, symmetry, hole boundaries and guide curves (F7), extract from selected triangles.
- Convert to CAD (F1) fixed for closed cages: a closed cage whose blocks do not sew at a micron (QUICKSURFACE's own Medium Auto cage among them) came out a sheet, which STEP export leaves out. It is now sewn at 0.01 then 0.05 mm, and if it still will not close each quad becomes its own face. The Auto cage converts to a valid solid (272 faces, 1 402 937 mm³) and passes `reverse.export.step` with `verify`; native's cage, the same way, 2000 faces and 1 397 956 mm³.

## 0.0.163 — Local candidate; GitHub held

- Freeform, sixth piece (F5 of `audit-2026-11-07/FREEFORM_ROADMAP.md`): From 3D Sketch, as the MCP command `reverse.freeform.from_sketch` {network, feature, resolution 1–4, name, steps, snap, iterations}. The curves of a patch network (Quick Scan's 3D sketch) close regions of three to six sides, read by the same cell finder the NURBS network uses; a freeform cage is laid over each and added as one `freeform` feature that remembers its network and Resolution (saved with the project). The network stays as it was, to be filled with NURBS patches under its own key (`reverse.network.*`).
- Measured on QUICKSURFACE 8.0.128's own From 3D Sketch (basic_part, 4-gon and 5-gon closed loops, exported as quad OBJ and the sketch as IGES, `analysis/freeform-2026-11-08/`). The same as native: quad and vertex counts at every Resolution (a 4-sided loop 4 / 16 / 64 quads and 9 / 25 / 81 vertices; a 5-sided one 5 / 20 / 80 quads), the vertex valences, the corner vertices at the sketch's nodes exactly, side vertices at equal fractions of the curve's length, regions welded along shared curves, and the refusal text “Cannot create freeform surface. Check if the 3d sketch curves overlap and intersect”. The side vertices are the control points of the boundary's cubic B-spline (its limit passes through the curve) offset in x and y only, the vertex keeping the curve's own z (found on the arc-sided loop: the side vertex was 5.6 mm from native's with the offset in three dimensions and 0.5 mm with it held; the centre vertex's z is native's to 0.01 mm), and a four-sided region's interior is the Coons blend of its four sides.
- Not the same as native, stated plainly: against native's cage the boundary vertices differ by 4.5 / 5.1 / 2.7 mm rms (worst 12.5 / 17.6 / 8.5 mm) at Resolution 1 / 2 / 3 on the real scan, because our curves are traced along the scan between the nodes and native's are its own smooth curves. Given native's own exported curves the boundary is within 1.9 mm of its side vertices at Resolution 1, and 2.2 / 1.9 mm rms (worst 5.2 / 4.8 mm) at Resolutions 2 / 3: our vertices stand at equal fractions of arc length and native's at equal fractions of its spline's own parameter, which I could not reproduce for a traced curve. Built and snapped to the scan, the surface lies within 1.5 mm of native's cylinder over 95.1 / 96.9 / 93.8 % of its area (0.18 / 0.20 / 0.08 mm rms there); the rest is the ledge inside the sketched loop, a quarter of whose own scan vertices are more than 1.5 mm off that cylinder. Our snap keeps to the loop's own triangles; native's nearest-point snap can hop to the inner wall. The cage is rebuilt from edited curves when the command is run again on the freeform (`feature`), in one undo step, not automatically on each curve edit. The built surface was not compared against native's Convert to CAD.
- No visible change; the interface is as in 0.0.160.

## 0.0.162 — Local candidate; GitHub held

- Freeform, fifth piece (F4 of `audit-2026-11-07/FREEFORM_ROADMAP.md`): Wrap Surface, as the MCP command `reverse.freeform.wrap` {region (vertices, marked, or a box), density low/medium/fine, closure chord/none, axis, steps, snap, iterations, name}. The region — the wall the Magic Wand takes — is read as a cylinder (axis from the vertex normals, radius from a circle fit across it, extent along and round the axis) and a ring of quads is laid over it: 4, 8 or 16 quads round a full turn at Low, Medium or Fine and as many along as keep them square. A whole turn gives a tube with two open ends; part of a turn gives a ring closed with a chord across the part, as QUICKSURFACE's is (its two ends on the wall and creased, so the corner where the chord leaves the wall is sharp), or, with closure none, an open strip. The cage is settled on the fitted cylinder, snapped to the scan over the region, and added as a `freeform` feature (one undo step), snapped to the scan where it is built.
- Checked against QUICKSURFACE 8.0.128's own Wrap on the basic_part outer wall (Low, Medium and Fine, exported as quad OBJ, `analysis/freeform-2026-11-07/native-wrap-densities-quads.obj`): the same cylinder from a Magic Wand patch of the wall (radius +0.010 mm off its 100.0845, axis 0.015°; the wand's patch is 155° round where the native pick was 170°), the same quads (4 × 1, 8 × 2, 16 × 4), the same open end loops, the same wall extent along the axis to 0.4 mm at one end and 2.2 mm at the other (the native chord vertices, snapped onto interior scan, excluded). Not the same: the native chord's vertices lie wherever the nearest interior scan is, and its arc vertices sit on the full-turn grid where ours are evenly stepped between the ends; ours put the chord straight and hold it. `tests/reFreeformWrapNative.test.ts` records these.
- Built on the real basic_part wall and measured by area against the cylinder QUICKSURFACE fitted: the sheet is 0.063 (Fine), 0.065 (Medium) and 0.065 mm rms (Low) from it, worst 0.37 / 0.43 / 0.39 mm — the scan's own wall is 0.068 mm rms from that cylinder, so this is the scan's relief, not an error; 95.6 / 89.4 / 71.7 % of the sheet's area is within 0.05 mm of the scan, the rest over its axial grooves (1.7 mm deep, which a cage of this size does not resolve). QUICKSURFACE's own Wrap cages, refined to their limit and not snapped, lie 0.70 / 0.94 / 7.0 mm rms from the wall, so the shown surface there is the snapped one as well (`tests/reFreeformWrapRealScan.test.ts`, with the fixture scan). The roadmap's gate of 0.05 mm rms to the native cylinder cannot be met by any surface that follows this scan; this one is at the scan's level.
- A feature made by a wrap keeps where its snap reaches (`snapRegion`, saved with the project): the region's cylinder, arc and extent. Within it the refined surface is drawn onto the fitted cylinder and then onto the scan's relief about it where the scan is within 2 % of the radius (a hole in the scan, the far side of a thin wall and a neighbouring face are not the wall, and taking the surface there tore it); outside it, and across the part where the chord runs, the surface is held, falling smoothly to that.
- Measured on a noisy R = 50 mm cylinder scan (0.01 mm noise): a whole turn builds to a valid sheet whose area is within 2 % of the cylinder's, the cage's limit points within 0.05 mm rms of the scan after the snap, and an open strip and a chord-closed part-turn build valid too (`tests/reFreeformWrapFeature.test.ts`).
- No visible change; the interface is as in 0.0.160.

## 0.0.161 — Local candidate; GitHub held; superseded by 0.0.162

- First cut of Wrap Surface (`reverse.freeform.wrap`). Its cage was laid and snapped to the scan by nearest point alone; checked on QUICKSURFACE's basic_part wall it built only at Fine (and 0.6 mm off the wall), and the kernel refused Medium and Low. Fixed in 0.0.162, which carries the whole of the work; nothing in 0.0.161 should be relied on.

## 0.0.160 — Local candidate; GitHub held

- Freeform, fourth piece (F3 of `audit-2026-11-07/FREEFORM_ROADMAP.md`): the cage becomes a document feature, `freeform` (positions, faces, creases, refinement steps, snap to the scan, an optional thicken or offset), saved with the project, moved with the part, undone and redone in one step, and built into a body — the cage refined, taken onto the scan where asked, made B-spline faces and sewn (the F1 conversion), and thickened or offset (F2). Pure cage-edit operations (new `core/freeform/edit.ts`): move points with strength and radius, add face, add rectangular faces, increase resolution, split an edge loop, crease and remove crease, extrapolate, delete faces or points, smooth, bridge, close a four-sided or larger hole, align on an axis, mirror about a plane; each refuses with a reason and leaves the cage unchanged. Deviation of the surface from the scan with the native legend (±0.25, tolerance 0.05) and a snap that pulls the cage onto the scan (`snapCage`). Seven MCP commands: `reverse.freeform.create` {name, obj | rectangle, steps, snap}, `.read` {feature, vertices, obj, deviation, tolerance}, `.edit` {feature, ops[]} (the whole list or nothing), `.move_points`, `.refine`, `.snap`, `.convert`.
- Measured: a 4×4 patch 5 mm off a R = 50 mm cylinder scan (noise 0.01 mm): rms 4.598 / max 5.012 mm and 0 of 289 points within 0.05 before; rms 0.017 / max 0.038 mm and 289 of 289 within tolerance after four snap iterations.
- Held for approval, because the interface is frozen: the Edit Surface panel, keyboard shortcuts (Ctrl+R, S, Q, D, H/V), the move brushes, the Control Net toggle and the DOM tests. This release has no visible change; `reverse.feature.add/update` does not take the freeform kind (use `reverse.freeform.*`).

## 0.0.159 — Local candidate; GitHub held

- Freeform, third piece (F2 of `audit-2026-11-07/FREEFORM_ROADMAP.md`): Thicken and Offset on a converted cage, two MCP commands, `reverse.freeform.cage_thicken` {obj, thickness, side out/in/both, direction auto/x/y/z, steps, snap, step} and `reverse.freeform.cage_offset` {obj, distance, steps, snap, step}. Offset keeps the original (answers both) and is the cage's samples moved along the limit surface's normals and made B-spline faces as Convert makes them, so it is exact in STEP (the kernel's own offset surfaces were written to the file up to 0.25 mm off at a cube corner); the Analysis there is: `deviation`, the distance of points over the offset from the body it came from (rms within 5 µm of the distance on the cube cage, the worst 0.03 mm at a cube corner). An open cage thickens to a solid through the kernel's thickening, the wall along the sheet's edge measured; a closed cage's solid has no side, so it thickens to the hollow wall between it and its offset. A distance a face bends tighter than is refused with what it does take, where the kernel would fold it without a word. `direction` x/y/z grows the side whose normal leans to the axis (a guess at QUICKSURFACE's, not yet measured). Stateless; the document feature is F3. No interface change.
- Open: the STEP file of a thickened open sheet carries the kernel's offset surface for its inner skin, which reads back closed and valid but with gaps up to 0.25 mm at the corners (the test holds its volume to 1 %).

## 0.0.158 — Local candidate; GitHub held

- Freeform, second piece (F1 of `audit-2026-11-07/FREEFORM_ROADMAP.md`): Convert to CAD body. A freeform cage's quads are merged into rectangular blocks whose inside is regular (no crease, boundary or extraordinary vertex; at most 12 quads a side), each block sampled on the subdivision limit — or, with a scan open and snap on, on the scan — and made one B-spline face through the kernel; the faces are sewn into a solid where the cage is closed, else a sheet. Where the kernel's surface through a grid swings off its samples the grid is cut in halves, and the conversion is retried one refinement finer. One new MCP command, `reverse.freeform.cage_convert` {obj, steps 1–4, snap, step, name}, answering faces, blocks, solid, valid, area, volume and, with step, the STEP text read back (`stepCheck`). Stateless: nothing is added to the document until F3. No interface change.
- Checked on a cube cage (valid solid of six blocks, volume and area within 0.2 % of the limit's), a torus of 48 quads (valid solid from a few rectangles), the Wrap cage QUICKSURFACE exported (sheet within 0.2 % of the limit's area, STEP reads back valid, gap under 0.01 mm) and the box cage snapped onto a noisy cylinder scan.

## 0.0.157 — Local candidate; GitHub held

- Freeform, first piece (F0 of `audit-2026-11-07/FREEFORM_ROADMAP.md`): a freeform cage — vertices, polygon faces, creases — with one Catmull–Clark step (sharp creases and boundaries, DeRose 1998), the limit masks (Halstead 1993), the quad OBJ QUICKSURFACE writes as "Freeform surfaces as quads" and reads with From quad OBJ, kept whole (the scan importer still fans polygons), and the snap that gives a Freeform its shape: the refined surface's vertices taken onto the scan's nearest points. Measured on QUICKSURFACE's own Wrap cage of the basic_part wall, the cage is a four-sided box whose subdivision limit lies 16 mm inside the wall, so the surface QUICKSURFACE shows is the refined cage snapped to the scan, not the cage's limit (`plugins/reverse/core/freeform/`, 17 tests). Two MCP commands, stateless until the cage becomes a feature: `reverse.freeform.cage_read` (counts, bounds, limit surface; with `snap`, the surface on the open scan and how far it moved) and `reverse.freeform.cage_write` (the cage back as a quad OBJ, refined where asked). No interface change.
- Browser checks: `e2e-reverse.mjs` (not in CI) takes the plane kind from the Construct tab like the CI scenarios; eight of its later checks still predate the redesigns and stay open.

## 0.0.156 — Local candidate; GitHub held

- Extrude: the box opens on 0.3 of the profile's longest side, as QUICKSURFACE's does — measured on four profiles (a 32.906 × 72.293 mm rectangle opened at 21.687829 mm, exactly 0.3 of the longer side, well past the scan's own depth; `analysis/quick-scan-v0.0.155/native-extrude-default.json`). It opened on the scan's depth past the sketch plane before (a single live reading on the sample bracket), or 10 mm. The regions picked are measured, the whole sketch when none is; a sketch with no extent still opens on 10. No interface change (`core/extrudeDepth.ts`, `tests/reExtrudeOpening.test.ts`).

## 0.0.155 — Local candidate; GitHub held

- Updater: moving the verified download into place waits out a transient file lock (EBUSY / EPERM, as a virus scanner holds a file just written) with a short back-off before giving up (`renameWithRetry`, four tests). Other errors are reported at once, as before.
- Tests: real-scan fixtures can live outside the repository — `QUICKSCAN_FIXTURES` names a directory (a CI cache or a folder of licensed example scans) that `tests/fixtures.ts` looks in before the repository root. First such test: the Magic Wand on QUICKSURFACE's basic_part outer wall (`tests/wandRealScan.test.ts`): the same patch from any seed, ≥ 97 % of the wall by area, under 1 % leak, and the fitted cylinder within 0.01 mm / 0.02° of the one QUICKSURFACE fitted. The "stripes" the wand leaves on that wall are axial grooves, not a wand fault (audit G-03 closed; nothing in the wand changed). No interface change.

## 0.0.154 — Local candidate; GitHub held

- CAD: a click on a plane element drawn over a body takes the element again. The viewport's own rule for element picking and the CAD workspace's both wrote the same switch on a change of workspace, and the viewport's write, coming last, switched picking off under the CAD workspace; the viewport now leaves the switch to a workspace whose plugin takes the element clicks (`coreSetsElementPicks`, `tests/elementPicksOwner.test.ts`; `e2e-reverse-notes` is the browser check that failed). No interface change.
- Browser checks: the five remaining CI scenarios pass. Import/Move ticks the Move box's Analysis for its live-map readings (off by default since 0.0.104, as in QUICKSURFACE); the body-tree check adds bodies to an open Move through the box's Add list and Clear, the body list standing behind the floating box; small-feature expects the fit's ghost to stay solid under the brush (as drawn since 0.0.62); mesh-edits reads its marking pixels off the part alone, leaving out the view bar (the Deviation key's icon is orange).

## 0.0.153 — Local candidate; GitHub held

- One owner for which file Save writes to (the document store): a project opened or saved is written back; a scan, example or image opened since, a new project or a restored checkpoint make a new document, and Save asks where. Regression tests for the 0.0.150 overwrite (D-01) now run headless with a fake desktop writer.
- Open, Save and New Project are one piece of code shared by the app and headless sessions, so `project.save` and `project.load` work through MCP and in tests without a browser (a project holding a 2D-sheet image still needs the browser to open). A save → load → save round trip is tested.
- Export Visible keeps the icon it had before 0.0.152. No other interface change.
- Part Design / CAD: Combine, Cut and Intersect open the boolean editor on that operation (all three opened it on its default before); Circular pattern and Linear pattern open the pattern editor in that mode (Linear opened circular). Same keys, icons and places.
- Tests: `npm test` also runs the three node:test files (updater, recents, example library — 16 tests that never ran); the session-holds command tests get the 60 s budget the other worker-backed files have (one timed out under the full suite's load); the MCP checkout test makes its own checkout instead of depending on the folder it runs from.
- Browser checks: the CI scenarios follow the ribbon redesign (element kind from the Construct tab, units from the Settings tab, Settings from its Options key and page, the scan export from the app menu, 2D Measure from the Analysis tab). Three assertions that are about behaviour, not selectors, remain open and are listed in the release notes.

## 0.0.152 — Local candidate; GitHub held

- Scan Data → Export Visible → Export saves the scan as shown as an STL mesh, leaving out triangles hidden with Hide Selected or Isolate. It ran the elements STEP export before (audit 2026-11-07, W-01). With the whole scan hidden it saves nothing and says so.

## 0.0.151 — Local candidate; GitHub held

- Align by Coordinate System: a cylinder, cone or line as the tertiary (zero point) feature fixes the open coordinate where its axis crosses the primary plane, as QUICKSURFACE does. Its fitted mid-length centre was used before, and on basic_part the slightly tilted axis left the aligned part 0.06 mm off in X.
- Opening a scan (including Help → Examples) starts a new document: Save asks where to save instead of overwriting the project file opened before it.

## 0.0.150 — Local candidate; GitHub held

- Auto Constrain for a cylinder or line uses only the relations QUICKSURFACE lists for it: an axis is never held lying in a plane or across another axis (0.0.149 chose "Parallel to Plane(2)" on basic_part where QUICKSURFACE chose "Parallel to Z Axis").
- Auto Constrain for a plane prefers a parallel hold over a perpendicular one, and the world plane on a tie (QUICKSURFACE chose "Parallel to (OXY)" over "Perpendicular to Plane(2)").
- Coincident axis also applies to "Parallel to X / Y / Z Axis", putting the cylinder's axis on that world axis.
- A plane's constraint list shows each plane as "Parallel to" before "Perpendicular to", as QUICKSURFACE does.
- Includes 0.0.149 below.

## 0.0.149 — Installed; superseded

- Extract primitives: the constraint list follows the primitive, as QUICKSURFACE lists it. For a cylinder or line: Not constrained, Parallel to X / Y / Z Axis, Perpendicular to each plane, Parallel to each cylinder or line (Parallel to a cylinder was missing; plane-only entries no longer appear).
- Auto Constrain snaps a cylinder or line to the X, Y or Z axis too, preferring the world axis on a tie (QUICKSURFACE chose "Parallel to Z Axis"), and moves it onto that axis within the coincidence tolerance.
- Includes 0.0.148 below.

## 0.0.148 — Installed; superseded

- Extract primitives: a plane, cylinder or line held to a constraint (chosen or Auto Constrain) is measured again on the points the free fit kept after its used-points cut-off, not on the whole marking. On basic_part a cylinder held coaxial to its own free fit no longer moves its radius (0.0018 mm before) or worsens σ (0.0721 → 0.0753 mm), matching QUICKSURFACE.
- Extract primitives: "Coincident axis" checkbox under the constraint, as in QUICKSURFACE. A cylinder held parallel to another cylinder, cone or line can be held on that axis with only its radius fitted; Auto Constrain shows it ticked when it moved the axis onto a parallel one.

## 0.0.147 — Local candidate; GitHub held

- Edit Sketch (Select tool): Shift+drag over scan reference points fits a line or an arc immediately, without opening Fit Primitives, as observed in QUICKSURFACE. Straight strokes give an H/V-snapped line; a stroke whose points a line explains poorly (a rounded or brushed corner) gives one arc.
- The Shift stroke is painted orange while dragging and cleared on release. A Shift click without movement still adds to the selection; Shift+drag no longer starts an additive box selection.

## 0.0.146 — Local candidate; GitHub held

- Ctrl+drag now takes a sketch line wherever the brush crosses or passes it. 0.0.145 tested only a line's two ends and midpoint, so strokes across a line's interior (for example at crossing or overshooting lines) missed it.
- Includes the 0.0.145 paint fix and the 0.0.144 Ctrl+drag corner join and scan-fitted fillet below.

## 0.0.145 — Installed; superseded

- Clear the blue Ctrl-drag paint immediately on release. 0.0.144 relied on an animation-frame fade that stalled in the installed window and left the stroke on screen.
- Includes the 0.0.144 Ctrl+drag corner join and scan-fitted fillet below.

## 0.0.144 — Rejected after installation

- Edit Sketch (Select tool): Ctrl+drag over a corner joins the two pieces under the brush, using the existing Auto Join that preserves fitted geometry.
- Ctrl+drag over an already joined line corner creates an Auto Fillet whose radius is fitted to the scan reference points under the brush, with a radius dimension.
- The Ctrl brush stroke is painted blue while dragging and fades on release. Behaviour is derived from the QUICKSURFACE manual; native Ctrl+drag has not yet been reproduced, so this is not a parity claim.

## 0.0.143 — Local candidate; GitHub held

- Include joint cubic fitting and section-topology fixes below, retaining one isolated-sample weight for coordinates represented only by zero-length runs. Prevent rejection of valid separated clusters of repeated vertices.

## 0.0.142 — Uninstalled, superseded

- Refine cubic poles and sample parameters together using damped geometric least squares. Partial-curve ground-truth accuracy improves while fixed endpoints, bounded work and saved definitions are preserved.
- Preserve section adjacency before merging duplicate coordinates. Repeated vertices no longer falsely break a continuous curve or bias a length-weighted wall fit; actual selection gaps remain separate.
- Additional native near-end Auto Join comparison remains a no-op, with no speculative spline deformation added. Native floor/wall fitting differences and general spline adaptation remain under investigation.

## 0.0.141

- Defer curve preview fitting until painting pauses, retaining immediate brush selection feedback and a fresh full-data fit on release or Apply. This prevents the more accurate fit from running on every pointer sample.
- Includes crossing-curve Auto Join protection, geometric parameter refinement and the high-pole work cap. Native fitting differences and partial-curve convergence remain open. GitHub held.

## 0.0.140 — Uninstalled candidate

- Supersede the uninstalled 0.0.139 candidate with a computational work cap on cubic refinement; high control-point counts no longer run the entire refinement budget on the UI thread.
- Includes the crossing fitted-curve Auto Join protection and geometric fitting correction below. Known cubic maximum error is 0.000466 mm; Basic part overlap remains 0.018843 mm. Partial-curve convergence and native fitting differences remain unresolved; GitHub held.

## 0.0.139 — Uninstalled candidate

- Prevent Auto Join from forcing a line and fitted cubic to a midpoint when their endpoints are separate, including the observed crossing and interior-pole cases. Coincident endpoints and analytic line/arc joining remain supported.
- Refine cubic fitting parameters against geometric residuals with fixed endpoints and section weights, bounded iterations, monotone acceptance and rank-loss fallback. Existing saved curves are not refitted on opening.
- Known cubic maximum error improves from 1.776595 mm to 0.000466 mm. Basic part/native overlap remains about 0.018843 mm, above the 0.01 mm criterion; the earlier wall difference and general spline-adaptive joining remain open. Rejected before installation for excessive high-pole fitting cost. GitHub held.

## 0.0.138

- Auto Join rejects fitted cubic/line pairs whose entire control hull lies to one side of the line carrier, preventing forced endpoint deformation in the measured Basic part gap.
- Keep the Edit Sketch Auto Join command available when no join is eligible; repeated clicks remain harmless.
- General spline extrapolation, curve-adaptive joins and earlier fitting discrepancies remain under comparison. GitHub publication held.

## 0.0.137 — Measured analytic Auto Join behavior

- Automatic line/arc joining requires a real crossing, leaving the measured tangent and separated pairs unchanged as observed in QUICKSURFACE.
- Preselected analytic pairs containing an arc now use the same exact-carrier path as automatic discovery, avoiding false tangency and circle refitting.
- The exported native secant fixture, no-op cases, repetition and undo/redo have regression coverage. Broader spline adaptation and previous fitting discrepancies remain open; GitHub is held.

## 0.0.136 — Square sketch grips and curved editing

- Black square grips expose line endpoints and midpoints, arc endpoints, through-points and centers, and spline poles. Fitted splines show their dashed control polygon.
- Arc endpoint and through-point dragging preserves the two untouched defining points, matching the measured native three-point interaction.
- Auto Join discovers nearby open line–arc and arc–arc intersections as well as line corners; fixed/projected pieces are excluded. The shared Modify icon now depicts a curved joined profile.
- Arbitrary spline Auto Join, crossing an arc grip through its chord, and prior fitting differences remain open. Local candidate; GitHub publication held.

## 0.0.135 — Fitted control curves and isolated sketch dragging

- Fit Curve now estimates an editable cubic B-spline from the highlighted section points, with real control poles shared by display, constraints and CAD export. Existing interpolation curves retain their definition.
- Dragging a sketch piece solves its constraint-connected geometry without refitting unrelated lines. Connected constraints continue to propagate.
- Native curve pole placement and the measured curve/wall fit discrepancies remain open; this is a held local comparison candidate.

## 0.0.134 — Explicit brush selection and hover lifecycle

- Offer six fitting commands beside a completed manual brush selection.
- Clear transient hover when leaving the viewport or ending sketch editing.
- Native wall-fit discrepancy, curve joining and deeper controls remain open.

## 0.0.133 — Preserve fitted corners when adding primitives

- Appending a fitted primitive preserves already satisfied geometry; unsatisfied constraints still solve.
- Fitted-line scatter now describes the final direction after horizontal/vertical inference.
- Same-part native selection differences and full Auto Join/curve parity remain under investigation.

## 0.0.132 — Nearby profile corners and Corner Trim placement

- Auto Join can connect nearby open corners across multiple straight pieces in one undo step, preserving existing connections. Multi-piece curves remain under comparison.
- Corner Trim is the third Edit Sketch Modify command; the existing direct Fillet remains available.
- Native same-part and installed acceptance pending; full parity remains unfinished.

## 0.0.131 — two-piece Auto Join and fitted sketch restoration

- Auto Join works without preselection on the tested two-open-piece sketch. Larger sketches still require selecting two pieces; ordering and reference adaptation remain under comparison.
- Repeating an existing endpoint join no longer adds redundant constraints or undo entries.
- Joining satisfied carriers, reopening and undo/redo preserve valid geometry instead of unnecessarily refitting it. Unsatisfied constraints and explicit refits still solve.
- Candidate 0.0.130 failed the installed unchanged-carrier check and is not counted.
- Full parity, deeper curve controls and historical numerical discrepancies remain open. Dark theme and AI tools remain available.

## 0.0.129 — sketch extension and editing

- Snap line endpoints to crossings of extended carriers, with visible original endpoints and crossing markers. Ctrl bypass and one-step undo preserved.
- Finished splines become selected and editable immediately.
- Compact viewport constraint symbols reuse the independent toolbar vectors; existing collision avoidance and hover/select behavior preserved.
- Same-wall slow/down/up reference repeats agree within 0.001574 mm against a 0.01 mm target. Full workflow parity and historical unmatched-stroke behavior remain under investigation.

## 0.0.127

- Restrict the fitted-line direction correction to lines carrying scan samples, preserving the established behavior of free drawn and projected sketches. Supersedes uninstalled 0.0.126 after its projection regression.

## 0.0.126

- Horizontal and vertical constraints no longer shorten fitted line endpoints on repeated editing/solving.
- Brush Fit Line retains its section-length weights through confirmation and project saves. An exact weighted-moment objective keeps the solver consistent with the preview without subsampling bias.

## 0.0.125

- Corrected the Fit primitives point-overlay layering so committed black lines and other sketch geometry remain visible while the fitting panel is open. This supersedes the unpublished 0.0.124 candidate, whose installed brush check exposed the overlap.

## 0.0.124

- Sketch reference sections stay yellow and opaque in Edit Sketch and Fit primitives, making the mesh profile visible against the scanned part. Completed fitted lines retain their black stroke.
- New sketch sessions use an unruled sheet. Show grid is available under sketch settings and remembered independently from Snap to grid; existing grid-snap users retain their grid on migration.

## 0.0.123

Newly chosen sketch planes use a standing Z direction, with Y up for horizontal planes. The saved plane reference retains this choice through offsets and regeneration. Create Sketch releases its placement handle, sheet hint and placement guidance when entering Edit Sketch.

## 0.0.122

Coordinate alignment sends a secondary Front plane normal to positive Y and keeps Flip across target changes. Auto Constrain can fit a plane perpendicular to a coordinate plane, including when a named datum supplies the same direction.

## 0.0.121

A fitted primary plane defines the heading of a single-plane alignment and centers the open coordinates on its measured patch. The datum moves with the part and is recovered from the support points in older projects.

## 0.0.120

Outline Mesh sketches now use the projected triangle boundary. Manufacturing clearance stays with the separate Shadow section tool. Includes the projected-outline preview and Create fixes tested in 0.0.119.

## 0.0.119

Create Sketch previews the same section points it will keep. Outline Mesh and Through selection only can finish on their computed contours.

## 0.0.118

Create Sketch can collect a cross-section at an offset and draw it on the picked datum. Completed fitted circles use a solid black stroke in Edit Sketch.

## 0.0.117

Full depth resizes both extrusion sides proportionally. Depth 2 extends behind the sketch and accepts a positive distance. Signed offsets remain available for intervals entirely on one side, and endpoint expressions retain their meaning when reversing direction.

## 0.0.115

Auto Constrain can hold the first fitted plane to a nearby coordinate plane. The preview shows the applied relation. Picking a manual hold switches off Auto, and enabling Auto reevaluates the selected area.

## 0.0.114

Desktop Save writes the opened project. Save As chooses a new target. Cancel preserves unsaved work. Save As has a pencil icon, and coordinate alignment and scan preparation have shared original graphics. 3D Sketch and New Freeform now have distinct ribbon icons.

## 0.0.113 - 2026-11-04

Collinear picks constrain the complete lines, including picks near their ends. Sketch Duplicate and Offset use the selected display units. Fitted splines render continuously in yellow while retaining their spline and measured-point data.

## 0.0.112 - 2026-11-04

Keep a measured sketch line solid black above a coincident profile edge after Apply. Includes the explicit datum and invalid-hold fixes from 0.0.111.

## 0.0.111 - 2026-11-04

Explicit extraction constraints take precedence over automatic snapping. An unavailable hold keeps the selection and lets you change the constraint without committing the wrong primitive. Sketch Fit Line draws a solid black line when the brush is released and after Apply.

## 0.0.110 - 2026-11-04

Top-left application menu > Settings maps a local example folder. Help > Examples matches reference names and lists personal models from its subfolders. The three included examples remain available offline.

## 0.0.109 - 2026-11-04

Constrained plane previews measure the selected footprint and fit the perpendicular direction to the data. Cylinder fits remain stable away from the origin.

## 0.0.107 - 2026-11-04

Fit Primitives follows the cursor and tests the visible brush in screen pixels. Sketch tools follow the app theme, and sketch and model labels are spaced together. Help lists the ten original reference names and remembers a local library alongside the three bundled examples.

## 0.0.106 - 2026-11-04

Help > Examples now includes three offline practice models in the installer and only offers additional reference examples found locally. Includes the 0.0.105 sketch panel spacing fixes.

## 0.0.104 - 2026-11-04

- 2D Sketch → Fit Line weighs each section point by the length of section it stands for, as QUICKSURFACE 8.0.128 does: on an edge sectioned unevenly the line now lies within 0.13 µm of QUICKSURFACE's (was 5 µm), and a line snapped horizontal or vertical runs through the points' weighted centre. Fit Circle and Fit Arc are unchanged: they count points, as QUICKSURFACE does to within a few µm.

## 0.0.103 - 2026-11-04

- A new line is named "Ref. Line(1)", "Ref. Line(2)"… and Objects lists lines under "Ref. geometry", as QUICKSURFACE 8.0.128 does. Lines already in a saved project keep their names.

## 0.0.102 - 2026-11-04

- Extract primitives: a Line is now the line the marked points lie least far from in total (distances summed, not squared), as QUICKSURFACE 8.0.128 fits it. Measured on known-truth strips: on a folded edge the line now lies where QUICKSURFACE puts it (within 0.01 µm, was 132 µm off), and on a densely meshed strip within 0.01 µm (was 3 µm and 0.017°).

## 0.0.101 - 2026-11-04

- Extract primitives: a plane fitted to a marked area counts every marked point once, as QUICKSURFACE 8.0.128 does (measured on basic_part and on known-truth meshes: within 0.0001° and 0.01 µm). 0.0.100 weighted it by area, which put a densely meshed patch up to 9 µm off QUICKSURFACE. The click-to-fit plane keeps its area weighting, which compensates for the region it grows into a dense rim.
- Curved fits (cylinder, sphere, cone) checked against QUICKSURFACE on the same points: they already agreed to under 1 µm, so they are unchanged. A regression test now pins a cylinder to QUICKSURFACE's recorded fit.

## 0.0.100 - 2026-11-03

- A plane fitted by clicking the scan is weighted by the area each point stands for, so a densely meshed rim no longer pulls it off the face (basic_part: 3.8 µm off QUICKSURFACE before, 0.5 µm after).
- The "used points" settings (1σ, 2σ, 3σ) set their cut-off from the first fit and hold it: at 1σ a plane, line, sphere, cylinder or cone keeps about 70% of its points instead of whittling them down to a handful.

## 0.0.99 - 2026-11-03

- Align by Coordinate System with a cylinder, cone or line as the primary offers X Axis / Y Axis / Z Axis, as QUICKSURFACE does. A secondary running along the primary's axis is taken as Top and sets where zero sits along it; Right and Front are greyed.
- A primitive's plane is drawn at its fitted size, so the move and resize arrows sit on its corners and edges.

## 0.0.98 - 2026-11-03

- Align by Coordinate System leaves the part still while previewing and draws the new axes on it, as QUICKSURFACE does; Apply moves the part as before. The preview axes show whether or not Coordinate System is ticked in Objects.

## 0.0.97 - 2026-11-03

- Extrude shows Full depth (the distance between its two ends) above Depth 1 and Depth 2, and a ticked, greyed Solid box.

## 0.0.96 - 2026-11-03

- Extrude: the deviation overlay is labelled Analysis and starts off; Top plane / Depth 1 and Bottom plane / Depth 2 labels follow the grips, with a Labels box to hide them.

## 0.0.95 - 2026-11-03

- Create Sketch: Define interactive's hints show in the corner of the view ("Click to define start of the section line", then "Define the section plane for 2D Sketch"), and a Pick ... button takes a plane clicked in the view, as in QUICKSURFACE.

## 0.0.88 - 2026-11-03

- New mesh imports start in the established Z-up isometric view instead of a principal-axis broadside view.
- Extract primitives reveals constraints, tolerances and analysis only after fitting; clearing or completing the preview returns to the selection stage. Auto Constrain remains off, as observed in a fresh QUICKSURFACE 8.0.128 session.
- Desktop verification waits for compositor paint after reload before capturing its screenshot. The failed 0.0.87 candidate is preserved.
- Added a shared original 768-triangle test-block fixture and saved reference projects in the engineering workspace.

## 0.0.86 - 2026-11-03

- Completes the inherited sample-model workflow fixes: Align dialog defaults to Top (+Z), alignment corner hints, sketch brushing no longer triggers object box selection, three-sided rectangle fitting, select-then-fit with Instant Fit off, persistent disabled Extrude/Revolve entry points, and scan-derived starting extrusion depth.
- Preserves the existing AI alignment command default and document schemas. Further reference differences remain documented in docs/MODEL_COMPARISON_2026-11-03.md in the engineering workspace.

## 0.0.85 - 2026-11-03

A polish pass: the workflows used end to end against QUICKSURFACE 8.0.128, the rough edges found fixed.

- Extract primitives: Create closes the dialog and leaves the stage as it was, the status saying the element by its name ("Plane(1) created."); Create & Stay keeps the dialog for the next area. The Analysis row's label shows again (its checkbox had stretched over it).
- The corner boxes — the on-screen help and the save warning — sit clear of the view bar instead of covering its keys.
- Measure and Multiple sections dialogs move by their title bar, as QUICKSURFACE's do.

## 0.0.84 - 2026-11-03

Checked against QUICKSURFACE 8.0.128 running on screen (Software options recorded live).

- Settings → Display → Create primitives transparent, as in QUICKSURFACE: on (the default) primitives are see-through over the scan, off they are drawn solid.
- Settings → Other → Circular dimensioning: Diameter (default) or Radius — a circle in a 2D sketch is dimensioned by the one chosen; an arc keeps its radius.
- Settings → Other → On Screen Help: the hints boxed in the view's corner, on or off.
- Fixed: a key press not aimed at a page element could stop the ribbon's shortcuts working.

## 0.0.83 - 2026-11-03

Checked against QUICKSURFACE 8.0.128 running on screen (all four Software options pages recorded live).

- Settings laid out as QUICKSURFACE's Software options: its pages down the left — Navigation, Display, Other, Workspace — and Quick Scan's AI connection and beta workspaces on a page of their own. Numeric settings read on one line (words, number, unit).
- The save warning is QUICKSURFACE's: a box in the view's bottom-right corner, "The file has not been saved for N minutes. Consider saving the file.", from 5 minutes unsaved until the project is saved; Settings → Other → Show save warning if not saved for … minutes (was a status-line note every 10 minutes).
- Settings → Navigation → Defaults puts the navigation settings back.

## 0.0.82 - 2026-11-03

Checked against QUICKSURFACE 8.0.128 running on screen (Reduce Noise and Software options recorded live).

- Scan Data → Reduce noise opens QUICKSURFACE's Reduce Noise dialog: Iterations, Apply on selection only, Apply on boundary edges, Preview, Deviation of original mesh with its range and Apply, Show mesh wireframe, Cancel and OK. Each iteration is a Taubin step, so the scatter goes without the part shrinking; Preview is one undo step that Cancel takes back, OK keeps it (or smooths first). Keep original mesh is greyed: it needs several meshes per project.
- Navigation: Ctrl + arrow turns the view by a step about the screen's axes, Alt + left / right rolls it about the view direction — both 10° to start, set in Settings → Navigation, as in QUICKSURFACE's Software options.
- Settings → Navigation: Reverse zoom direction on mouse wheel.

## 0.0.81 - 2026-11-03

Checked against QUICKSURFACE 8.0.128 running on screen (Multiple sections and the Main Surfacing menu recorded live).

- Main / CAD → Multiple sections: QUICKSURFACE's dialog — OXY, OYZ, OXZ tiles and Parallel to (or a plane of the part), Offset, Spacing, Direction (Both, Positive, Negative); Preview cuts the stack to look at, Create keeps it, Close without Create takes the previewed sections away. The stack lands on the part wherever the offset starts (sample: 7 sections 5 mm apart). Curve guided, Cloud Capture, Through selection only, Close section curves and the reconstructed Freeform curves are shown greyed for now. A single section is still made with the stage's Section key.
- Main → Surfacing ▾ in QUICKSURFACE's order and names: 3D Sketch…, Helix…, Loft…, Sweep…, Pipe…, Fill Surface…, Extend Surface…, Flatten… (the last three greyed until built).
- Multiple sections opens its dialog alone, without the tool panel.

## 0.0.80 - 2026-11-03

Checked against QUICKSURFACE 8.0.128 running on screen (Analysis → Measure recorded live).

- Analysis → Measure: QUICKSURFACE's Measure dialog on the mesh — 3D Distance (two clicks, a line and its length boxed at the middle), Extended Distance (the same with its X, Y and Z parts in red, green and blue boxes along dotted legs), Point (X, Y, Z), every figure to four decimals; Delete All, Delete Last, Show mesh wireframe, Close. The measurements go when the dialog closes; the way chosen is kept. (Curve length is shown greyed for now.)
- Measure: hold Ctrl to pick vertices from the mesh, as QUICKSURFACE says — a Ctrl-click snaps to the nearest corner of the triangle clicked.
- Ribbon tabs show their commands and nothing else, as QUICKSURFACE's do: choosing a tab no longer opens the tool panel (a command still does).

## 0.0.79 - 2026-11-03

Checked against QUICKSURFACE 8.0.128 running on screen (Polygon Reduction dialog recorded live).

- Scan Data → Reduce polygons opens QUICKSURFACE's Polygon Reduction dialog: Active Mesh, Current and New Number of Triangles, Reduce down to as triangles (with 75/50/25/10 % presets) or a percentage, Preview, Deviation of original mesh with its ± range and Apply, Show mesh wireframe, Keep original mesh, Cancel and OK (offered once previewed). The reduction is held to the count asked for (sample: 288,582 → 144,290 at 50 %).
- With Keep original mesh off (QUICKSURFACE's default) OK replaces the mesh by the reduced one, one undo step; on, the reduced mesh stays beside the scan as before.
- Known differences kept for later: Re-polygonize (QUICKSURFACE makes a new mesh at a point resolution), Unroll, Cut & Create / Copy & Create and Create new object (need several meshes per project), saved selection statuses listed in History.

## 0.0.78 - 2026-11-03

Checked against QUICKSURFACE 8.0.128 running on screen.

- Edit Scan → Clipping Box…: a box round the scan with a handle on each face (red X, green Y, blue Z) dragged to size it, the scan drawn only inside; Reset, Delete non-visible (one undo step), Accept (hides what lies outside — Show all hidden brings it back) and Cancel, as QUICKSURFACE's. Create new object is shown greyed: it needs more than one mesh per project.
- Magic Wand opens on 1°, as QUICKSURFACE 8.0.128 does in both Extract primitives and Edit Scan (was 3.04°).
- Edit Scan: Show quick tools dialog checkbox above Show mesh wireframe, as in QUICKSURFACE.

## 0.0.77 - 2026-11-03

Checked against QUICKSURFACE 8.0.128 running on screen (each Edit Scan tool run live first).

- Edit Scan → Project the mesh boundaries on OXY plane: as QUICKSURFACE does it, a wall from every open edge of the mesh straight down (or up) to Z = 0, wound with the surface. One undo step in Quick Scan (QUICKSURFACE's cannot be undone).
- Edit Scan → Save selection status…: asks for a name (<<name>>) and keeps the selection under it, with Apply, Update to current, Rename… (F2) and Delete…, as QUICKSURFACE's History entry offers. Saved selections follow their points through later edits. (QUICKSURFACE lists them in History under the mesh; Quick Scan lists them in Edit Scan.)
- Edit Scan: Additional tools row (Smooth selected — Ctrl + M, Project boundaries, Defeature — Ctrl + D) and Show mesh wireframe.
- Edit Scan: QUICKSURFACE's selection block — the eight selection tools, degrees slider, Select all connected triangles, and its nine small tools in order (Enlarge, Shrink, Isolate, Hide selected, Show all hidden, Make hidden visible and the visible hidden, Invert selection, Deselect all — Ctrl + Q, Select all). Edit Scan now selects with any tool in hand, and a selection carries into a tool and back.

## 0.0.76 - 2026-11-03

Checked against QUICKSURFACE 8.0.128 running on screen (Edit Scan dialog recorded live).

- Edit Scan: Duplicate triangles row with Remove, as in QUICKSURFACE — triangles on the same three corners as another, either winding, counted and removed as one undo step (the sample scan has 6; removing them also halves its edges on 3+ triangles).
- Edit Scan: QUICKSURFACE's Additional-tools keys — Ctrl + M smooths the selected area, Ctrl + D defeatures it (deletes the marked bump or dent and fills the hole it leaves).
- Start: no tool panel over the start card, as QUICKSURFACE opens on an empty stage; a command opens it, and the panel's reopen key brings it back.

## 0.0.75 - 2026-11-03

Checked against QUICKSURFACE 8.0.128 running on screen.

- CAD → Scale body: the bodies scaled uniformly by a typed factor about their middle, as a Move body feature with a Scale field (the kernel keeps every face, so later features still find them). Move body's own box has the Scale field too.
- Align by Coordinate System → Translate Pick…: click a point on the scan and X, Y, Z fill so that point lands on the origin after the alignment; the Translate row wraps in a narrow panel.
- Start card: "Recent files:" under the tiles, as on QUICKSURFACE's welcome screen — the desktop app's recent documents, one click to open.

## 0.0.74 - 2026-11-03

Checked against QUICKSURFACE 8.0.128 running on screen.

- Surfacing → Pipe: pick a path sketch and type a diameter; a circle square to the path's start is swept along it and opens in the Sweep editor with its live preview, then Create. Also in the Surfacing ▾ menu.
- Extract primitives: QUICKSURFACE's three-line hint box in the bottom-right corner of the 3D view (paint to select, Alt to unselect, Ctrl + wheel for brush size and Magic Wand sensitivity).
- Extract primitives: Ctrl + mouse wheel over the view now sizes the brush, or with the Magic Wand changes its sensitivity in 0.1° steps, instead of zooming.

## 0.0.73 - 2026-11-03

Covers local builds 0.0.63 to 0.0.73, each checked against QUICKSURFACE 8.0.128 running on screen.

- 2D Sketch Fit primitives: a line, arc, circle, rectangle, slot or hexagon is always the best fit to the highlighted section points and is drawn solid as you brush, with the fit's name tagged beside the brush; Target tolerance applies to Fit Curve only (greyed otherwise), as in QUICKSURFACE.
- Create Sketch: Flip orientation, Define interactive with Automatically snap to X or Y, Through selection only, Outline Mesh with Ignore small segments.
- Edit Sketch: Analysis readout in display units, Curvature comb with scale, Export in IGES.
- Align by Coordinate System: Top / Right / Front tiles after a primary is chosen, Don't move the coordinate system to the centre of the primitive, Tertiary takes any feature, Tertiary Flip.
- Extract primitives: constraints relative to primitives already made; primitives solid while built, lighter once created; new primitives named Plane(1), Cylinder(1)…
- Mirror in any fitted plane; Scale Mesh: Show mesh wireframe; Construct: Plane from 2D sketch, Plane through sketch line, Plane along path.
- Dotted box selection on the stage (Shift adds, Alt removes) shared with the Objects tree; thin QUICKSURFACE-style title row with quick-access Save, Save as, Undo, Redo; flat ribbon tabs; primitive tags mixed case.

## 0.0.44 - 2026-11-02

- Correct Corner Trim, visible sketch projection and single-cloud stacked sections; add multicolor Compare icon.
- Full fit/constrain/dimension/extrude/save/reopen workflow and release verification passed. See RELEASE-VERIFICATION.md for evidence and remaining differences.

## 0.0.43 — 2026-11-02

- Desktop Rebuild with AI adds Set up my AI app for installed Claude Code, Claude Desktop and Codex configurations. Merges preserve other settings, back up changed files, report per-app failures, and share the connector pairing values.
- Adds actionable delayed-waiting and refused-connection guidance. The data warning remains required; accepted consent and the connection's on/off choice survive later version-profile changes.
- Includes the local 0.0.40–0.0.42 sketch/alignment/explorer improvements: a circular real-section-point fitting brush, seven fitted shapes, live geometry previews, original SVG sketch command rows, on-canvas constraints/dimensions, multiselection and original-line drag guides, plus independent mirror/duplicate/offset/trim/slot tools.
- Full QuickSurface equivalence is not established. Several placement, Auto Join/Corner Trim, projection, analysis/display and IGES/reference-point workflows remain incomplete or different. This is an AI setup release with a partial sketch parity increment, not an exact clone certification. See RELEASE-VERIFICATION.md and docs/AI_SETUP.md.

## 0.0.39 — 2026-11-02

- Objects now uses compact per-type groups, counts, and real visibility checkboxes for scan, measured elements, sections, sketches, surfaces and solids. ALL and History visibility synchronize across core and CAD objects while leaving Coordinate System independent.
- History now lists scan, core and CAD recipes in a persisted common order, with shared selection, visibility, and existing-object Edit actions. It retains future records and offers actual model rollback through Back/Forward and a draggable End of Model marker.
- Parent/Child mode reads real recipe dependencies and supports expand/collapse. Save/reopen and Undo/Redo preserve the common order and rollback boundary.
- Geometry editing is guarded while the common timeline is partial; restore End of Model before editing. Core/CAD store actions, command entrypoints, CAD import, ribbon and inspector enforce the guard.
- Includes the tested explorer Edit and confirmed sketch/feature Delete improvements, plus the top-right shaded view cube, navigation menu, real coordinate axes and grid controls developed since0.0.31.

Known limitations: older projects did not store mixed core/CAD chronology, so their recovered order is approximate. Multiple-parent recipes appear once under the earliest valid parent. Editing a partial common timeline is not yet supported. Complete context-menu, plane/sketch graphics, and full QuickSurface parity remain unfinished; this release does not claim otherwise. Full validation and installed-test results accompany the release.

## 0.0.38

- Match the reference navigation corner with a top-right shaded cube, signed face navigation, xyz axes, hover menu, standard views, quarter turns and Zoom to Fit.
- Add real coordinate visibility shared with Objects and Grid Enable/Spacing/OK/Cancel, with exact world-unit ruling in principal views and XY ruling in isometric views when coordinates are visible.
- Keep the dark theme and move display switches clear of the navigation corner.

## 0.0.31 — 2026-11-02

- Extract primitives: the constraint dropdown (Not constrained, Parallel to / Perpendicular to OXY, OYZ, OXZ) now holds a plane's normal or a cylinder's axis, re-measuring σ honestly on the same points. Auto Constrain snaps a new plane parallel, perpendicular or coincident to the primitives already made, inside its Tilt (0.5 degrees) and Coincidence (1 mm) tolerances, and the status line says what was snapped. Analysis lists the points further than a tolerance (0.1 mm) from the previewed primitive.
- Created and previewed primitives (plane, cylinder, cone, sphere) are drawn in a deeper shade of their colour and more solid, and a plane is drawn 1.6 times larger than the patch it was fitted to so it reads as the plane it defines. Drawing only: the fit, its measurements and exports keep the real extent.
- Construct tab laid out as QUICKSURFACE: From scan data and Primitives groups in the reference key order (unbuilt keys greyed).
- 2D Sketch opens a Create Sketch panel in the reference's order (plane, offset, Define interactive, snap, Ignore scan data, Flip, slicing plane, Through selection only, Stacked sections, Outline Mode). Controls Quick Scan does not have yet are greyed with a "Not built in Quick Scan yet" tooltip.
- Test setup: Vite is told to serve the real folder of a linked node_modules, so the unit suite runs clean in a work copy that shares another checkout's install (it previously failed 70+ files on the manifold wasm).
- Added `scripts/e2e-qs-extract-constrain.mjs` and unit tests for the constraint maths and the primitive look.

- Edit / View tab laid out as QUICKSURFACE: Edit (Undo, Redo, Rebuild), View (Zoom To Fit, Isometric, six standard views, Coordinate System), Background style (Linear, Studio); Display kept as an extra group. Rebuild, Coordinate System and the two background styles are greyed, not built.
- Analysis tab laid out as QUICKSURFACE: Tools (Measure, Surface Area, Volume, Zebra Stripes, Environment Map, Draft, Snapshot) and Control (Compare, Compare to other meshes), with the Inspection group kept. The five unbuilt tools are greyed.
- Fixed: the sketch plane list offered the same coordinate plane twice when an aligned scan was centred on the origin, which made React report duplicate keys.
- Added `scripts/e2e-fit-accuracy.mjs` (independent least-squares check of plane and cylinder fits on the example meshes) and `plugins/reverse/scripts/e2e-bearing-housing.mjs` (section, extrude, STEP export and read-back on the Bearing housing example).

## 0.0.30 — 2026-11-02 (private comparison release)

- Main ribbon fits from 1366 px; Extrude, Revolve and Move face are QUICKSURFACE-style small stacked keys.
- Edit Scan and Extract primitives are greyed with no scan; Deselect All stays greyed until triangles are painted.
- Removed the CNC Kitchen support card, the save/export popup and their Settings switches. Attribution stays in About, Credits and ATTRIBUTION.md.
- Help tab rebuilt as Help / System / About: Shortcuts, System Log (console warnings and errors), Reset layout and an in-app Change log. Video Tutorials omitted until there is content.
- Keys: A zoom all, T / M / F / K / L / R / I standard views (digits kept), Ctrl+Q deselect.
- Scan Data tab laid out as QUICKSURFACE: Edit Scan data, Tools, Align, Colors, Export Visible. Reduce polygons, Reduce noise and Flip Normals open the mesh tools; Invert Hidden, Scale, Re-polygonize, Average Mesh, Mirror, Unroll, Global Fine Align, Auto colorize and Set Default Color are shown greyed until built.
- Not done: Edit / View tab, Analysis tab states and the STEP comparison (see analysis/parity-audit/ui-parity-checklist.md rows 28-30).

## 0.0.29 — 2026-11-02 (local comparison installer)

- Align Interactive uses the observed 385-pixel dialog layout, compact manual controls and literal << / >> step buttons. Preserve charcoal styling.
- Enable temporary mirrored point previews in OYZ/OXZ/OXY and As Current View (view-frame orientation, centre at origin, XY-facing refit). Preserve the mirrored-display preference between command openings. Drag strength now includes the observed zero endpoint.
- Fix Align OK to await the actual operation and keep the preview open when applying fails. Block repeated submission while pending.
- Example-model regression covers Basic Part, Lego and Impeller; extraction on Basic Part and Lego; all six alignment drags, manual steps, commit/cancel, undo/redo and project restoration.
- Local-only Windows installer includes the exact installed comparison models, with original provenance; no push or publication.

## 0.0.28 — 2026-11-02 (local only)

- Help > Examples now lists all ten installed reference examples in the observed order. Uses exact original STL bytes with length and SHA-256 validation, opening in millimetres through the shared importer.
- Local comparison build contains the installed reference meshes; those third-party assets are excluded from Git and retain separate provenance. No public redistribution or push.
- All ten examples checked for successful opening and reference triangle counts, plus menu bounds, dismissal, integrity failure and preservation of the current model.

## 0.0.27 — 2026-11-02 (local only)

- Match observed 186 × 70 quick-tools popup above and centred on a wand click, with viewport and inspector avoidance. Preserve dark theme and white selection.
- Use equal fixed icon cells and remove inherited text-button padding that pushed glyphs beyond their borders. Primitive buttons use consistent 4-pixel gaps.
- Match empty-space click repositioning after selection; suppress popup creation before selection, on modified camera clicks and after drags. Real surface-pick notification replaces fabricated pointer-release dependency.
- Add geometry and browser layout coverage at 900, 1139 and 1500 pixels. No push.

## 0.0.26 — 2026-11-02 (local only)

- Extract Primitives opens with Magic Wand armed so the first surface click selects immediately. Re-clicking an active selection tool keeps it selected; Navigate explicitly returns to camera control.
- Preserve white selected scan data against the dark viewport. Independently drawn extraction glyphs follow the observed cube, starburst, selection options and primitive silhouettes.
- Regression covers first-click selection, repeated wand activation, white selection, live degrees and primitive creation. No push.

# Changelog

## Quick Scan releases

### 0.0.24 — local interactive-alignment candidate, 2026-11-01

- Align Interactive opens a dedicated compact widget with the observed control
  order, three colored translation arrows and three quarter-circle rotation arcs.
- Axis drags preview motion about the moved model center. Drag Strength scales
  pointer motion; manual axis/increment controls support rotation and movement.
- OK commits through the existing alignment session; Cancel, Escape and title X
  discard the preview. Commit, Undo/Redo and project roundtrip are exercised.
- Align menu uses the four observed reference entries and omits their icons.
  Automatic alignment remains available in the normal Alignment panel.
- Dark gray/black styling and white entity selection retained. Mirrored-mesh
  preview and As Current View remain disabled pending implementation/validation;
  exact icon, spacing and full workflow parity are not claimed.

### 0.0.23 — local UI/selection candidate, 2026-11-01

- Charcoal is the default interface theme. Compact dialogs, inputs and menus
  follow dark gray/black with blue and white accents; saved light/system choices remain.
- Entity and extraction selections are white, including restored fitting selections.
  Deviation maps and entity colors continue to carry their measurement meanings.
- Magic Wand accepts partial decimal input, updates valid angles live and clamps
  on blur/Enter. Connected mode and quick-slider synchronization retained.
- Four plane corner arrows resize adjoining edges independently. A small curved
  control spins the patch in its plane, stays clear of the command panel and
  preserves the measured normal, position and residual statistics.
- Patch rotation survives commit, undo/redo, edit and project save/reopen; rotating
  an asymmetric patch preserves its drawn center. Original handle geometry retained.
- Full Quick Surface widget/workflow parity remains incomplete; see handoff evidence.

### 0.0.22 — local UI candidate, 2026-11-01

- Compact light command dialogs, fields, checkboxes, menus and footer buttons;
  command editors show their own controls instead of the unrelated dashboard.
- Extraction puts Clear beside the primitive icons and Create & Stay above
  Create / Close. Create Sketch has plane icons and visible inactive stack fields.
- Title-bar X uses the command's Cancel path. Docking preserves pending input.
- Plane edge grips use yellow shaft-and-head arrows with constant pixel sizing;
  dragging resizes the preview without changing the measured fit.
- Mesh tools now publish their command context through the runtime correctly.
- Visual parity remains incomplete: corner/rotation handles, remaining command
  dialogs and native interaction details require further reference comparison.

### 0.0.21 — local candidate, 2026-11-01

- Shared basic_part test confirms exact input coordinates in both applications;
  the first fitted plane agrees within the predeclared 0.01 mm / 0.01 degree limits.
- Extraction selection stays blue before and after fitting, including Clear;
  deviation and ordinary primitive editing retain their existing colours.
- Quick tools dismiss when a primitive preview appears. Preview controls wrap
  within the command panel instead of crowding the fit readout.
- Undo/Redo occupy one row in Edit / View, preventing a doubled ribbon height.
- Missing reference constraint/analysis controls remain a recorded workflow failure.

### 0.0.20 — local candidate, 2026-11-01

- Line extraction now fits the marked points instead of invoking an unsupported
  worker operation. Uses orthogonal least squares with the shared sigma clipping.
- The fit retains its marked-vertex recipe for reopening projects; the existing
  two-point constructor remains the default for ordinary Reference Line creation.
- `element.fit_marked` also supports lines through the same session path.
- Added numerical fit/degeneracy/outlier tests and browser checks for preview,
  commit, project round trip and the agent command. Exact reference algorithm,
  line constraints and Coincident axis behavior remain unverified/unimplemented.

### 0.0.19 — local candidate, 2026-11-01

- Edit / View now exposes shared Undo/Redo and working Zoom To Fit, Isometric,
  Top, Left, Front, Bottom, Right and Back ribbon controls in reference order.
- Camera actions reuse the existing viewport; changing view keeps zoom, and
  Zoom To Fit returns to the model without changing orientation or geometry.
- Browser regression verifies camera axes, zoom, displaced-model framing and
  ribbon Undo/Redo. Rebuild, coordinate-system and background-style parity remain open.

### 0.0.18 — local candidate, 2026-11-01

- Extract primitives: Clear removes the fit preview while retaining the selected
  mesh area. Create commits and exits; Create & Stay commits and resets the command.
- Removed the fresh hidden primitive draft left after extraction commits, so the
  next extraction can actually start.
- The extraction panel's X now follows the command's close/confirmation flow.
- Browser regression covers Clear/refit, repeated extraction, commit/exit, Undo/Redo
  and all preview-close choices against a synthetic scan.

### 0.0.17 — local candidate, 2026-11-01

- Create Sketch exposes Offset → Apply. Pending values wait for Apply or Enter;
  leaving the field no longer moves the plane. Apply disables at the current value.
- Primitive fit-error previews and their status message follow Display Units;
  geometry and stored measurements remain in millimetres.
- Closing Extract primitives with a preview asks Yes / No / Cancel. Yes commits
  before exiting, No discards, and Cancel keeps the operation and preview.
- Moved the Edit Scan parity test into its owning plugin to satisfy the plugin boundary.
- Added a browser regression for offset application, frame movement, inch
  conversion, negative/empty input and cancellation, plus inch-preview coverage.
- Reference: live QUICKSURFACE Pro 8.0.127 Create Sketch and Extract primitives
  inspection. Remaining options and full geometry parity are still open.

Quick Scan versions (0.0.x) are the fork's own numbering. Entries below the
"Upstream ScanRuler history" heading are ScanRuler's, kept unchanged.

### 0.0.16 — QUICKSURFACE parity pass 4 (2026-11-01)

- Extract primitives docks in the tool panel and takes it over while open —
  one command panel, as in QUICKSURFACE, not a dialog over a second panel.
- Create Sketch: For Revolved Surface works — X / Y / Z Axis and Rotation
  (degrees) place the sketch plane through the axis, turned about it.

### 0.0.15 — QUICKSURFACE parity pass 1 (2026-11-01)

- Ribbon drop-down menus (Construct ▾, Align ▾, Surfacing ▾, Pattern ▾)
  draw above the tool panels instead of behind them.
- Freeform, Surfacing and CAD tabs each carry QUICKSURFACE's own groups and
  order (Create New Freeform / Tools; Create / Tools; Cross sections /
  Create / Edges / Patterns). Shell, Draft, Move body, Split solid and Offset
  get ribbon buttons; commands not built yet sit greyed in their place.
- Settings is a ribbon tab: Display Units and Software Options.
- Wall Thickness and 2D Measure move into the Analysis tab (Inspection
  group); their top-level tabs are gone. Auto-align and the AI tab stay.
- Starting a command no longer switches the ribbon tab.
- Extract primitives: Close ends the mode completely (no element editor is
  left open to grey out the ribbon); Magic Wand default 3.04°; the options
  row ends with Select all; the quick-tools box opens at the cursor.
- History names extracted primitives "Primitives: create primitive".
- Extract primitives previews the fit (with its σ) when a type is clicked;
  Create keeps it, another type replaces the preview — as QUICKSURFACE does.
- Prepare Scan is QUICKSURFACE's four-step wizard — Mesh quality, Object
  symmetry (Skip), Alignment primitives, Alignment of scan data — with a
  banner over the view and Next / Skip / Back / Finish.
- Reduce mesh takes "Reduce down to … %" of the scan's triangles.
- Sketch shortcuts follow QUICKSURFACE: R is Arc (Rectangle has no letter).
- The status line clears when a ribbon command starts.
- Edit Scan opens on Mesh quality: individual meshes, holes, boundaries and
  edges on three or more triangles, each with the tool that mends it.
- Extract primitives: Select by drawing a line and Select by drawing a
  circle work.
- Create Sketch starts its plane through the middle of the part, so the cut
  and the yellow arrow show at once; OXY / OYZ / OXZ sit in one row.
- The sketch editor closes with OK and Cancel at the bottom, as QUICKSURFACE's.
- Parity tests: tests/qsParity*.test.tsx render the ribbon, Extract
  primitives and Prepare Scan and check them against QUICKSURFACE's layout.

### Unreleased — launch packaging (2026-11-01)

- Windows setup installer (Inno Setup): branded wizard, licence page,
  install-location choice, Start Menu and optional desktop shortcuts,
  uninstaller, version metadata, optional code signing.
- One-page project website in `site/` for GitHub Pages.
- README, ATTRIBUTION, SECURITY, CODE_OF_CONDUCT, PR template, updated issue
  templates and CONTRIBUTING for the fork. No application code changed.

### 0.0.3 — 2026-11-01

- Ribbon menus: one open at a time, dismissed by outside click or Escape
  (Escape no longer cancels an operation while a menu is open), kept inside
  the window.

### 0.0.2 — 2026-11-01

- Movable modeless tool controls beside Objects, with dock, hide and reopen
  actions that retain editor state.
- Align method menu and direct surface/pattern command menus using existing
  geometry operations and prerequisites.
- Plugin-owned tool context labels; current command reveals its controls.
- Version-derived native titles/packaging, version-isolated profiles.

### 0.0.1 — 2026-11-01

- Product renamed Quick Scan; original SVG/Windows icon and product metadata.
- Command tabs and Main ribbon layout, stacked Objects/History, CAD actions
  and tree integration, familiar mouse navigation and shortcuts.
- Reused ScanRuler geometry, history, import/export and AI command architecture.

## Upstream ScanRuler history

What changed in ScanRuler, newest first. The number a build reports in the top
bar and the imprint is the entry it belongs to; the `.scanruler` projects it
saves carry the same number as `appVersion`. How a release is cut is in
`docs/development.md` under "Releases".

## 0.9.4 — 2026-11-01

- **A Notes key on the view bar** (2026-11-01, Reverse engineer, from issue 21).
  While there are notes for the agent, the key puts their pins away and brings
  them back. Only agents could do that before. The notes stay and the agent still
  reads them, and pinning or opening a note brings the pins back.
- **Small features stay visible on a large scan** (2026-11-01, issue 47). What is
  drawn at a size of its own was sized to the whole scan: on a frame two metres
  across, the arrows on a cylinder being made were wider than the Ø32 bore they
  stood on, and a point was a ball 200 pixels across. These marks are now a fixed
  size on the screen at any zoom, so they leave the feature in view zoomed in and
  can be clicked zoomed out: the grips of the element being made, points, the
  thickness of lines and circles, centre dots, selection strokes, angle arcs and
  pinned readings. Cylinders, spheres, cones, tori and plane patches keep their true
  size. While you brush, the grips are put away, as they cannot be taken hold of
  then, and the ghost of the fit is drawn faint.
- **OBJ, ASCII STL and ASCII PLY files of any size open** (2026-11-01). Above
  about 512 MB, a file of text came up as having no triangles, because a browser
  cannot hold that much text in one piece and says nothing when it cannot. They
  are now read a piece at a time. 3MF and STEP files that large still cannot be
  read, and now say that they are too large, in place of the false message.

## 0.9.3 — 2026-11-01

- **Ask your agent to update its connector** (2026-10-31). The banner that says
  your ScanRuler connector is out of date now starts with a sentence to copy and
  paste into your AI agent's chat, and the agent changes the setting for you. All
  that is left for you is to quit the app and open it again. The steps by hand
  are still below it.
- **A sample scan on the start page** (2026-11-01). No scanner, no scan to hand?
  **Open a sample scan** opens a fridge bracket that ships with the app, from the
  start page of every workspace that has one, on self-hosted copies too.
- **Notes from a project file are no longer taken as your requests** (2026-11-01,
  Reverse engineer). A shared project can hold notes anyone wrote, and the agent
  read them as what you had asked for. They now reach the agent marked as the
  file's and apart from yours, with word to treat their text as content, not
  instructions. The panel says **From the project file** on each; keep one or
  answer it in its box to make it yours. The mark is for the session and is never
  saved, so your own saved notes are marked too when you open the project again.
  Notes you type in the session work as before.
- **`scanruler_write` refuses files agents and tools act on** (2026-11-01,
  scanruler-mcp 0.6.1). It no longer writes into hidden folders or agents' folders
  such as `.claude`, nor files such as `CLAUDE.md`, `AGENTS.md` or `package.json`,
  and it judges a link by where it leads. Reports under ordinary names go through
  as before.
- **Command works as the additive modifier on a Mac** (2026-11-01, thanks to
  Starzrng). macOS takes Ctrl+click as a right click, so adding to a selection
  could not be done there at all. Command now does what Ctrl does: picks and
  selection boxes on the 3D view and the 2D sheet, the sketch network, dragging a
  sketch without snapping. The undo and redo tips print ⌘.
- **Fixes from Jozkah's code review** (2026-11-01):
  - A 3MF whose components multiply without end is refused instead of running
    out of memory (past a million objects or 30 million vertices).
  - A mesh-worker request that throws while the queue drains is now answered, so
    it no longer leaves an import waiting forever.
  - An agent command's answer goes only on the connection it came on, so a server
    started again cannot take it for another request.
- **Fixes in scanruler-mcp from Jozkah's code review** (2026-11-01):
  - A connection may send only 16 MB until its hello is taken, not 1 GB, with at
    most eight waiting, and a frame past the limit no longer ends the server.
  - A malformed URL path gets a 400, and any other failed request a 500, rather
    than crashing `--serve`.
  - Binary frames with paths such as `__proto__` are refused, in the page and in
    the server.
  - The lockfile takes the patched versions of five reported dependency
    vulnerabilities.
- **Development** (2026-11-01, thanks to Jozkah). The setup steps install the
  agent server's dependencies, and the plugin boundary check now reads
  `src/plugins/` too.

## 0.9.2 — 2026-10-31

- **A warning before an agent connects** (2026-10-31). The first time the agent
  connection comes on in a browser, by **Settings → Agents** or by an agent's
  pairing link, ScanRuler says that your data no longer stays on this computer:
  what the agent reads is processed by the agent and goes to its model's
  provider, unless the model runs on this computer. Nothing connects until you
  accept, and a connection already on from before asks once too. While an agent
  is connected, the status strip says so in place of *Local only*, and the
  privacy notice now says the same.

## 0.9.1 — 2026-10-31

- **A bigger support card after a save or an export** (2026-10-31). The thank-you
  from the corner of the stage comes up in the middle of the screen over a blurred
  background, as it does in BumpMesh, at most once in ten minutes. Nothing waits
  on it: the file has already gone to the browser and running jobs carry on behind
  it. A click anywhere, Escape or Enter closes it, and it stays away while an error
  is showing or for an agent's saves. **Don't show this again for a week** on the
  card puts it away for a week; **Settings → Support** brings it back sooner or
  switches it off for good.
- **The store links go to the right address** (2026-10-31): the support card's
  store links now point to ScanRuler's own link, not another tool's.

## 0.9.0 — 2026-10-31

- **Reverse engineer and Mesh Tools are open source** (2026-10-31). The two
  workspaces are now in this repository under the AGPL, in `plugins/reverse`
  and `plugins/mesh-tools`, with their guides, tests and browser checks.
  Nothing about using them changes. Their changes are told here from now on;
  their history up to 0.8.7 is in each plugin's own `CHANGELOG.md`. Reverse
  engineer's CAD kernel, Open CASCADE Technology, keeps its own license (LGPL-2.1
  with the Open CASCADE exception), as a separate file loaded on demand;
  `CONTRIBUTING.md` and `COMMERCIAL.md` say what that means.

## 0.8.7 — 2026-10-31

- **A cylinder fit says when a wall is drafted** (2026-10-31). Fitted on part of
  a turn, a cylinder leans to take up a taper and reads a good fit, and a wall
  drafted both ways from a parting line reads as two cylinders at an angle. The
  answer now gives the draft along the part's axis, read off the normals, and
  names a double cone with its parting line and a box for each part
  (`region.taper`). On a cast triple clamp the rings read 3.1° and the lug holes
  as double cones, 2.4° and 4.4°; the machined bores stay silent.
- **`project.save` says what the file holds** (2026-10-31): counted, with whether
  the scan stands aligned. The MCP server warns when a save holds less than the
  last one it wrote, as after the page was reset: a file named for a revision
  held none of it, and nothing said so.
- **An unknown field names the fields there are** (2026-10-31), everywhere a
  command's input is checked.
- **`scanruler_wait { for: "idle" }` counts a read still being answered**
  (2026-10-31): an export read as idle while it wrote its file, and a second
  began on top of it. A change refused busy runs again once the page is idle,
  as a batch's calls already did. `--trace-args` also keeps the first 500
  characters of each answer, so a refusal can be read after the run.
- **Opening a project no longer moves what was measured** (2026-10-30). Every
  fitted element was fitted anew on opening, and could land elsewhere: one cone
  came back 2.42 mm along its axis and 0.17° off, with nothing changed. Each
  fit now stands as saved, and only the surface it was measured on is read
  again; an element saved without a fit is fitted.
- **The volume error reads over a hole in the reference** (2026-10-30). A hole
  in the reference's mesh left whole columns reading as inside, up to the top
  of the grid, and stood a false lump on it. Such columns are now read from the
  ones beside them, and the answer says where (`referenceOpen`), with
  `warnings`.
- **`scan.qa` calls a skin closed when its rims are only pinholes** (2026-10-30),
  rims of 2 % of the part's diagonal in all, with the same advice as a skin with
  no rims.
- **`view.render` waits for a map it has to read** (2026-10-30), up to 35 s,
  and says how far it got if it is not read.
- **Agents: `scanruler_read`, and a job's picture** (2026-10-30). The new
  `scanruler_read` reads an answer too long to carry, and text files beside the
  scan, in parts, for an agent with no folder access. `scanruler_wait` for a
  job now brings the job's picture with its answer. The note on a slow job says
  when the tab is hidden.

- **The README explains automatic reverse engineering** (2026-10-30). A new
  section says how an agent turns a scan into a solid on scanruler.com, where
  that reaches its limits, with four measured runs, and what to do when a part
  does not come out right.
- **A step of the history answers in brief** (2026-10-30). `history.undo`,
  `history.redo` and `history.restore` answer the step and a short `after`
  instead of the whole session, which ran to 12 k on a modelled part;
  `detail: "full"` gives it as `state`, as before. An agent reading `state`
  from these answers needs that flag. Both wait for the rebuild the step set
  off, so what they say is the part after it.
- **Section offsets count from zero** (2026-10-30). `section.render` with a
  coordinate plane by name and `offsets` counts from the world's zero, as
  sketch planes do; it counted from the part's middle, so a slice meant for
  Z 5 could land 14 mm off. Without `offsets` the plane still lies through
  the part's middle.
- **Guides read in two steps** (2026-10-29). A guide's section that opens
  with `<!-- read when: … -->` is left out of a whole read and listed under
  `later` with its moment; `guide.read { topic, section }` gives it whole,
  and the index shows when. The page keeps which guides and sections were
  read, so a workspace can say when a step comes before its reading.
- **Shorter tool descriptions** (2026-10-29). An agent is handed every
  tool's definition at the start of a chat — 360 kB on the hosted build.
  Each description now says what the tool does, needs and answers; the
  how-to that stood in them is in the guides' command shapes, read by
  section when needed. The longest schemas' field texts are cut the same
  way.
- **scanruler-mcp lists the namespaces you name** (2026-10-29). `--tools`
  takes a comma list of namespaces, plain (only these, with the server's
  own) or with `-` (all but these): an agent whose task stays in one
  workspace no longer carries every other's tools in every turn. Fixed at
  start; `full` and `compact` as before.
- **CLA wording** (2026-10-29). Signing is the comment `I agree to CLA.md`;
  section 4.2 now points at the licence list in CONTRIBUTING.md instead of
  banning "other copyleft" licences, which contradicted the MPL-2.0 allowance
  there. Signatures on file stay valid.
- **New logo** (2026-10-29). The top bar and the browser tab wear the new
  ScanRuler mark instead of the blue "SR" tile, and the README opens with
  the logo. The full set (marks, wordmarks, light, dark and mono) is in
  `docs/brand`.
- **Curved strips told from faces** (2026-10-29). `scan.segment` grows
  each plane until its fit nearly reaches `maxRms`, so a gently curved wall
  used to come back as a row of "planes" a few degrees apart, each just
  inside the limit, that read like facets. Each region now says when it is
  a strip of a curved surface (`curved`, with its sagitta), each neighbour
  whether it joins smoothly or at a crease (`smooth`; neighbours within 35°
  are listed even past the limit), and `curvedRuns` joins the strips of one
  surface and says how to model it — a profile extruded along a direction,
  one cylinder, or freeform. The answer also gives `maxRms` and the scan's
  `noise`. On a 1 M-vertex die-cast part a side wall that came out as ten
  planes reads as one run of an extruded profile.
- **Height maps on a plane in the sketch's frame** (2026-10-29).
  `scan.heightmap` and `scan.outline` on a plane element lay u and v as a
  sketch on that plane has them, also when they look at it from the other
  side, and say `flipped: true` then. A plane element's map used to answer
  v reversed.
- **Long guides read in parts** (2026-10-29). `guide.read` on a guide
  longer than one answer carries gives its sections in order while they
  fit and names the rest in `sectionsLeft`, each to read by section,
  instead of an answer the agent's client writes to a file.
- **scanruler-mcp keeps its working files apart** (2026-10-29). A batch's
  pictures and answers too long to carry now go into `scanruler-work`
  inside the open scan's folder, apart from your own files; the result
  names the folder.

- **Millimetres or inches** (2026-10-29, issue #16). **Settings → Units**
  switches every length the app shows or takes between millimetres and
  decimal inches: element rows, dimensions and tolerances with their limits,
  the pins on the part, deviation and thickness maps with their legends and
  ranges, sections, the 2D sheet, every number field, and the status line.
  Inches get one decimal more than millimetres and never fewer than three
  (0.001 mm reads 0.0001 in), areas read in in², volumes in in³; angles,
  percentages and pixels are unchanged. Steps and suggested figures in
  inches are round inch figures. The choice is remembered in this browser.
  Only the screen changes: what is measured, saved in a `.scanruler`
  project, written to STEP, 3MF and the sheet's SVG, and answered to an
  agent stays in millimetres, so switching moves nothing. The copied
  summary and the reports say "Lengths in inches" when they are.
- **STL in inches** (2026-10-29). **Export mesh ▾** offers an STL in
  millimetres, an STL in inches — its vertices divided by 25.4, for a
  program that reads an STL as inches — and a 3MF. The STL in the units
  shown comes first. The STL import question is unchanged; its default in
  Settings is now called **STL import units**.
- **2D sheet in inches** (2026-10-29). With inches chosen, a calibrated
  sheet's DXF is written in inches (`$INSUNITS` 1, five decimals) and its
  CSV in inch columns. The SVG stays in millimetres at 1:1, as it says.
- **Agents see the units on screen** (2026-10-29). `session_state` has
  `ui.units`, `mm` or `in`, so an agent can tell the person where to look;
  every answer stays in millimetres, and the measure guide says so.
- **A check for lengths that say mm** (2026-10-29).
  `node scripts/check-units.mjs`, run in CI beside the plugin boundary,
  fails on text in the app that writes mm itself instead of going through
  the units module (`src/core/units.ts`).

## 0.8.6 — 2026-10-29

- **Drop-down lists open upward when there is no room below** (2026-10-29).
  On a short screen, the formats under **Export mesh ▾** could open below the
  bottom of the panel, where they were cut off. Scrolling closed the list,
  so there was no way to reach them. That list, and the lists that choose a
  reference, now open above their button when there isn't room below and
  there is more room above.
- **Workspaces in beta are off until switched on** (2026-10-29). A
  workspace of the hosted app that is still in beta no longer shows among
  the tabs by default. **Settings → Beta** lists each one with a switch;
  the change takes effect when the page is reloaded. A project made with a
  beta workspace keeps that work while the workspace is off.

## 0.8.5 — 2026-10-28

- **Releases on GitHub** (2026-10-28). Every version is now published as a
  release of the GitHub repository, with its notes from this changelog.
- **The README shows the hosted app's own workspaces** (2026-10-28). The
  two workspaces that only scanruler.com has, closed source and not part of
  this repository, are now described in the README with a picture each.
- **A new tab no longer offers the checkpoints of tabs still open**
  (2026-10-28). Opening ScanRuler in a second tab showed "A local checkpoint
  is available" for the work going on in the first one. Only checkpoints
  left by tabs that were closed or crashed are offered now. On a plain-HTTP
  address on the local network, where the browser can't tell which tabs are
  open, every checkpoint is still offered.
- **Keys 7, 8 and 9 turn to the other iso views** (2026-10-28). **0** has
  always turned the part to the iso view from the front right. Now **7**
  turns it to the front-left corner, **8** to the rear-left and **9** to the
  rear-right, all from the same height above. The view commands take them
  as `iso-front-left`, `iso-rear-left` and `iso-rear-right`.

## 0.8.4 — 2026-10-28

- **Click the part to move a section there** (2026-10-28). While a section
  is being made or edited, a click on the scan slides its plane to the spot
  clicked. Its direction and any tilt are kept. A fitted element with no
  direction of its own, such as a sphere, counts as part of the scan for
  this. Before, the plane could only be moved with the arrow or by typing
  the offset.
- **Section gizmo keeps its size on the screen** (2026-10-28). The arrow
  and rings on a new section plane were sized to the part. Zoomed in, they
  filled half the viewport, and zoomed out they were too small to grab. They
  now stay the same size on the screen at any zoom.
- **Sections count as planes in constructions** (2026-10-28). Any
  construction that asks for a plane now also takes a section, as the plane
  it was cut on: a midplane between two cuts, an offset from a cut, the
  line where a cut meets a face, the point where an axis pierces a cut, and
  the circle where a cut crosses a cylinder or a sphere. Choose the section
  from the slot's list or click its cut on the part. A section can also be
  the seed of a symmetry search and the reference plane an element is
  aligned to. What is built on a section follows it when the section is
  edited, and goes with it when the section is deleted. `element.construct`
  takes a section by name or id wherever it takes a plane.

## 0.8.3 — 2026-10-28

- **A shorter README, with pictures** (2026-10-28). The README now covers
  what each workspace does, how to start, the file formats and the agent
  setup, with a screenshot of every workspace. The full reference moved to
  `docs/manual.md`, and testing, releases and deployment to
  `docs/development.md`. While moving it, two stale statements were
  corrected: a STEP file opens as the scan too, and the agent helper needs
  Node.js 22. `scripts/readme-shots.mjs` retakes the pictures.
- **3MF in and out** (2026-10-28). A scan or a reference can be opened from
  a 3MF (issue 14). The file says its own units, so it opens at the right
  size without the question an STL asks. Its build is read as the slicers
  lay it out: objects, components in other model files, transforms and
  mirrored copies, all as one part. Colours from colour groups and base
  materials, and textures packed in the file, are put on the vertices as a
  textured OBJ's are; a single display colour is not. In a slicer's project,
  the modifiers, support blockers and enforcers and negative volumes that
  PrusaSlicer, Bambu Studio and Orca keep beside the part are left out.
  Every mesh export is now **Export mesh**, which asks for **STL** or
  **3MF**. A 3MF says millimetres, keeps the scan's own colours and welds
  the mesh closed where its vertices meet. `export_stl` takes
  `format: "3mf"`.
- **Drop overlay no longer sticks** (2026-10-28). Dropping a file into the
  window could leave the "Drop your STL / PLY / OBJ here" overlay standing
  over the part after it had opened — Chrome on Windows can announce the
  drag entering again after the drop (issue 15). The overlay now stays only
  while the browser keeps reporting the file held over the page, and the
  first mouse move takes it down.
- **No more spikes on a shadow's corners** (2026-10-28). At a coarse
  tolerance and little play, a rounded corner could be read as two corners
  with a short stub between them, a spike sticking out of the outline. It
  stayed within the tolerance, but no one would draw it that way (issue 13). A short line
  that turns out and straight back is now taken out where its neighbours
  meeting, or one line in its place, still keeps the outline between the
  play and the play plus twice the tolerance; a real step in the part stays.
- **A shadow is drawn in the middle of the part** (2026-10-28). A shadow
  has no Offset any more, since it is the same outline wherever its plane
  lies along the normal and the field was easily confused with Play. Its
  outline now lands in the middle of the part's thickness, centred in the
  extruded block, and the plane keeps only the rings that tilt it. The row
  reads "shadow onto Plane 1", and `section_cut` refuses an `offset` given
  with a shadow. A cut's Offset has a tooltip now too.

## 0.8.2 — 2026-10-27

- **Project shadow** (2026-10-27). A section can now be a *shadow* instead
  of a cut — **Kind: Cut | Shadow** at the top of the section box: the whole
  scan projected along the plane's normal onto the plane, kept as its outer
  boundary, closed loops with holes marked. It is the part's widest outline
  with every indentation filled — where every single cut through a notch is
  smaller — which is what a straight-walled bin, a foam cutout or a pocket
  for the part is drawn from (issue 13). The outline is the mesh's own
  silhouette refined to floating-point accuracy, and is kept read as lines
  and arcs (a round loop as a circle) to a **Tolerance** (0.1 mm by default),
  always outside the part: each piece is checked against the exact silhouette
  and lies between the **Play** and the play plus twice the tolerance outside
  it — 1 mm of clearance by default, 0 for the part's own outline, a
  negative play a press fit. **Round
  below (°)**, 30° by default, rounds every corner where two lines meet
  turning by less than that with an arc tangent to both, so a curved side
  read as a run of short lines comes out smooth; sharper corners stay sharp,
  and 0 keeps them all. The box and the row read the loops, the area inside
  the outline and that band ("2 loops · 11 243 mm² · 0.05 to 0.25 mm outside
  the part"); the row says "shadow onto Plane 1, +3.000 mm". On the 2D sheet
  a shadow is measured like a cut, and the DXF and SVG write its outline as
  LINE, ARC and CIRCLE rather than a polyline. Sliding the plane only moves
  the outline, so it follows the arrow without being taken again. For
  agents: `section.cut` takes `kind`, `play`, `tolerance` and `smoothDeg`,
  and a shadow's answer gives its loops, area, band and the part's extent
  along the normal. Projects without shadows load and save as before.

- **Extruded shadow as a STEP solid** (2026-10-27). **Extrude to the part's
  thickness** in a shadow's box, on by default, stands the outline up as a block along the
  plane's normal, from the part's lowest point to its highest, drawn
  translucent through the part — and Export STEP (Solids & faces) writes it
  as a solid named after the section, one per outer loop: a planar face at
  each end bounded by the outline and its holes, and a side face per line or
  arc, so a rounded rectangle is eight side faces and two caps. A body CAD
  can shell, cut and sketch on, without a stop at the 2D sheet. For agents:
  `extrude` on `section.cut`.

## 0.8.1 — 2026-10-27

- **Wall thickness histogram on from the start, and readable** (2026-10-26).
  The distribution beside the wall thickness scale is shown without being
  asked for (the panel's checkbox still hides it). Hovering a bar reads out
  the stretch of the scale it counts, how many points fall in it and their
  share of the measured ones; the end bars, which also hold everything past
  the scale, read open-ended. The deviation map's histogram reads out the
  same way.

- **Told before the scan is replaced** (2026-10-26). When another version
  of the scan is put in place under the session — an edited one, or the one
  before it on a step back — the workspaces now hear of it just before the
  old version leaves the scene (`swapping` beside `swapped` in the scan
  events), so whatever they placed on its surface can be read off it and
  carried onto the new one instead of dropped. The map legend can call out
  a value on its ramp, with the stretch from it to another hatched along
  the ramp's edge, for a band read differently inside a scale (`marks`).
  Nothing changes on screen in the app's own workspaces.

- **No fit deviation under Best fit** (2026-10-26). The panel showed the
  best fit's RMS over the points it sampled, which read as the scan's
  deviation from the reference — it is not. The map and its statistics are
  the deviation; the fit's own number is gone from the panel. The warnings
  for a fit that landed wrong or slides along one surface stay.
- **Textured scans in colour** (2026-10-26). A scanner that captures colour
  writes three files: the OBJ, its material library (`.mtl`) and the image.
  Picked together in any Open dialog, or dropped together or as their
  folder, they open as one scan that wears its colours. Each vertex takes
  the image's colour where its texture coordinate points; the scan's grid
  is about as fine as a scanner's texture, so little is lost. The scan's
  menu on the view bar gains **Colours**, to show the plain surface
  instead. Element tints, maps and the marking are drawn over the colours
  as over the plain surface. An OBJ opened alone opens plain and names the
  files it still wants. Projects keep the three files and reopen in
  colour. An edit of the scan is colourless; undoing it brings the colours
  back.
- **STEP opens as the scan** (2026-10-26). A STEP file now opens wherever
  a scan does, not only as the Deviation workspace's reference. It is cut
  finer than a reference: the reference's flat faces stay a few large
  triangles, where a scan's place wants vertices to fit on and triangles
  to cut. Its edges are at most a 250th of the part's diagonal, or the
  converter's own default where that is finer (about 240 000 triangles on
  a 20 mm cube). The status line says the chord tolerance it was cut to,
  and whether surfaces failed to convert. Dropped in the Deviation
  workspace while a reference is wanted, a STEP file is still taken as the
  reference.
- **scanruler-mcp 0.5.0** (2026-10-26): the version for a new group of
  commands a plugin of the hosted app brings; the server itself is unchanged,
  and lists them from the page as it does every command.

## 0.8.0 — 2026-10-26

From an agent's run on a scooter lamp housing (2026-10-25):

- **Seeds on two surfaces are said** (2026-10-25). `element.fit` with
  several seeds grew one surface and said nothing of a seed it could not
  reach: two seeds on two bands 23.5 mm apart gave the second band's plane
  alone. Each seed now answers `inRegion`, `offMm` and `deg` from the
  fitted element, and a seed left out warns — on another surface ("seed 1
  lies 23.52 mm off it, turned 18.4° — fit each on its own, or mark both
  …") or outside the region it grew to. A seed that grew nothing is no
  longer part of the region, its box, extents or fit. One seed answers as
  before.
- **Guides read in one answer** (2026-10-25). Two guides read together had
  grown to 93 k characters, past what an answer carries, and were written
  to a file. `guide.read` with several topics now answers those that fit in
  about 80 k, in order, the first always whole, and names the rest in
  `next` with the call that reads them. A test reads every `guide.read` a
  guide quotes under the cap.
- **A mark answers the mark** (2026-10-25). `scan.segment { mark }`
  answered the whole region list again with every mark: 8 k characters
  each to mark four regions. It now answers `{ found, considered, claimed,
  marked, region }`, the list only with `list: true`, and `mark` takes
  several ids, their points together.
- **A framed view is the size asked** (2026-10-25). `view.render` and
  `view.set` `frame: { at, size }` made `size` the picture's width, so a
  landscape picture at 40 mm showed 25 mm up. The size × size square now
  fits the picture, its shorter side, and the answer gives
  `mmAcross: [w, h]`.
- **Places in world coordinates** (2026-10-25). Each sheet a section, a
  height map or an outline is read on has its own origin — the part
  centre's foot, an element's centre, an axis, the world origin's foot —
  and a place worked out in the wrong one framed empty space.
  `section.render` takes `frame: { at: [x, y, z] }` or
  `{ world: { min, max } }`, `scan.heightmap` and `scan.outline` take
  `box: { world: { min, max } }`, and `scan.pattern` takes heights as
  points. `section.render` always answers its sheet, and `section.cut`'s
  plane gives `basisU` and `basisV`. A height map on a plane element gives
  the element's centre in [u, v], and where few cells meet the scan it says
  where the scan lies (`scanLies`).
- **Opening with discard stops what keeps the session busy** (2026-10-25).
  Opening a project or a scan with `discard: true`, or starting over, was
  refused while a plugin's work kept the session busy — for good, when
  that work never finished. They now stop it first (`registerBusy` takes a
  stop), and a command marked `interrupts` runs at once beside the change
  that waits on the work it stops.
- **scanruler-mcp 0.4.5** (2026-10-25):
  - **Spills go where the scan is:** an answer too long to carry, and a
    batch's pictures, go into the folder the open scan was opened from
    through this server, else the output folder — no longer the folder
    last saved into, which was the previous part's.
  - **The idle wait says what the page is at:**
    `scanruler_wait { for: "idle" }` still running at its time answers
    `busy` (a build's step and how long it has run) and `running` with
    `runningS`.

- **A viewport layer can take the left-drag** (2026-10-25). A layer drawing
  in the 3D viewport had no way to keep the camera still while something
  of its own was dragged: the press was the layer's, the drag turned the
  view as well. `SceneLayerHost.claimDrag` takes the plain left-drag from
  the camera while the cursor is over what the layer drags — the camera
  then turns on Shift and the other buttons, as it does for the brush and
  the extend grips.
- **A sparse solver and paths along a scan** (2026-10-24), two pieces of
  geometry for other code to build on: sparse matrices with conjugate
  gradient and BiCGSTAB (`src/core/fit/sparse.ts`), and the way between
  two points along a triangle mesh — the plane cut through them, within a
  tube round the straight line, or along its edges where a hole is in the
  way (`src/core/geometry/scanPath.ts`). The cut visits only the grid cells
  the plane passes through, and the way along the edges is an A* search
  over arrays kept between searches: on a two-million-triangle scan a
  60–100 mm path takes 3 ms instead of 29 and a way along the edges 13 ms
  instead of 113 at the median, the paths the same.
- **Contributor License Agreement** (2026-10-24). Outside contributions
  are now accepted against a written CLA ([CLA.md](CLA.md)): the contributor
  keeps their copyright and licenses the contribution to the author under
  any terms, which is what lets the app stay AGPL and still be licensed
  commercially. A bot asks for the signature on a contributor's first pull
  request and records it on the `cla-signatures` branch; CONTRIBUTING.md
  says how. The one outside code change merged before this — the guard
  against viewport labels looping while being spread apart — was written
  anew: the spreading now runs a counted number of rounds, one per label
  already placed, with sub-pixel slack in the overlap test, instead of
  running until the arithmetic says the labels are clear.
- **Sphere fit with a known diameter** (2026-10-24). A precision ball —
  a gauge ball, a ballbar's — can be fitted with its diameter held: type
  it under *Known Ø* while fitting a sphere, and only the centre is
  fitted. On a ball scanned only partly the free fit's diameter and its
  centre trade off, so a scan a few µm off towards the edge of the cap
  moves the centre several times as far; holding the true diameter keeps
  it in place. Under the field: the diameter the points give when it is
  free, and how far holding it moved the centre. The value is that
  sphere's own, kept by the next sphere fitted after Create (a ballbar's
  second ball) and saved with the project. Agents give `knownDiameter` to
  element.fit and element.fit_marked; a diameter more than 1 mm or 10 %
  off what the surface fits is refused as the wrong ball or a typo.

From an agent's runs on a game controller's housing and a camera mount's
buckle (2026-10-24):

- **A tab older than its app says so** (2026-10-24). A page left open
  while the app was rebuilt or deployed under it can no longer load the
  parts it fetches on demand; every such command failed with the
  browser's "Failed to fetch dynamically imported module" while the rest
  worked. It now answers `stale_page`: "this tab is older than the app it
  came from (rebuilt since) — save the project, then ask the person to
  reload; the work is lost on reload otherwise", and `session.state`
  carries `stale` from then on. Vite's `vite:preloadError` counts too.
- **The page says who it is** (2026-10-24). The agent link's hello
  carries `pageId` and `since`, so the agent's server can tell a page that
  reloaded from one that only reconnected.
- **A name in an id** (2026-10-24). A name given where an `id` takes a
  number, on an object that has a `name` beside it, is refused with "a
  name goes in name", not "expected a finite number".
- **Asking for less, by the command** (2026-10-24). A command can say what
  a too-long answer should ask for next time (`askForLess`); the agent's
  server uses it in the note of an answer it had to write to a file.
- **Ramps between tiers** (2026-10-24). `scan.heightmap`'s `levels` leave
  cells steeper than `slopeDeg` out, so a recess with ramps read from
  below came out a box. Past a fifth of the map sloped, or where a ramp
  borders one tier only, the answer now gives `ramps` — each with its
  box, area and the levels it joins — and says "a section along them
  gives their profile".
- **scanruler-mcp 0.4.4** (2026-10-24):
  - **Strings of JSON:** `scanruler_batch` reads `calls`, a call or a
    call's `arguments` given as a string of JSON, as some clients send a
    large nested list; one that is not JSON is refused saying so ("calls
    came as a string that is not JSON"), with nothing run — not "give at
    least one call".
  - **A tab that reloaded:** when the tab that held work comes back as
    another page, the next answer says so (`pageReloaded`: "The ScanRuler
    page reloaded at 16:08 and holds nothing now …") and names the
    project last opened or saved here. `scanruler_status` gives
    `lastProject` (kept with `folders`), `page.since`, and `page.stale`
    once the page answered `stale_page`.
  - **Spills ask by the command:** a spilled answer's note takes the
    command's own `askForLess`.

From an agent's run on a game controller's add-on pack modelled as one
solid (2026-10-24):

- **A picture says whether it fitted** (2026-10-24). A picture after a
  framed one kept the frame's zoom, and nothing said so. `view.render`
  and `view.set` answer `fitted`, and `framedEarlier` (the box, or the
  place and size) while the camera still stands at the zoom an earlier
  `frame` left — a standard view keeps it; `fit: true` pictures the part
  whole. A fit, or a zoom by hand, forgets the frame.
- **"Crown of a bead" on curvature** (2026-10-24). A plane fit on a flat
  face with lettering on it warned of a crown: the relief spread its
  normals past 10°. The warning now needs the region curved as well — a
  quadric over it rising more across it than three times what the quadric
  leaves (`region.sagitta`) — or the region a sliver of what it spans.
  The spread stays in the answer.
- **The map on the reference without fans** (2026-10-24). A long sliver
  of the reference (a planar face fanned out from one corner, a cylinder's
  strips) was cut along its long edge only and stitched to its far corner,
  so the colours ran out from the corner across the face. Its other edges
  are cut as finely now: every triangle of the map is about the spacing
  across. A sliver costs a few readings a spacing of its length, and a
  large reference's spacing opens by those as well as by its area, so the
  map stays within its triangle budget.

- **deviation.volume** (2026-10-23). The volume error for an agent: the
  totals and the regions largest first, each a layer (a face standing off)
  or a lump (material there or not) with its box — a frame view.render
  takes — over the whole part or within a box. The measuring guide reads it
  before the surface patches.
- **Volume error** (2026-10-23). The deviation workspace compares the scan
  and the reference as solids as well as surfaces: *Find volume errors*
  lists the material the reference has and the part has not (excess) and
  the material the part has and the reference has not (missing) as regions
  with their volume and depth — a boss not modelled, a pocket not cut,
  behind a wall or inside a cavity too — largest first, drawn over the
  parts. Hover a row to light its region, click it to frame it. Where the
  scan has a hole the reference stands in for it; what the scan still does
  not say is *unsure*, never an error. Within the tolerance of the scan's
  surface a difference is noise, and nothing thinner than about two cells
  is seen. About 15 s on a 1.5M-triangle scan.
- **Progress shown** (2026-10-23). A long job that can tell how far it has
  got shows a bar on the card over the stage.

- **Workspace tabs say their name first** (2026-10-23). A tab folded to
  its picture showed only what the workspace is for when hovered; its
  tooltip now leads with the workspace's name.

From an agent's run on a wrapped assembly scan of a water pump (2026-10-23):

- **Cylinders on stepped bores** (2026-10-23). A bolt hole whose bore
  steps 0.5 mm wider partway down was refused, though the first estimate
  was right: the region grew the full length and its scatter failed the
  gate. Such a region is now split along the axis, and the fit answers the
  seed's part with the other as `second` (its radius, where along the axis,
  its share). A taper or a cone is not split. A refusal says what it
  found, rounds first — "R4.68 (σ 0.42 over 24.0 mm along the axis — two
  surfaces? give within, or seed nearer one end)" — and a guided fit lists
  the sizes in range first.
- **Holes a wrap closed** (2026-10-23). A bore's fit answers `closed: {
  from, to }` where its axis runs into the skin within a radius past the
  wall, with a warning. `scan.qa` on a closed skin with no rims says the
  wrap bridged the holes it did not see through.
- **A plane fit on a crown warns** (2026-10-23). `element.fit` plane says
  "the crown of a bead or round, not a face?" when its normals spread over
  10° or it fills under 15 % of its box (`fill` in the region's reading).
- **Patches say feature or texture** (2026-10-23). Every deviation patch
  answers `volume` (mm³ past the tolerance), `depth` (median distance) and
  `kind`: `"feature"` for one at least 4 mm² (and 25 spacings²) and twice
  the tolerance deep, else `"texture"`. `deviation.hotspots` answers
  `features: { count, shareOfExcess }` and that each feature patch is
  material missing or misplaced. Every place the person pointed at on the
  run's part was a feature patch.
- **Refusals by the value's own type** (2026-10-23). A value no branch of
  a choice takes was refused by the closest branch, which for an object
  could be a number's ("expected a finite number"); the branch its type
  fits now speaks.
- **A picture says why something is not in it** (2026-10-23). `view.render`
  and `view.set` answer `<key>Why` for a view key that is off and that
  `show` did not put away, where its workspace can say why.
- **scanruler-mcp 0.4.3** (2026-10-23):
  - **The person's notes kept:** an answer cut to a brief keeps `notes`, a
    level down too, and a batch answers the last notes at its top.
  - **The time:** `scanruler_status` answers `server.now`, local time with
    its offset.
  - **Spills where the agent can read them** (2026-10-24): an answer too
    long to carry, and a picture in a batch without a path, are written
    into the folder of the scan or project last opened or saved — where an
    agent kept to that folder can open them — and into the output folder
    only before any; the note says which.

From an agent's run on a bracket with the person's notes (2026-10-23):

- **Pictures one at a time** (2026-10-23). Two pictures asked for at once
  shared the one camera, and both came back as the second. `view.set`,
  `view.render`, `section.render` and `flat.render` now take the viewport
  in turn, putting back what they hid before the next one starts.
- **Plane names everywhere** (2026-10-23). "XY", "YZ" and "XZ" (or "ZX",
  any case, with or without "plane") name the coordinate planes in every
  command that takes a plane: `section.render { plane }` and
  `element.construct`'s refs took them for an element's name and refused.
  Answers and the base planes spell the third one "XZ plane"; the section
  in the session's state is named so that `section.cut` takes it back.
- **A picture says why it has no colours** (2026-10-23). Outside the
  Deviation workspace `view.render` answered nothing about the map, and
  pictures came out grey. With a map measured, it now says the Deviation
  workspace isn't on screen and how to switch; a plugin's workspace can say
  which map it paints itself.
- **Auto-align says how square it came out** (2026-10-23). `align.auto`
  answers `square`: its largest flat face's tilt, and per axis the faces
  square to it with theirs, by area — a drafted wall leans by its draft,
  not by the alignment. `level: "largest"` squares the largest face exactly
  and settles the rest about it.
- **The map on the reference reads faster** (2026-10-23). Readings welded
  on number keys and the facing search tried near first: the reference
  side of a two-way comparison takes about a third less, with the same
  readings. Its progress names each phase.
- **scanruler-mcp 0.4.2** (2026-10-23):
  - **Pictures and files never written over:** a picture or file written
    into a folder is numbered past one already there, and two written at
    once get two names.
  - **Relative paths from the scan's folder:** a batch's `file`, `$file`,
    files to open and outputs' paths are taken from the open scan's folder,
    or from the server's start folder with none open; `scanruler_status`
    gives both.
  - **Batches say what they undid, and check names first:** each call a
    rollback took back answers `undone: true` (`callsUndone` counts them);
    a batch whose calls would give one name twice, where the page keeps
    names unique, is refused before anything runs.
  - **Progress on jobs:** a running job answers its phase and percent in
    `scanruler_status` and `scanruler_wait`, whether or not the client asked
    for progress notifications.
  - **Guides arrive whole:** `guide.read` answers up to 90 000 characters
    before going to a file; a spilled guide's note names `section`.
- **scanruler-mcp 0.4.1** (2026-10-23): **the old connector named when it
  is another app's.** Copies of the server share the tab: the first holds
  its connection and the others relay through it. The page judges the copy
  holding the connection, so with an old copy left running in another app,
  an up-to-date agent was told to update an app that was already current.
  The holding copy now tells the relaying ones its version
  (`server.holder.version` in `scanruler_status`), and a relaying copy's
  `serverTooOld` says the other copy is the old one and that quitting the
  app that started it lets a current copy take over. The status tool says
  what `server.role` — `holder`, `relay`, `none` — means. The page's banner
  adds that the old connector may be another app's.

## 0.7.0 — 2026-10-23

- **Guides for agents, served by the app** (2026-10-23). `guide.read`
  gives an agent the workflow and judgement for a task, written for the
  build it is connected to, so no copy kept elsewhere goes out of date. With
  no topic it lists the guides with their sections and what each costs in
  tokens; with a topic it gives that guide whole, or one section of it. The
  measuring skill's text is now the `measure` guide and its reference
  `measure-reference`, and `skills/scan-measuring` only points at them.
  A plugin can add guides of its own. Until a guide has been read,
  `session.state` says where they are, and scanruler-mcp's instructions
  tell an agent to read one before its first step.

From an agent's second run on a scooter handlebar cover (2026-10-23):

- **An out-of-date connector says so** (2026-10-23). The page knows the
  oldest scanruler-mcp its commands work with. A server older than that
  — every one before 0.4.0 — gets a banner in plain words with one line to
  copy for Claude Code, Codex and Claude Desktop, and "quit the app
  completely and open it again"; `session.state` says `serverTooOld` for
  the agent. Settings shows the connected server's version.
- **Marking a query marks it all** (2026-10-23). `scan.query { mark: true }`
  marked only the vertices it answered, thinned to its limit — 983 of
  11,786 on a face — so a fit on the marked points used a twelfth of them.
  It now marks every vertex that matched, and with `mark` it answers the
  counts alone unless `fields` asks for more.
- **Pictures as wide as asked** (2026-10-23). `view.render frame { at, size }`
  shows a view `size` mm wide in every view; it framed a cube of that size,
  about 1.6× wider in an iso view. `show` puts back exactly what it changed
  after the picture, also when one of its keys is refused, and `false` on a
  key the workspace on screen does not have is answered as `absent` instead
  of failing the picture.
- **Sections on an element's plane** (2026-10-23). `section.render { plane }`
  takes a plane element by id or name and cuts in the frame a sketch on it
  gets, or a workspace's sketch plane as `{ sketch }`. With `offsets` the
  answer's `sheet` gives its `origin` too.
- **Large tori and two-surface cylinders** (2026-10-23). A torus fit takes
  a spine up to five times the scan's diagonal — a long, gently bent tube
  fits as R592 / r75 — and a torus turned down for its size says the limit.
  A cylinder fit warns when its region is two surfaces, such as a tilted lip
  over an upright wall, naming the second part's share, its band along the
  axis, the angle between the axes, both radii and how far each part's
  normals lean.
- **Draft patches that stay on their wall** (2026-10-23). `scan.draft` joins
  only points facing within 20° of the patch's mean, so a smooth freeform
  wall comes in patches that turn 40° at most (`turnDeg`) instead of one
  patch running round the curve. `split` — a plane, a coordinate plane or
  `"symmetry"` — keeps patches to one side of a mirror plane.
- **A name in a number field says where it goes** (2026-10-23). A command
  field that takes a number can name the field its expression goes in;
  a name or an expression given in its place is refused with the way to
  write it.

- **Sections know which side the material is on** (2026-10-22). Every
  point of a section's cut carries the direction out of the material, read
  from the scan's triangles. `section.get` takes `skin: "outer" | "inner"`
  to read one skin of a thin wall alone, without the ribs and bosses inside
  it, and `facing { dir, withinDeg }` for the points that face a way; each
  chain then comes back as its runs on that side.

- **Sections through an axis** (2026-10-22). `section.cut` takes
  `across: { axis, angleDeg }`: a plane through a cylinder's, cone's,
  line's or circle's axis, or through the X, Y or Z axis, turned about it.
  Its sheet is a half section — u the distance out from the axis, v up it —
  at every angle and never mirrored. The section keeps its axis and angle,
  and the angle can be changed in the section editor.

- **Draft keeps a thin wall's two sides apart** (2026-10-22). `scan.draft`
  grows its patches from point to neighbouring point while they face
  within 20° of each other, so the two sides of a blade or a rib are two
  patches facing opposite ways, and a boss's or a hole's round side is one
  patch marked `round: true`. A wall nearly square to the pull is no longer
  split in two by its noise. Grouping points into patches is quicker too,
  for the deviation's hot spots as well.

- **Repeats round an axis** (2026-10-22). `scan.pattern { axis, at, radius }`
  cuts the scan square to an axis at each height and turns each cut
  against itself. It answers how many copies there are, their pitch, where
  the first lies, and how far each copy's outline lies from the others
  turned onto it. Round outlines about the axis come back as rings, with
  how far their centres lie off it.

- **Height levels from the flat cells** (2026-10-22).
  `scan.heightmap { levels: true }` leaves out the cells on a slope steeper
  than `slopeDeg` (10° by default; 90 keeps every one) before it counts
  levels, and answers how many as `sloped`; the noise that sets the gap
  between levels is read on the flat cells alone. Two tiers joined by a
  fillet's ramp came back as one level, and now are two.

- **Holes and outlines from the scan** (2026-10-22). `scan.qa` numbers each
  open rim and gives its circle where one fits, and
  `element.fit { kind: "circle", rim }` makes it an element. The new
  `scan.outline` reads the scan's outline along an axis or onto a plane:
  straight sides met at corners, corner rounds, arcs and circles, with how
  far the scan strays from it. Rims are walked in order whichever way the
  scan's triangles are wound.

- **Reading the scan without vertex lists** (2026-10-22). `scan.query`
  answers just the count or just the vertex numbers (`fields`), and
  `mark: true` leaves its points marked for the next command.
  `element.fit_marked` takes a box and a facing direction, as
  `scan.fit_surface` does.

- **align.datum says what it centred** (2026-10-22). A first alignment
  answers `centred` with the coordinates it put on the scan's box centre,
  and `keepFree: true` leaves them where they are. Where a face parallel to
  the levelling plane, within 5 mm of it, holds more of the scan, the
  answer says so (`parallelFace`) — the part may stand on that one.

- **Fit refusals that name the axis** (2026-10-22). A cylinder or cone
  refused because its axis lay off the one given names that axis, a point
  on it, how far off it lay and how many points it held, and suggests
  giving that axis or dropping it.

- **Values sent as strings** (2026-10-22). Commands take `"true"` and
  `"false"` where only a boolean fits, and an id sent as a string (`"185"`)
  where nothing is named so — some agents' clients send every value as a
  string.

- **The map on the reference waits for itself** (2026-10-22). Asking for
  the map on the reference while it is being measured waits for that run,
  instead of saying it could not be measured and leaving the run to
  collide with the next change.

- **A surface's cut in a section picture** (2026-10-22). An outline can say
  it is the cut of an open surface: it is drawn in a colour of its own with
  its ends marked, and never counts as the inside of the material.

- **Pictures without elements** (2026-10-22).
  `view.render { show: { elements: false } }` also puts away the selection
  outline and the ghost of a fit being made.

- **An agent's jobs, kept on the page** (2026-10-22). The page keeps the
  outcome of the last hundred commands an agent's server ran as a job,
  read with `session.recent`, so a restarted server can still say what a
  job did. A command can be marked `long`, and the server then runs it as
  a job. A run can be marked deferred: more changes follow straight after
  it, and work only the last needs waits for the last (`registerSettle`).

- **scanruler-mcp 0.4.0** (2026-10-22):
  - **No call held past a minute.** `--answer-within <s>` (default 45, or
    `SCANRULER_MCP_ANSWER_WITHIN`): a change, a batch or a long read still
    running then answers `{ queued: true, job, after }` and runs on, and
    `scanruler_wait` waits no longer either and answers
    `state: "running"`. A bridge that cuts calls at 60 s no longer loses
    them.
  - **Jobs survive a restart.** A server copy started afresh still answers
    `scanruler_wait` for a job of the copy before it, from the tab's
    record (`session_recent`).
  - **A refused read keeps the batch's work.** `scanruler_batch` rolls back
    only when the refused call is a change; a refused read stops the batch
    and says what came before stands (`kept`). A call refused `busy` is
    run again once the tab is idle, and the rollback waits for idle too.
  - **Batches that build once.** `scanruler_batch { build: "end" }` sends
    every call but the last as deferred, so a run of model changes
    rebuilds once.
  - **The scan's folder is kept** beside `tools.json`, listed in
    `scanruler_status` and used by `scanruler_write` after a restart; the
    new `scanruler_files` lists it.
  - **Folders and files as arguments.** `scan_open` and `project_load`
    take a folder and open the one mesh or `.scanruler` in it, or list
    what is there. `{ "$file": path }` anywhere in a tool's arguments is
    that file's JSON.
  - **Stale tool lists say more:** which tools' definitions `changed`, and
    which page the list came from (`listedFrom`).
  - **The newest tool list wins** (2026-10-23). The list kept from the last
    page (`tools.json`) now carries that page's version, and the server
    takes whichever of it and the list it ships with is newer — a cache
    from an older page hid tools the server already knew. Plugin tools
    from the cache are kept. Asked for its tools while a page it knew is
    reconnecting, the server waits up to 3 s for it.
  - **Answers that fit in a chat** (2026-10-23). An answer over 40,000
    characters is written to a file in the output folder and the agent
    gets `{ truncated, file, bytes, keys, brief }`. `scanruler_status`
    lists the running jobs and the newest five (`jobsMore` counts the
    rest); `scanruler_wait { for: "idle" }` answers only what finished;
    the names of tools that changed come once, counts after.
  - **A path that is almost right** (2026-10-23). `scan_open` and the
    other file tools, given a path that does not exist, list up to five
    names in the nearest folder that do and are near it
    (`10-scooterHead` → `10_scooterHead`).
  - **The server keeps itself current** (2026-10-23). Once a day, in the
    background, it asks npm for the newest scanruler-mcp and fetches it;
    the next start runs that copy in its place, so an install that would
    otherwise stay on its first version — a global install, a copied
    folder — follows the releases with nobody editing a config. Every
    failure falls back to the copy that is there. It never runs from a
    clone of the repository, for a version pinned in the config, or with
    `--no-update` (`SCANRULER_MCP_NO_UPDATE=1`). `scanruler_status` says
    `server: { version, latest, handedOffFrom? }`; `--version` prints it.
    The install lines now say `scanruler-mcp@latest`.

- **Top bar on a laptop** (2026-10-22). The top bar fits its window again.
  It used to give up its words at fixed window widths that took no account
  of the part chip, the agent chip or the number of workspaces. On a 14″
  laptop that pushed Load, Settings and the GitHub key out of sight with
  nothing to show they were there. The bar now measures what it holds and
  folds only as far as it needs to: first the word "Project" and the part's
  counts, then the tabs' pictures and the brand's caption, then the tabs that
  are not open, which show just their picture, and last the words on the
  keys to the right. When even that does not fit, the end with keys out of
  sight fades out.

- **Deviation from a fitted element** (2026-10-22). The colour map is back on
  the scan. Since sharp edges became the default in 0.4.5, any scan with an
  edge sharper than the "Sharp from" angle was measured over the extra
  copies of its vertices made for shading as well. The scan refused that
  map and stayed bare, while the histogram and the report still showed
  results. The "matched" count and the statistics also counted those copies,
  and now count each vertex once.

- **SpaceMouse** (2026-10-22). The puck now moves the part the way the
  3Dconnexion driver does: sliding it left or right and tilting it forward
  or back no longer go the wrong way, and rolling it turns the part about the
  line of sight, which it did not before. The browser reads the puck without
  the driver, so the driver's own settings never reached the app; Settings
  now has a SpaceMouse speed and a switch to reverse each of the six axes.
  These only show once a SpaceMouse has been connected in that browser.

- **On a phone** (2026-10-21). The page no longer zooms: a pinch away from
  the 3D view used to zoom the whole page out and leave the app stuck in a
  corner of the window. A pinch on the view still zooms the part. The top bar
  scrolls sideways when it does not fit, a phone held upright puts the view
  on top and the panel beneath it, and a phone held sideways gets a lower top
  bar.

- **A batch from a file** (2026-10-21). `scanruler_batch { file }` runs the
  calls a script wrote to a JSON file, so a long generated run never passes
  through the conversation. The file holds `[{ tool, arguments }]`, or
  `[{ name, input }]` by the command's own name, as a list or under `calls`
  or `steps`. A relative path is taken from the server's folder.

## 0.6.3 — 2026-10-21

- **Sections measure as planes** (2026-10-20). A dimension takes a section
  as the plane it was cut on, in its dropdowns and by a click on its cut on
  the part. So a distance or an angle can be read off a cut put square
  through a rim, where there is no flat face to fit. Removing the section
  takes its dimensions with it. Tolerances keep to fitted planes, since a
  cut has no surface to read a form off. `dimension.add` takes a section by
  id or name.
- **Centres on the 2D sheet** (2026-10-20). Every circle and arc wears a
  cross at its centre.
  - A pick snaps to the centre of a circle, an arc or a point within reach
    before it snaps to an edge. Alt places it freely, as before.
  - New circle construction, **Through centers**: the best-fit circle
    through the centres of three or more holes. That gives a bolt circle's
    pitch diameter, and its form says how far the holes stray from it.
  - A construction or a 2D dimension takes its elements by a click on the
    sheet, a hole by its edge or its centre. A second click lets one go.

- **The scan's flat faces in one call** (2026-10-20). `scan.segment` finds
  the planar regions of a scan, largest first, each with its plane, σ,
  area, box and the regions it meets with the angle between them. On a
  700 000-vertex scan it takes about a third of a second. `symmetric` pairs
  mirror twins across a plane. `mark` leaves one region's points marked,
  and `element.fit_marked { marked: true }` fits them without sending the
  list.
- **A fitted plane says what it covers** (2026-10-20). `element.fit`
  answers the region it grew over (area, box, and for a plane how far its
  normals stray). A plane whose region spans two surfaces warns, saying
  where the second one lies, at what angle and how far off. Before, a box
  over two facets gave one plane, quietly. `mark: true` leaves the region's
  points marked.
- **Height maps square onto any face** (2026-10-20). `scan.heightmap`
  takes `plane` in place of `axis`: a fitted plane, a coordinate plane, or
  one given by a point and a normal, gridded in the plane's own u and v as
  a sketch on it has them.
  - `of: "deviation"` reads the deviation map where each ray lands.
  - `of: "relief"` reads the height less the surface around it, so icons,
    grooves and lettering stand out of a face that leans or curves.
  - `levels: true` gathers the heights into levels, each with its area
    (a button's tiers, a pocket's floor).
  - `grid: false` gives a finer picture without the numbers.
- **The deviation map as data** (2026-10-20). `deviation.export` writes a
  signed distance per scan vertex, or per sample on the reference, as
  binary PLY, NumPy .npy or CSV. Its share within tolerance is the one the
  state gives.
- **Section pictures that read like a drawing** (2026-10-20).
  - `section.render` takes `up` ("x", "y" or "z") to turn its sheet so
    that axis runs up: a side view with Z up.
  - Its grid falls on round world values on a section's sheet too.
  - On a sheet of several cuts, the titles and margin values no longer run
    into each other or into the scale bar.
- **Pictures that keep their shading** (2026-10-20). A picture of the 3D
  view is lit from a little above and left of the camera, with more fill,
  so a face square to the camera keeps its shading instead of going white.
  The screen's own lighting is unchanged.
- **The session says what it holds** (2026-10-20).
  - `session.state.project` tells whether the project has changes not yet
    saved (`unsaved`), as the top bar does, and counts the work it holds
    (`holds`).
  - A refusal to replace the session names that work, the project and
    whether it is saved.
  - Opening another scan says which reference part it kept
    (`referenceKept`). A reference made from the session's own work goes
    with it (`referenceDropped`).
- **Comparable deviation runs** (2026-10-20).
  - A reference made from the session's own work keeps the search distance
    as it was set, by hand or automatic. Before, every such load switched
    it back to automatic.
  - On a large reference, the readings on the reference open to a spacing
    that a small edit does not change, and the state says why it opened
    (`spacingOpened`).
- **align.datum says what a plane does** (2026-10-20). The description now
  says that a plane given as secondary puts its normal on the axis, and
  that points are used as given, not snapped to the scan.
- **scanruler-mcp: arriving at someone else's work** (2026-10-20).
  - `scanruler_status` shows what the page holds: the scan, the project,
    whether it is unsaved, and its work counted.
  - `scan_open`, `project_load` and `session_reset` take `saveTo`: the
    session is saved as a project file first, then replaced, in one call.
  - The new `scanruler_write` writes a .md, .txt, .csv or .json file
    beside the scan, kept to the folders the server opened a scan or
    project from. A report needs no other file access.

## 0.6.2 — 2026-10-20

- **A scan checked before modelling** (2026-10-19). `scan.qa` gives in one
  call the scan's open rims, its noise, and how thick the part is along an
  axis: how far faces that should be parallel are apart and which way the
  part thickens, with notes on what looks wrong. A plate scanned with its
  faces 1.3° apart now says so at the start.
- **Heights in one call** (2026-10-19). `scan.heightmap` gives the first
  surface met looking along an axis over a grid: a small grid of heights,
  empty where nothing is hit, and on request a picture coloured by height
  with a scale. Looking up from below reads ceilings and the underside.
- **Several cuts in one picture** (2026-10-19). `section.render` takes
  `offsets`: up to nine parallel cuts side by side, on one frame and scale,
  each labelled with its offset.
- **Fits that know which surface is meant** (2026-10-19). `element.fit`
  takes `side` (the inside of a bore or cup, or the outside of a boss),
  `radius` (a range), `axis` (a direction guess) and `within` (a box). A
  seed near a rim no longer takes the wrong surface, and a fit that finds
  none as asked names the radii it saw. `align.datum` says which
  coordinates its origin set, and where the origin point stands when the
  datums own the rest.
- **Nothing waits for good** (2026-10-19). A command that has not finished
  after 10 minutes, or its own limit, is given up on with the error code
  `timeout`: its undo step ends and the next command runs. A worker request
  can carry a time limit that starts once the requests ahead of it are
  answered. `session.state` says which command is running, since when and
  for how long.
- **scanruler-mcp: status that says what holds it** (2026-10-19).
  `scanruler_status` says when the tools a chat was given are no longer the
  ones the page offers (`tools.stale`, with what was added or removed —
  start a new chat). A server copy with no jobs says when it started and
  that an earlier copy's jobs are not known. A call dropped because the
  page or the server copy holding the link went away says the change may
  still have been made, and to read `session_state` before running it
  again.

- **Deviation pictures say what they painted** (2026-10-19). A full-part
  picture in the Deviation workspace could come out grey with nothing to
  say why — the map switch is kept in projects and no command could read or
  set it. `deviation.settings { show }` switches the map, the state reports
  it (`settings.show`), and `view.render` there answers `map` (the side,
  colour map and range painted) or `map: null` with `mapWhy` (switch off, no
  map measured, the reference side not measured, the reference put away, a
  split view, readings that do not fit the scan), and `mapNote` when the
  reference drawn over the scan dulls the colours. Renders and other
  commands wait for the map on the reference as they do for the scan's.
- **A plane cut for a picture alone has a sheet you can read**
  (2026-10-19). `section.render { plane }` laid its cut on any two
  directions square to the normal, from the point given: on the ZX plane
  u ran along −Z and v along −X, so a frame read off a section came out
  empty. It now lays the cut as a sketch on that plane has it — zero at the
  world origin's foot, u along the next coordinate axis round — so on a
  coordinate plane [u, v] are world coordinates.
- **scanruler-mcp: every picture in a batch is a file** (2026-10-19). A
  render inside `scanruler_batch` without a `path` lost its picture; it is
  now written to the output folder under a numbered name, and the call's
  result names it.

- **The deviation map on the reference** (2026-10-19). The map on the scan
  says where the scan stands off the reference, and nothing where the scan
  has no surface: reference material the part has not — a boss the part
  lacks — shows at best where it meets the wall, and reference surface
  nothing was scanned at never shows. The Deviation workspace now reads it
  the other way round too: the view bar's **On reference** key paints the
  reference by its distance to the scan, positive where the reference
  stands outside it, grey where no scan stands behind it, a reading past
  the search distance in the cap of its end. The reference is cut finer
  for it (`core/deviation/onReference.ts`: each triangle in rows about the
  spacing apart, so a long sliver costs its area, not its length), each
  vertex read off scan surface that faces its way and lies square under
  it — the far skin of a thin wall and the rim of a hole in the scan are no
  evidence. Measured on asking, kept beside the scan's map, gone with the
  alignment. For agents: `deviation.settings { on: "scan" | "reference" }`,
  the state's `onReference` (the share of the reference's area the scan
  stands behind, within tolerance, past the search distance and with no
  scan behind it, and the readings' statistics), and `deviation.hotspots
  { on: "reference" }` — its patches, `far` by side and `noScan`, the
  reference with no scan behind it, in patches.
- **Draft read off the scan** (2026-10-19). `scan.draft { pull, box?,
  nearDeg? }` gathers the scan's walls that run near a pull direction into
  patches, each with the angle it leans off the pull (positive lets go
  along it, negative is a back draft), its standard error and spread, area
  and which way it faces; walls are parted where the way they face jumps,
  so a box's four sides are four patches and a boss's round side one
  (`core/fit/draft.ts`).
- **Several views in one picture** (2026-10-19). `view.render { views }`
  takes two to six standard views, each fitted and named in its corner,
  laid side by side in one PNG — one look for an agent in place of four.
- **Pictures written and not shown** (2026-10-19). scanruler-mcp's picture
  tools take `inline: false` with `path`: the picture is written to the
  file and the answer says where, without the image — for the pictures an
  agent only delivers.
- **A section's picture names its world axes** (2026-10-19).
  `section.render` labels the grid in world coordinates where the sheet's
  u or v runs along a world axis, names the world direction across and up
  in the margins, and answers `axes` (per sheet axis the world axis it
  runs nearest, how far off it turns, the world coordinate at its 0).

- **scanruler-mcp 0.3.0** (2026-10-19) — the version for what the server
  gained since 0.2.0, the copy on npm: ScanRuler headless in the server
  (`--engine`, `--headless`), the compact tool list (`--tools compact`),
  batches that stand or fall whole, long changes as jobs, the trace of a
  run (`--trace`), and the tab's command list as of 0.6.1 for the tools it
  lists before a tab has connected.

## 0.6.1 — 2026-10-18

- **A probe of the tab hidden for real** (2026-10-18).
  `scripts/e2e-agent-hidden.mjs` runs an agent's round of calls — the scan
  queried, a sphere fitted, the view turned and pictured, a section cut and
  pictured, the steps undone — in a Chrome window on the screen, first in
  front and then minimised, which Chrome counts as hidden (no frames,
  timers held to a second and, after five minutes, to a minute; it waits
  `HIDDEN_WAIT`, 330 s, before the hidden round). It passes when no call
  hidden takes more than twice as long as in front, or half a second more,
  none stalls, and the status and the trace say hidden. `launchApp` in
  `scripts/e2e-lib.mjs` takes `headless: false` for a real window.
- **A sloped or curved patch measured** (2026-10-18). `scan.fit_surface
  { vertices | box, normal?, model? }` fits a patch of the scan — a sloped
  side, a twisted ruled face, a dome, a saddle, a fairing — as a height over
  its own best plane (`src/core/fit/heightSurface.ts`): a plane, a bilinear
  patch (a twisted face) and a full quadric, each with its coefficients,
  RMS and worst miss in the patch's frame, given in the frame the part is
  measured in now; the quadric also with its principal curvatures, their
  radii and directions and the shape they make (flat, cylinder, dome,
  saddle). With `model: "best"` (the default) every one is fitted and the
  simplest whose RMS is within a tenth of the lowest is named. A sphere's
  cap of R50 reads a dome of R50 ± 2, a cylinder's strip of R30 a cylinder
  along its axis, a twisted face bilinear.
- **A picture of a section, with the gap in red** (2026-10-18).
  `section.render { section, frame?, tolerance?, layers?, width?, height? }`
  draws a section as a PNG for an agent checking a slice: the scan's cut as
  points on the section's sheet (+u right, +v up, as `section.get` gives
  them), a grid in millimetres with its values at the margins, a scale bar,
  and what the workspaces' layers draw over it — outlines, such as a
  model's cut by the section's plane, and labelled pieces, such as a
  sketch's with their ids. Each scan point within ten tolerances of an
  outline is read against it: grey on it, red off it by more than the
  tolerance (the Deviation workspace's by default); the answer counts them
  (`gap`: read, over, outside and inside a closed outline, max, rms, and
  the box round the red to frame the next look) and gives the picture's
  `map` from pixels to sheet places. It is a picture tool, so
  `--tools compact` lists it. Workspaces add layers with
  `registerSectionLayers` (`src/commands/sectionLayers.ts`, exported from
  the plugin API) — the app draws the scan, a layer what it holds. In place
  of a section, `plane: { origin, normal }` cuts the scan there for the
  picture alone — no section is made, no undo step — and the answer gives
  the sheet's axes; `pictureOfSheet` and `sheetThrough` do the same for a
  workspace's own pictures.
- **What finished, said once; timings on any change** (2026-10-18).
  scanruler-mcp's `scanruler_wait { for: "idle" }` now waits for the
  changes still running as well as the tab's own work, and answers
  `finished`: every change done or failed since it last said so — a failed
  one with its error code and message, a batch with the call it stopped at
  — each once, a change the client was answered directly left out unless it
  ran past a minute (a client's wait). Every tool that changes the session
  takes `timings: true`, as a batch did: the answer adds the call's `ms`
  and the steps its build played (`steps.played`), which the server
  otherwise drops; inside a batch the batch's own flag decides.
- **A trace of an agent's calls, to measure a run** (2026-10-18).
  scanruler-mcp's `--trace <dir>` (or `SCANRULER_MCP_TRACE`) writes a line
  per tool call into a new file per session in `<dir>`: when it started, the
  tool, how long it took, bytes in and out, the error code of a refusal, the
  pictures, and whether the tab was hidden at its start and end. A batch's
  entries get a line each under the batch's call, a change started with
  `wait: false` a line when it finishes, `scanruler_wait` what it waited for
  and how many changes were running behind it, and the tool list each time
  it is handed out its size; the tab hidden or shown again is a line too, a
  second copy of the server sending its calls through the first included.
  Off unless asked for, written on this computer only, and arguments only as
  their size unless `--trace-args` is given. `scanruler_status` names the
  file (`server.trace`). `node scripts/trace-summary.mjs <dir>` sums a run up:
  how much of it was ScanRuler working and how much the agent, over how many
  turns, and per tool the calls, batched calls, refusals, total and p95 time
  and kilobytes each way (`--json` for the numbers).

- **A skill for measuring a scan through an agent, and a test that skills
  name only real tools** (2026-10-18). `skills/scan-measuring/` is a skill an
  agent loads to measure a 3D scan through scanruler-mcp: `SKILL.md` the
  workflow — open the scan, read the session, fit, dimension, align, cut
  sections, compare, check thickness, report — with a table of red flags
  (what a symptom means and what to do), `reference.md` every tool's input
  in short with an example, the cost of the answers measured on a real scan
  (`session_state` 20 kB, `scan_query` at 5,000 points 256 kB, a picture at
  800 px 640 tokens and at 1,400 px 1,950), and the errors with their fixes.
  `tests/skillNames.test.ts` reads every skill in `skills/` and the MCP
  server's instructions and fails on a tool name in the app's namespaces or
  the server's own that is no tool — a command renamed or taken away that a
  skill still teaches.
- **Every command fed junk** (2026-10-18). `tests/commandHostile.test.ts`
  feeds every command the app registers, with a scan open, each of its
  input properties in turn set to null, NaN, ±Infinity, -1, 1e308, the
  empty string, a megabyte of text, an empty list and object, an object
  nested 5000 deep and values of the wrong type — on the least input the
  command otherwise takes — and each of them as the whole input: every
  call must refuse with a CommandError or answer, never throw anything
  else, never hang, and never refuse with a fault of its own (the registry
  hands on whatever a command throws as `failed`; a message that is a
  TypeError's or a stack run out counts as one). The sweep is
  `tests/hostileKit.ts`, which a plugin runs over its own commands too. It
  found nothing: 2,040 calls, 37 of them answered, the validator refusing
  most of the rest and the commands the others.
- **Batches that stand or fall whole, long changes as jobs, and a hidden
  tab that does not stall** (2026-10-18). `history.checkpoint` marks where
  the undo history stands and `history.restore { checkpoint }` undoes every
  step made since, refusing — undoing nothing — when the mark has been
  undone past; both run headless too. scanruler-mcp's `scanruler_batch`
  uses them: stopped at a refused call it undoes what the calls before it
  changed (`rollback`, on by default) and names `failed: { index, tool,
  error }` and `undone`; `timings: true` adds each call's `ms`, `total_ms`,
  and the steps a change's build played with their milliseconds, which a
  change's answer otherwise leaves out (`steps.played`). Every tool that
  changes the session takes `wait`, and the server runs each such call as a
  job: `wait: false` answers `{ queued, job }` at once, `scanruler_wait {
  for: "job", job }` gives the answer, and a call the client stopped
  waiting for keeps running, listed by `scanruler_status` with its answer
  kept. A hidden tab — in the background, covered, the screen locked —
  draws no frames and has its timers slowed to once a minute, which stalled
  every command that waits on the screen or for the session to settle: a
  wait now looks again whenever one of the session's stores changes (the
  command host names them; a plugin names its own to `registerBusy`), with
  the timer as backstop only, and a frame waited for while the tab is
  hidden is a task's turn (a MessageChannel's, which is not slowed) and
  then one drawn by hand (`SceneManager.pumpFrame`). The page tells the
  server when it is hidden or shown again, and `scanruler_status` gives
  `page.hidden` with a note on browsers that unload background tabs.
  Tests: `commandWaits` (a wait answered by a store change with every timer
  stopped, and by a store a plugin named; the timer still times out; a
  hidden page's frame drawn by hand, a shown one's by the browser), and the
  server's `jobs` (a batch refused part way undone back to its start, not
  with rollback false, nothing marked for a batch that reads; timings;
  wait: false answered at once and read by its job, a refused one as its
  error, a batch too; a call past the client's timeout kept and read; the
  tab hidden and shown).
- **ScanRuler headless, inside the agent's server** (2026-10-18). An agent
  could reach ScanRuler only through a tab in a browser — which stalls when
  the tab is in the background or the screen locked, and which one agent's
  subagents had to share. Now `npm run build:engine` builds the app for
  Node into one module, `dist-engine/engine.mjs` (`src/headless/engine.ts`:
  the session with no viewport, its mesh worker in the same thread, the
  commands registered and the plugins installed), and `scanruler-mcp
  --engine <file>` — or `--headless` for the checkout's own build, or
  `SCANRULER_ENGINE` — runs it in its own process in place of the page. The
  server finds the engine by its path and names nothing in it. Only the
  commands marked to run without a page are offered (`headless: true` on a
  command: `session.state` and `history.undo`/`redo` in the app itself);
  any other answers `unavailable`, naming the page mode, and the server
  turns away a call to one by name the same way. A plugin starts what its
  headless commands need through a new extension point, `headless()`, after
  `install()`. The server's instructions say it runs headless,
  `scanruler_status` gives `backend` (`page` or `headless`) and the
  engine's path, `scanruler_open` has nothing to open, and stdout stays the
  MCP channel's alone — the app's logging and the kernel's own reports go
  to stderr. One engine to a process, so two servers started headless share
  nothing. Tests: `headlessEngine` (only commands marked headless offered,
  every command one or the other, a page command refused naming it, one
  engine a process) and the server's `engine` (status, instructions, the
  engine's tools run in it, a file written by path, a page tool and a batch
  call to one answered unavailable, an engine looked for where it is not or
  a module that is none refused).
- **A compact tool list for small local models** (2026-10-17).
  scanruler-mcp lists every command the tab offers as a tool of its own:
  over a hundred tools and some 50k tokens of schema at scanruler.com,
  read before the conversation starts. A local model with a 128k window ran
  out of room after three tool rounds and chose unreliably among so many.
  `--tools compact` (or `SCANRULER_MCP_TOOLS=compact`) lists seven, about
  3k tokens: the server's four, `scanruler_tools`, and the tab's tools that
  return a picture, `view_render` and `flat_render`. Those are listed so
  the model calls them directly and sees the picture, which a batch gives
  only as text; which tools they are is read off each command's own mark,
  and a tab with another one has the client list the tools again.
  `scanruler_tools` with no arguments gives every tool's name and title, a
  line each. With `names` it gives those tools' definitions as the full
  list has them, up to 20 at a time, and names it does not know in
  `unknown`. It reads the connected tab's list when called, so it follows
  the tab. The other tools run through `scanruler_batch`, one call as a
  batch of one, and a direct call to one not listed still runs. The
  server's instructions say so in this mode, and `scanruler_status` gives
  the mode (`server.tools`). The full list stays the default. Tests: the
  server's `mcp` (the five and each picture tool listed, nothing else; the
  list names every command and follows the tab that connects; a tab with a
  new picture tool has the client told the list changed; `names` gives the full list's
  definitions and reports unknown names) and `main` (the option, the
  variable, a mode refused).
- **An agent can work the 2D sheet without seeing the stage** (2026-10-14).
  An agent asked to sort a flatbed scan of inserts by size and tooth count
  had no picture of the sheet, no way to name an edge but to click near
  it, no word on whether a pick had snapped, and no way to label or remove
  what it made. New and changed commands:
  - **`flat.render`**: a picture of the sheet. It is drawn afresh as the
    sheet lies — in its own units, +X right, +Y up, whatever the stage's
    alignment or turns — with a grid ruled in those units and its values
    written at the margins. The answer's `map` takes a picture pixel to a
    sheet place, so a place read off the picture goes straight back as a
    click. `frame` zooms in on a box. `show` puts in or out the image, the
    edges with their chain numbers, the elements, counts and alignment, the
    dimensions, the notes, the labels and the grid. `view.render` now
    refuses while the 2D workspace has the screen, where the 3D view is not
    drawn, and points to `flat.render`.
  - **Edges by number:** `flat.edges` lists the detected chains — length,
    closed or open, the box round them, and a polyline thinned to a
    tolerance. It can take them nearest a place first, inside a box, or
    long ones only. `flat.fit` takes whole chains (`chains`) or every edge
    point in a box (`box`), by the kind's edge method.
  - **Picks:** a pick answers where it landed and on which chain it snapped
    (`picks`). `snap: false` leaves it where it was put; `reach` sets how
    far it looks for an edge. A seed or edge click that finds no edge now
    says which chain is nearest, how far it is and where.
  - **Notes, changes and removals:** `flat.note_add` writes a text note on
    the sheet. `flat.edit` renames an element, dimension or count, gives a
    note new text or a new place, and shows or hides any of them.
    `flat.remove` takes any of them away as one step. Text notes now appear
    in the report, and the SVG and DXF exports write them as text on the
    labels layer. The 3D element commands, asked for a name that is only
    on the sheet, say so.
  - **Parts and teeth:** `flat.objects` finds the separate parts on an
    image by grey level and numbers them in reading order. For each it gives
    the area, holes, box, centroid, equivalent diameter, the largest and
    smallest caliper widths, the long axis and the edge chains along its
    outline. `flat.profile` reads an outline — a part's or some chains' — as
    radius against angle about a centre, or as distance against position
    along an axis, side by side. It counts the peaks by prominence and gives
    the pitch and the envelope (radial also as diameters). `mark: true` puts
    a count on every peak, to check by eye.
  - **`session.state`'s `flat`** now gives the sheet's extent and where its
    origin is, the edges (status, chains, sensitivity), each dimension's
    value, the notes and the counts. The alignment is given in sheet units
    (`alignment`) where the picks were in pixels (`datum`).
- **A project's name, and New Project** (2026-10-14). The top bar has a
  field for the project's name, beside the workspace tabs: typed in place,
  Enter or leaving the field takes it, Escape puts it back. It is kept in
  the project file (`name` in `project.json`, absent while unnamed), and
  it names the file Save Project writes, every export — the elements' STEP
  and STL, the point cloud, the 2D sheet's files where no section names
  them, a rendered view — and the browser tab. Unnamed, all of that goes
  by the scan's name, or the image's, as before; a name is kept whole, a
  dot in it no extension, with what a file name cannot hold made a dash.
  A scan opened into a named project keeps the name. **New Project**, next
  to Save and Load, starts over in the workspace on screen: the scan, the
  reference and the image closed, every measurement and every workspace's
  work let go, the settings back to the app's own and the name taken off —
  what opening an empty project does, the blank one made from the stores'
  defaults (`blankManifest`) — asking first when there are changes not
  saved. Commands: `project.rename { name }` (empty takes it off),
  `session.state` reads it as `project.name`, the report carries it, and
  `session.reset` takes it off with the rest.
- **The camera turns smoothly, and keeps the view it was given**
  (2026-10-14).
  - **A turn about the part:** a turn to a pose (`animateLook`) set out
    about the camera's target, which orbits about the cursor can leave far
    in front of the part or behind it, so the part swung out across the
    screen and back. The target is now slid along the line of sight level
    with where the turn lands first — nothing changes on screen, the
    projection being parallel — and the part turns about a point at its
    own depth.
  - **A goal moved under way:** a view that follows another and changes
    its goal while a turn is under way (`retarget`) jumped by the share of
    the way already gone; the turn now bends towards the new goal from
    where it has got to, on the same clock.
  - **Framings take the turn's place:** a framing, a standard view or a
    roll lands where it was asked, rather than being written over by a
    turn still under way.
  - **A followed sheet gives the view back:** the viewport that follows a
    2D sheet laid over it goes back, in a short turn, to the view it was
    in when the follow began, once the sheet is put away; the same frame
    asked for again moves only where the turn lands. A sheet laid again
    over new bounds flies to them (`frame(ms)`, `setBlankSheet(…, flyMs)`)
    and the view under it with it, rather than both jumping.
  - **A stage with no scan:** a layer that stands in for the scan, grown
    past what the camera last framed, had the camera jump to a fixed view
    from above with Y up. It now flies out to take the part in, looking
    from where it looks (`flyToFit`), and only when the part reaches off
    the screen (`boxOnScreen`) — a close look at a detail is left alone
    (`LayerHost.takeIn`). The stage's first framing is the iso view, front
    top right with Z up, as the iso key turns to.
- **A tool's slice cuts the layers' parts** (2026-10-14). A tool's slice
  cut only where the plane ran through the scan's box, so on a stage with
  no scan — or past the scan's end — it cut nothing. It now cuts wherever
  the plane runs through the scan or what the layers draw.
- **Diameter dimensions on the 2D sheet** (2026-10-14). `DimShape` has a
  `diameter`: the line through the centre at an angle, rim to rim with an
  arrow on the rim at each end pointing out at it — in at it from outside on
  a circle too small for both — the number in a gap of the line inside the
  circle, or outside at the end of the line carried on to it.

## 0.6.0 — 2026-10-14

- **Grips held on the screen** (2026-10-13). A grip a plugin puts on the
  part can keep its size on the screen as the view zooms: `PluginGrip`
  takes `pixels`, with `size` — and `standoff`, how far an arrow stands
  off its point — in pixels, the viewer scaling it each frame ahead of the
  hover pass (`ExtendGrips.followView`). The number field on an arrow
  stands off its tip the way the tip points on the screen, its edge a few
  pixels past it, rather than at a twentieth of the model from its base,
  inside a long arrow. A row of the element list takes a key of its
  owner's in the eye's place (`ElementRow` / `RowTools` `eyeKey`), for a
  row whose thing is switched some other way than shown or hidden.
- **Section view** (2026-10-13). **Section** on the view bar cuts
  everything on the stage open at a plane to look inside — the scan, the
  reference, the elements, dimensions, sections and pinned readings, a
  label going with what it labels — taking away the half toward the
  camera. It opens across the coordinate plane most square to the view,
  through the middle of the part; the row above the key lays it across the
  XY, YZ or XZ plane or an element with a direction, holds its coordinate
  or offset, and **Flip** takes the other half; on the part, the arrow and
  rings a section is set up with slide and tilt it. A shell with no hole in
  it is closed where it is cut, with a flat cut face in a colour per part —
  clay for the scan, blue for the reference — found by edge parity
  (`core/geometry/closedShells`); an open scan stays a shell, and a
  see-through part is cut but not closed. Picks hold to what is drawn: a
  ray meets nothing on the half cut away, nor anything behind a cut face
  (`viewer/clipRaycast`, for every mesh, a tool's slice included). The split
  view's reference half is cut at the same plane. A tool's own slice stands
  in front of the section view while it cuts. `view.set` and `view.render`
  take `section` — `true`, `false` or `{ across, offset, flip }` — and
  `view.set` answers with it; a layer hears whether a cut is the section
  view (`clippingChanged(planes, section)`) and closes its solids with
  `CapSet` — a part lying inside others with its cap drawn over theirs,
  hatched (`CapPart.over`, `hatch`; `viewer/hatch`). The cut colours have
  no red in them: red on a part says something is wrong there. Not saved. README under "Looking inside: the section view";
  `scripts/e2e-section-view.mjs`.
- **The view bar, one row of parts** (2026-10-13). The bar is a single row
  read from the left: a key for each part on the stage — **Scan**, in the
  deviation workspace **Reference**, in 3D Measure **Elements** — then the
  workspace's own keys at the side, then **Section**. A click on a part's
  key shows the part or puts it away; resting the pointer on it, or its
  caret, opens a menu of how it is drawn: the scan's and the reference's
  **Transparent**, **Mesh** and **Backfaces**, each part its own now
  instead of one switch for both — the reference's settings hold in the
  split view's half too — and Measure's **Labels** under Elements, whose
  click puts the elements, dimensions and sections away as a whole. A dot
  on a key says something in its menu stands otherwise than usual. The
  deviation panel's *Show reference* and *Show scan* checkboxes are gone,
  the keys doing that now. A plugin adds its parts with `partKeys`
  (`ui/PartKey`), its side keys with `viewKeys`, and may hold the Scan
  key's click and Transparent itself and add rows to its menu
  (`scanKey`). README under "The view bar".

## 0.5.3 — 2026-10-13

- **Opening a file from a link** (2026-10-13). A file named in the page's
  address opens on start, the way a dropped one does: `?open=<url>` fetches
  any file a server lets the site read (CORS), and `/s/<name>` is the short
  form for a file in the deployment's own file store, named to the build as
  `VITE_FILES_URL` in `.env` — a project unless the name ends in a mesh, STEP or image
  format; `workspace=<name>` on either says where to land once it is open.
  The status strip reports a file that does not come, with the server's
  status or the missing permission. README under "Opening a file
  from a link" and "Deploying to Cloudflare"; `scripts/e2e-open-link.mjs`
  tries both forms.
- **The colour map in the deviation state** (2026-10-12). `deviation.settings`
  takes `colormap` and the deviation state's `settings` names the map in
  use and what its ramp shows at −range, 0 and +range, the caps past either
  end and the unmeasured grey. The map is the person's browser preference,
  so an agent reading a render could not know whether red meant outside
  (jet) or nothing of the kind (viridis); now it reads the ramp first or
  sets the map it knows. The live map's tooltip no longer names jet's
  colours either.
- **A flat patch is no cylinder estimate** (2026-10-12). The robust
  estimate a cylinder fit from a click starts on turns down a patch the
  best plane fits as well (`curvedBeyondPlane`). A flat face whose normals
  scatter, as a scan's do, used to come back as a cylinder as large as the
  radius cap allowed, which only the coverage check after the growing
  turned down; the next, larger patch is now tried at once. A few degrees
  of a large bore are still found where the arc rises clear of the noise.
- **Node.js 22 or newer** (2026-10-11). `package.json` and scanruler-mcp's
  now declare it (`engines`), the version CI runs on; scanruler-mcp asked
  for 20, the app for nothing. The Node type definitions follow, so code
  written against a newer Node's API no longer type-checks.
- **Housekeeping** (2026-10-11). The e2e screenshots, which `.gitignore`
  already named as generated, are no longer in the repository;
  `scanruler_batch`'s description takes `section_get` as its example.
- **The README catches up** (2026-10-11). It names 2D Measure among the
  workspaces and cones and tori among the fits, has a Cone row in the
  element table and the Agents group in Settings, says an agent reads
  numbers to six significant digits, and no longer promises cones or the
  2D DXF export, both of which ship. COMMERCIAL.md calls the sample scans
  what they are: local fixtures, not committed.
- **scanruler-mcp 0.2.0** (2026-10-11) — the version for what the server
  gained since 0.1.0, the copy on npm: batch calls, rounded and exact
  answers, Node 22. Its connection help names Firefox beside Chrome and
  Edge, as the READMEs do, and its README the config folder under
  `$XDG_CONFIG_HOME`.

## 0.5.2 — 2026-10-11

- **A drag within the page no longer brings up the drop-a-file overlay**
  (2026-10-11). The overlay answered every drag over the window — a
  selection of text, a row dragged in a list — and, dropped on something
  that took the drop itself, stayed up until the next drag. It now answers
  only a drag that carries files (`useDragDrop`).
- **A place framed up close leaves the rest of the part in the picture**
  (2026-10-11). `view.set` and `view.render` with `frame` closed the
  clip planes in on the place along with the camera, so the view turned
  or zoomed back out showed the part cut to a slab round that place until
  the next fit. Framing a place is now a zoom: the clip planes go on
  taking in the whole part (`SceneManager.fitBox`). Tests: `e2e:nav`
  frames a place at one end of the part and turns the view, and every
  corner of the part stays between the clip planes.
- **`deviation.hotspots` tells the map past the search distance apart**
  (2026-10-11). The patches were gathered from every finite reading, the
  ones past the search distance — drawn bare on the map — among them,
  and nothing said which. The patches are now of the measured map alone,
  and `far` carries the rest by side: `inside`, the scan deeper inside
  the reference than the search distance, where the reference has
  material the part has not (a hole or a pocket the model lacks);
  `outside`, the scan further off it, where the part has what the model
  has not, or spray — each with its count and its patches, the largest
  first; `unmeasured` counts the vertices the facing limit left without a
  reading. Test: the search distance pulled under the 2 mm the slab's top
  and bottom lie inside, they leave the patches and are told as
  `far.inside`, two patches of about 2 mm.
- **Answers handed back keep every digit** (2026-10-11). A command may be
  `exact` (`Command.exact`, listed only when true): its numbers are inputs
  — a sketch's coordinates, a plane's frame — and scanruler-mcp leaves
  them unrounded, where every other answer is shortened to six
  significant digits; a batch holding an exact answer is sent exact as a
  whole. Rounded coordinates handed back had left faces a hair off the
  faces they were meant to share.

## 0.5.1 — 2026-10-10

- **Nothing lights under the cursor while the view moves** (2026-10-10).
  A drag that turns, pans or zooms the view puts out what was lit under
  the cursor at its first move and tests the cursor again only where it
  ends: the hover test — several rays a frame over everything pickable —
  had run on every frame of a turn, and lit faces flickered past under a
  cursor that was steering the camera. A button held without moving is
  not yet a drag, so a click does not flicker the highlight
  (`OrthoNavigator.navigating`). Tests: `orthoNavDrag`.

- **Shorter answers for an agent** (2026-10-10). An agent re-reads its
  whole session at every step, so every answer is paid for again on each
  step after it. scanruler-mcp gives each number that is not whole to six
  significant digits and no finer than a millionth — 0.9483828176573491 is
  0.948383, a zero's rounding error of 1e-17 is 0 — and ids, indices and
  counts as they are; the page's answers stay exact for any other caller.
  `session.state`, `element.fit` and `dimension.add` no longer promise
  their numbers at full precision. `align.datum`, `align.auto`,
  `align.symmetry` and `align.clear` answer the step applied, the whole
  alignment only when the part was aligned before, and how many elements
  moved with it; `detail: "full"` lists each element where it now is, as
  before. `view.render` is 800 pixels on its
  long side by default, from 1280: an agent pays for a picture by its
  pixels, and asks for a larger one for a picture to keep. Tests: `tools`
  (the rounding), `mcp` (an answer through the server), `commandsMeasure`
  (an alignment answered short, and whole).

- **The symmetry plane as an element answers with its residual** (2026-10-10).
  `element.construct` with `plane-symmetry` returns `symmetry { rms, matched,
  sampled }` and the search's note beside the element, and its description
  says the alignment is left as it is — `align.symmetry` is the one that
  re-poses the part. An agent had searched for a way to measure the mirror
  plane without moving the part and not found it.

- **Where the deviation lies over tolerance, as patches** (2026-10-10).
  `deviation.hotspots` reads the deviation map as connected regions of the
  scan over tolerance instead of one number over the part: the vertices
  past the tolerance (the map's own, or one given) gathered into patches
  by distance — a few point spacings, read off the points themselves — on
  the same side of the surface, the largest and farthest first, each with
  its centre and box, its area (count × spacing²), how many vertices, the
  mean and the extreme reading and its side, the point of the extreme and
  the scan vertex there, and a few of its vertices for `element.fit_marked`;
  with a map against the reference part, the centre and the extreme on the
  reference too. The gathering is `core/deviation/hotspots.ts`, a hash grid
  and a union-find over the vertices over tolerance, so a workspace that
  compares the scan with something else can read its own map the same way.
  Tests: `hotspots` (two patches on two faces, a gap bridged, a wall apart
  kept apart, the sides kept apart, the spacing), `commandsWorkspaces` (a
  reference a tenth taller than the scan: its top and bottom as two patches,
  2 mm inside).

- **Several tools in one call** (2026-10-10). scanruler-mcp has a fourth
  tool of its own, `scanruler_batch`: a list of the page's tools with their
  arguments, run in order, each answer in its place — twenty `scan_nearest`
  calls in one round trip. The first refused stops the rest unless
  `stopOnError` is false; each call that changes the session is still its
  own undo step; a picture gives its text, not the image. Tests: the
  server's `mcp` (four calls, stopped at the third; every call reported;
  the server's own tools not batched).

- **The scan's own points, and a section's polylines, for an agent**
  (2026-10-09). An agent measuring a part had to export the whole point
  cloud and slice it elsewhere to read a number off the scan. `scan.query`
  hands back the vertices inside a box, or within a radius of a point,
  with their outward normals — facing a direction if asked, so the top
  face alone — thinned evenly to a limit, with the box round them, their
  centroid and mean normal. `section.get` hands back a section's cut as
  the polylines it is, each chain's points in order on the sheet ([u, v]
  in the section's plane, what `flat.fit` takes) and, if asked, in the
  world, with the plane, whether the chain closes, its length and its box
  — where `section.cut` said only how many chains there were. Tests:
  `commandsMeasure` (the top face's vertices facing up, a ball about a
  corner, the limit; a section's ring on the sheet and in the world, a
  sheet point lifted back onto its world point, the thinning).

- **A picture of the model on its own** (2026-10-09). `view.render` and
  `view.set` take `show` — the scan, the reference, the sections, the
  elements and the labels, each on or off by key, a workspace adding keys
  of its own (`registerViewToggles`, a plugin extension point; `view.set`
  and `session.state` list every key standing and whether it is shown) —
  and `frame`, a box or a place to look at closely instead of fitting
  everything. `view.render` puts things away for the picture alone and
  back after; `view.set` leaves them as asked. `{ scan: false }` shows what
  was built on the scan without the scan over it. Tests: `commandsView`
  (the toggles a plugin registers, one taking the app's `scan` key over
  while its workspace is on screen; the refusals).

- **A STEP reference that came apart says which faces and where**
  (2026-10-09). The reference loader's "1 surface could not be converted"
  now names the faces by their entity ids in the file (`#1234`) with what
  went wrong with each, and says where the gaps they left lie — the middle
  of each open rim, and how far across — so the face can be looked up in
  the CAD system and the place on the part. `session.state` carries them
  under the reference's `step` (`faces`, `gaps`). Tests: `openEdges` (the
  rims of a box with a face taken out, two faces apart as two gaps and
  side by side as one; the verdict's wording).

## 0.5.0 — 2026-10-09

- **The agent opens ScanRuler for you** (2026-10-09). Connecting an agent
  is now two steps: add scanruler-mcp to it with one line, and ask it to
  connect. The server has a new tool, `scanruler_open`, that opens ScanRuler
  in your default browser with the pairing in its address and waits for the
  tab, so the only thing left to you is the browser's one question whether
  the site may reach this computer; the tab keeps the pairing from then on.
  A tab paired before gets eleven seconds to come back by itself first, so an
  open one is not opened a second time, and both waits together stay under
  the minute Codex gives a tool call. The README's Agents section is now a
  step-by-step guide for Claude Code, Codex, Claude Desktop and Cursor, with
  what to do when it does not connect, and the server runs as
  `npx -y scanruler-mcp`. Tests: the server's `mcp` (the tab opened when none
  comes back, never for a connected one) and `browser` (the opener on each
  platform; a link a shell would read anything into is not opened).

- **scanruler-mcp answers in compact JSON** (2026-10-09). A tool's answer
  went to the agent indented, every coordinate of a bounding box on a line
  of its own; it now goes as JSON without the spaces, a large share of a
  long answer's size. Nothing else about the answers changes.

- **Putting an edited version of the scan in place is part of the session**
  (2026-10-09). Swapping the scan for an edited version of itself — or back
  to the one before an edit, as a step of the undo history across it does —
  was wired up in the page's top component; it is now the app session's,
  beside opening a scan, so a workspace's commands swap the scan the way its
  buttons do. It runs without a viewport too: the part's size is then read
  off the mesh, as opening one reads it. Nothing changes on screen. Tests:
  `scanSwap` (a smaller version of a box put in place headless — the
  session's scan, its size and centre, the listeners told).

- **The agent can see the 3D view** (2026-10-09). `view.set` turns the view
  to a standard view — iso, top, bottom, front, rear, left, right — or fits
  everything shown into the frame, and `view.render` hands back a PNG of the
  view at the size asked, so an agent that cannot see the screen can look
  at what it measured or made. Both wait for the session to settle first,
  and neither is a step of the undo history. scanruler-mcp gives the picture
  to the agent as an image, and writes it to a file only when the call names
  a path. The server also keeps the command list of the last tab that
  connected, in its config folder, and lists those tools before a tab is
  back: an agent that reads the tool list once, when it starts, and not
  again when told it changed, still sees every tool the tab offers. **Fit**
  on a stage with no scan now frames what a workspace has drawn in the
  scan's place, as opening one already did. Plugins take part in the
  command layer through three registries — their commands, their part of
  `session.state`, and what their own machinery is busy with, which holds
  every command that changes the session and shows as `busy` in the readout,
  so `scanruler_wait` waits it out. A command's input schema is held to
  8,000 bytes and twelve levels, and registering one past that fails: an
  agent's client may turn a tool with a larger schema down without a word —
  Claude Desktop did, at 82 kB nested twenty deep — so a large shape is
  listed loosely and checked when the command runs. The server tells the
  agent the tools changed when any tool's definition does, not only when
  the names do. Tests: `commandRegistry` (a schema past the budget refused,
  the app's own within it); `commandsView` (the view commands
  without a viewport, the picture flag, a busy check holding commands and
  showing in the readout); the server's `tools` (an image result, a path
  only when asked), `mcp` (an image block end to end) and `remembered` (the
  last tab's list listed before a tab connects, kept when one does, and the
  agent told when a kept tool's schema differs from the tab's);
  `mcpCommands` (the server's copy of the command list).

- **An AI agent can drive the tab you have open** (2026-10-09). Claude
  Code, Claude Desktop, Cursor and other agents that speak the Model Context
  Protocol can run ScanRuler's commands through scanruler-mcp, a server the
  agent starts on your computer (the new `mcp/` folder, with its own README).
  With **Local agent connection** on in ⚙ Settings → Agents, the tab
  connects to the server on 127.0.0.1 with a pairing token. `npx
  scanruler-mcp --pair` prints the port and the token, and a link that
  switches the connection on with both; the agent's `scanruler_status` tool
  gives the same link. You see each command as it runs: a chip in the top bar
  says whether the agent is connected, the status line names the command,
  the guided hints keep quiet, and clicks on the part wait until it is done.
  Every step is on the undo keys. Files are paths on the agent's side: the
  server reads a scan and streams it to the tab as a binary frame, and writes
  each export where the agent asks. The server takes one tab at a time, from
  scanruler.com, from this computer or from an address it is told, and only
  with the token. Chrome and Edge refuse a connection from a website to this
  computer unless the site has been allowed to reach apps on the device, and
  they only ask on a fetch, never on a WebSocket (checked in Chrome 154), so
  the tab fetches the server's hello first and the browser asks once.
  Firefox asks on the connection itself. Safari allows neither, so
  `scanruler-mcp --serve` serves a build of the app from the same port.
  Nothing leaves the computer through ScanRuler. The connection's code, like
  the commands', loads only once it is switched on. Copies of the server
  share the tab: an agent may start more than one — Claude Desktop starts one
  for its chats and one for its other sessions — and a copy that finds the
  port taken sends its calls through the copy that holds it, and takes the
  port over when that one stops. Tests: `agentBridge` (the
  hello, runs with bytes both ways, errors as codes, a refusal, the pairing
  link); `mcpCommands` (the server's copy of the command list); the server's
  own `npm --prefix mcp test` (framing, tool generation, the origin and token
  checks, one tab at a time, an MCP client end to end, copies sharing one
  port and taking it over, a port another program holds); `e2e:agent`, now in
  the CI run (a real MCP client, the server and the app in Chrome measure the
  ball bar — or two generated balls where the scan is not at hand — and
  check the panel, the report — through a second copy of the server too —
  the STEP, STL and point-cloud exports, undo and redo, and the project saved
  and opened again).
- **Every panel verb is a typed command** (2026-10-09). What the panels do —
  open a scan, fit an element where a click would land, construct one,
  measure between elements, hold a value to a limit, align the part, cut a
  section, best-fit the scan onto a reference, measure the wall thickness,
  calibrate and measure a 2D image, export, save — can now be run by name,
  with JSON in and JSON out, so that an AI agent or a script can drive a
  session; the connection to an agent follows. A command runs the same code
  as its button, as one step of the undo history labelled *Agent: …*. It
  waits until the result is in, refuses while the session is busy or the
  panel has work open in it, closes every box it opened, and returns what the
  panel would show, at full precision in millimetres and degrees. A place on
  the scan is a vertex number or a point, and a point is taken to its
  nearest vertex. `session.state` reads the whole session out as JSON,
  including the scan's bounding box, and `report.get` returns the report as
  the Copy button's text or structured as JSON, with what each number rests
  on: units, frame, alignment and each element's outlier cut-off. The exports
  return their bytes; the buttons still download them. To share code with
  the panels, the 3D Measure workspace's fitting, the scan import, the part
  alignment, the section cuts and the deviation and thickness workspaces
  moved out of the app's top component into modules that also run without
  the viewport, and the worker can now name the vertex nearest a point and
  the scan's bounding box. The commands themselves load only when an agent
  connects. Tests: `agentBallbar` (the ball bar through the commands alone:
  a sphere fitted in each end, seeded from the readout's bounding box; the
  centre distance at 148.639 mm against GOM Inspect's 148.64 mm; the report
  in both forms; the dimension undone);
  `commandSchema` and `commandRegistry` (input checking, one undo step per
  command, refusal while busy, commands run one after another);
  `commandsMeasure` and `commandsWorkspaces` (for every command, what it
  refuses, what it does and its undo step).

## 0.4.6 — 2026-10-06

- **The deviation map no longer reads a thin wall off its far side**
  (2026-10-06). The map took each scan point's reading off the nearest
  reference surface, whichever way it faced. Across a thin wall, a point
  sunk more than half the wall's thickness is nearer the far side of the
  wall than its own, so it read too small, and once through the wall it read
  with the wrong sign: on a 1 mm wall, a point 0.7 mm in read −0.3 mm, and
  one 1.2 mm in read +0.2 mm. A point whose nearest reference surface faces
  away from the scan there is now measured against the nearest surface that
  faces its way, using the facing-aware search the alignment already pairs
  marked points with. It is left grey when no such surface lies within a
  tenth of the part's size. **Reference must face the same way**, under
  *What counts as measured*, switches this off, and *Max. deviation of
  normals* can tighten it from the default of 90°, which steps over only
  surface facing away. A tighter limit also re-reads the steep sides of
  edges the scan has rounded over: on the bracket test pair, 60° re-reads
  twenty times as many points as 90° and widens the map's extremes by almost
  two millimetres. A scan whose normals came in inside-out as a whole is
  recognised and read the right way round. Changing the setting measures the
  map again. It is saved with the project, can be undone, and is printed in
  the report as the facing limit. Measuring the bracket takes about 13 %
  longer. Tests: `deviation` (on a 1 mm plate in a fitted pose: the plain
  map's short and sign-flipped readings, the same points off their own face
  with the limit, a steep surface kept at the default, a point with nothing
  facing it left grey, an inside-out scan, the directions of re-read points,
  the report line); `deviationStore` (the limit is clamped and kept apart
  from the element map's); `e2e:deviation` (on by default at 90°, switching
  it off measures a different map, and switching it back on gives the first
  map again).
- **The deviation map can be played as motion** (2026-10-06). Under
  *Deformation* in the Surface Deviation panel, **Animate the deformation**
  moves the part from the shape it should have to the shape it was measured
  at, exaggerated by a **Scale** you set, and back, on a loop, like the
  deformed-shape animation in FE software. Each point moves along the line
  its reading was taken on, away from the reference or out of the element,
  which is now recorded with every map. The motion is smoothed over about
  1 % of the part's size, so a warp or a wall leaning in moves while scanner
  noise and the edges of holes stay at true size. Readings past the end of
  the colour scale move only as far as the end, and points with no reading
  stay put. Until you set the scale, it is chosen so the end of the colour
  scale moves by a twentieth of the part. The picture moves on the graphics
  card and nothing else does: colours, figures, pins and exports are the
  part as measured. Tests: `deflection` (directions point the right way on
  both sides of a reference and through a fit's pose, and taking the offset
  away lands on the surface; clamping, smoothing that keeps a warp and a
  shared offset and takes out a spike, the suggested scale, the loop);
  `deviationStore` (the scale override; the loop stops for marking, picking
  and a new reference); `e2e:deviation` and `e2e:element-deviation` (the
  part moves while playing and is back exactly as measured when stopped).
- **3Dconnexion SpaceMouse support** (2026-10-06). In Chrome and Edge the
  puck flies every viewport: push or pull it to zoom, slide it to pan, tilt
  and twist it to turn the part about whatever is at the centre of the
  screen. The turn is the same free orbit as the mouse's, so the two can take
  turns. It connects the first time the puck is touched, and with several
  viewports on screen it drives the one the mouse was last over. A 2D sheet
  only pans and zooms. Wheel events that the 3Dconnexion driver sends while
  the puck moves are ignored, so they cannot make the view jump. Nothing is
  read until the browser reports a SpaceMouse. Tests: `spaceMouse` (device
  match, deadzone, which viewport has the puck, the wheel hold-off; pan, zoom
  and turn speeds and directions, the pivot staying put, a sheet not
  turning); `e2e-spacemouse` (a stand-in puck in the real app: pan, zoom,
  turn and the wheel hold-off on the scan, then the 2D sheet takes the puck
  from the hidden 3D view and gives it back).
- **A PLY can keep its winding** (2026-10-04). A PLY whose header carries
  the line `comment ScanRuler: keep winding` is read with its triangles
  wound exactly as written, and ScanRuler skips its guess at whether the
  mesh is inside-out. The guess goes by the volume the mesh encloses, and a
  strip that is open on every side and curves round its own inside, like
  the top of a round wall with its inner face, can look inside-out to it
  when it is not. Tests: `parsers` (the comment is read, and no other);
  `normals` (an inside-out mesh that says so is kept as wound).
- **The marking can be inverted, and it shows on back faces** (2026-10-04).
  The marking tools have an **Invert** key beside *Clear marking*, and the
  split-screen picker has *Invert selection* beside *Clear selection*. It
  marks everything that was bare and clears everything that was marked, so
  to take everything but a fixture or a riser you mark that and invert.
  It flips point by point, so inverting twice gives back exactly the marking
  you started with. The one row of triangles along the border, which has
  some corners marked and some not, shows bare both ways. As a result the
  new marking never overlaps the old one: a fixture marked and inverted is
  not fitted even at its edge. Points on no triangle stay bare. An invert
  counts as a gesture, so an element marked by hand re-fits on the new
  marking. With
  **Backfaces** on, marked surface now wears the marking colour on the far
  side of a wall too, instead of being hidden under the back-face colour. A
  gesture with *Mark faces pointing away too* takes surface there, and
  that surface has to show. Tests: `regionColors` (no overlap with the old
  marking, a round trip, points on no triangle, shading copies);
  `e2e-local-fit` and `e2e-pick-fit` invert on the real scan.
- **An element can be aligned to the coordinate planes** (2026-10-04). The
  **Align** block in an element's box offers the XY, YZ and ZX planes ahead
  of the measured planes, and it is there for every element with a
  direction — plane, line, cylinder, cone, circle, torus — rather than only
  once a plane had been measured, which hid it on a fresh part. On a part
  set up with Auto-align or Align part the coordinate planes are the part's
  own, so a bore can be stood square to its base without fitting the base
  first; on a part not aligned yet a note says the planes are the scan's
  own. Aligning the part again takes the alignment along: to whichever
  coordinate plane its old one was turned onto (the ZX plane once the part
  is stood on its side, still XY through a refinement of a degree), or, if
  the part was turned onto none, it comes off and the element goes back to
  its measurement. The summary names the plane ("aligned perpendicular to
  the XY plane"). The coordinate planes are shared with the symmetry plane's
  seed (`core/basePlanes.ts`). Tests: `orient` (an element on a coordinate
  plane with no plane element, re-opened and restored, carried through a
  quarter turn, a refinement and an off-axis turn, in the summary);
  `e2e-orient` reads the first plane against the coordinate planes.

## 0.4.5 — 2026-10-03

- **A plane through three points is clicked on the part** (2026-10-02). A
  construction made of points alone — the plane through three points, the
  line through two, the midpoint of two — asks for its points itself, one
  after the other, the moment its method is chosen: a click on the scan
  drops a picked point into the waiting slot, a click on a point, a sphere
  or a circle takes its centre, and the next slot waits in turn. Only the
  elements that can stand for a point take a click while one waits; a click
  on any other goes through it to the scan. The dropdowns still choose too,
  and Escape closes the box as before, without first stopping the picking.
  Tests: `editing` (a plane picked point by point, a slot let go asks
  again, a mixed construction waits to be asked); `e2e-pick-slot`.

- **Colour maps** (2026-10-02). ⚙ Settings → **Colour map** chooses the
  ramp every map on the part is painted in, and every scale beside one is
  drawn in, from previews of each: **Jet**, the ramp the tool has always
  used and still its default, or one of the eight of the R package viridis —
  **Viridis**, **Magma**, **Plasma**, **Inferno**, **Cividis**, **Mako**,
  **Rocket** and **Turbo**, from viridisLite's tables colour for colour. A
  reading past either end of the scale wears that map's own cap, a colour
  its ramp never uses, where jet's dark red and dark blue would have been
  lost against turbo's dark red end or viridis' dark purple start. Remembered
  per browser. Tests: `colormap` (the published ends of every table; jet as
  it was; every cap far from its ramp, from the bare grey and from the other
  cap; the caps of a reversed scale; the legend in the chosen map; the
  preference); `e2e-thickness` switches the map on a measured part and back.

- **Sharp edges are drawn sharp by default** (2026-10-02). ⚙ Settings →
  Sharp edges starts at **Always sharp**, from 30°, in place of Auto: on a
  scan the rim of a bore and the edge of a step are drawn as edges, and its
  noise — which seldom tips triangles that far: a few hundred vertices split
  on a scan of several hundred thousand — stays smooth. A browser where
  Auto or Always smooth was chosen keeps it.

- **Sharp edges from an angle of your choosing** (2026-10-02). ⚙ Settings →
  Sharp edges has a **Sharp from** slider, 5° to 120°: the angle between two
  faces from which their edge is shaded sharp, 30° as before until it is
  moved. Noise tips a scan's triangles a few degrees, seldom tens, so a real
  scan set to **Always sharp** from 50° or 60° has the rim of a bore and the
  edge of a step drawn sharp, instead of streaked down the wall, and its
  noise left smooth. The scan — and a mesh shown in its place — is split
  again once the slider stops, and the status line says from what angle.
  Tests: `crease` (a noisy box's edges split from 60° and nothing from 120°;
  the layout at the angle asked; a stored angle out of range).

- **An assumed Ø is drawn** (2026-10-02). An element given an **Assumed Ø**
  is drawn at it in the viewport — the preview as soon as the value is
  entered — as the STEP export already wrote it, so what is on screen is
  what CAD receives. Every readout, dimension and deviation map still reads
  the measurement.

- **Escape works with a field focused** (2026-10-02). With the focus in a
  number field or a list of a box or a tool, Escape did nothing; it now
  leaves the field and closes what the field is in, as it does with the
  focus anywhere else. A field that takes Escape for itself — a number
  being typed over, a note being written — keeps it. And the labels on the
  2D sheet say when the cursor is on them, for a workspace to light what a
  note or a dimension stands for.

- **Workspaces can lend each other solids** (2026-10-02). A workspace that
  models closed bodies offers them through `src/app/solids.ts` — named,
  versioned, and meshed in the scan's frame when asked for — and another
  lists them and asks for one, neither naming the other. The open-source
  build offers none.

- **The Align part box ends in Confirm alignment** (2026-10-02). The pose
  is previewed on the part from the first choice on — and after Auto-align
  or Use symmetry before anything is pressed at all — so the button that
  keeps it no longer says *Align part*, as if the aligning were still to
  come. The hints and the status bar name it the same.

## 0.4.4 — 2026-09-28

- **Workspaces can come from plugins** (2026-09-27). The app finds them in
  `plugins/<id>/` when it is built and gives each its tab, panel and part of
  the viewport, its own key in the project file, its share of undo and redo
  and of the mesh worker, and its notices in the imprint — all through the
  interfaces in `src/plugins/api.ts`, with nothing in `src/` naming a
  plugin. The open-source build has none; a project saved by a build with
  one opens in it with that plugin's part set aside and saved back
  unchanged.

- **The Measure workspace is 3D Measure** (2026-09-25). Its tab in the top
  bar says so, beside 2D Measure, and so do the undo history, the
  Deviation workspace's pointer to it (*Go to 3D Measure…*) and the README,
  which still called it Elements.

- **The kind stays in hand after Create in both Measure workspaces**
  (2026-09-23). Creating a plane, a circle, a dimension left the box closed
  and the next one wanted the key pressed again. Now Create leaves an empty box of the same
  kind, on the same method and settings, ready for the next one, and Add
  dimension the same for its type; Cancel or Esc puts the kind down, and
  Esc on a box with picks in it empties the box first. The Create element row
  stays on screen with the kind in hand pressed, and pressed again it
  starts the box over. A kind merely in hand, its box empty, no longer
  disables the row keys or undo, and does not count as unsaved work for the
  leave-page warning; a dimension started closes the element draft, as an
  alignment or a section always did, and its key stands down while that
  draft holds picks, as the row keys do. Tests: `toolInHand`, `flatStore`,
  `history`; `e2e-flat`, `e2e-spline`, `e2e-circle` and `e2e-history`
  drive it.

- **Use symmetry and Auto-align say so in the viewport while they search**
  (2026-09-23). Seconds of searching on a big scan showed nothing but a
  line in the strip; the busy card over the part now reads SEARCHING… or
  READING… with that line under it, as the symmetry plane's own box does
  while it looks.

- **Opening an STL asks what units it is in** (2026-09-23). The format
  carries none — a 1 in the file is whatever wrote it meant — and a part
  read at the wrong scale measures wrong in every number after. A window
  now asks, offering millimetres, centimetres, metres and inches, the last
  answer first, and the file is read in millimetres like everything
  measured here (the worker scales the coordinates before the mesh is
  welded, so fits, readings and exports all see millimetres; the status
  line says when a file was converted). **Don't ask again** on the window
  makes the answer stand for every STL; **Settings → Files** brings the
  question back and holds the units assumed meanwhile. The scan and the
  Deviation reference both ask; a PLY or OBJ is read in millimetres as
  before, a STEP file says its own units, and the sample bracket — the
  instrument's own file — does not ask. A project remembers the units its scan and reference were read
  in (`units` on the scan and reference entries, only when not mm) and
  reads them the same way again, as does the worker after a restart.
  Tests: the scale in `workerImport`, the manifest field and its
  validation in `project`, the question's flow in `meshUnits`; the e2e
  harness switches the question off before the app starts, and
  `e2e-import` turns it on to drive the window.

- **Auto-align** — the Alignment group proposes the part's coordinate system
  from the scan alone and opens *Align part* filled in with it: the pose
  previewed against the coordinate planes, nothing applied, the side that is
  down and the way X runs still a dropdown each. The directions come from a
  vote of the surface's normals (core/autoAlign.ts): an area-weighted
  histogram over directions with a normal and its opposite in one bin, its
  peaks the directions the faces are square to, the pole of the remaining
  normals the axis of a turned or extruded part; frames built from those
  candidates are scored by the surface they explain (faces on an axis, walls
  along one at half worth, the bounding box between equals) and the winner is
  settled on the normals themselves by the best rotation (Horn's closed form
  on directions), so drafted walls average onto the direction they lean
  about; a main axis is set square to its walls instead. It needs no closed
  mesh. Normals are averaged over their neighbourhood against scan noise,
  never across an edge, and the triangles on an edge vertex — all of them, on
  a twelve-triangle cube out of CAD — vote with their own normal. What is
  missing from the scan is read too: its open edges are taken loop by loop
  (the open edges of a loop, run the way their triangles do, sum to the
  vector area the loop spans, so no loop is walked in order), and a loop
  that lies in a plane — the rim of a housing, the cut where a part stood on
  the table — votes as the face that would close it, with the area it spans.
  On a housing scanned from above (block-marius.ply: a missing base a
  quarter of the surface, 45° chamfers larger than the side walls) that is
  what keeps the chamfers from winning the frame. Up is the side worth most:
  the flat face lying on it as a share of the surface, plus half of how much
  of that side of the box the scan's openings cover — the scan's vector area,
  Σ area · normal, seen along that side — so a side wholly open outweighs
  any face, wherever in the box its ragged edge lies; a turned part chooses
  between the ends of its axis the same way; the side already nearest to
  down wins between equals; the long side runs along X; zero lies on the standing face under
  the middle of the box, or on the common axis of the round walls. With no
  face directions and no round walls it falls back on the principal axes and
  says it is a guess. 1.4 s on 1.9 million triangles, in the mesh worker.
  Tests: autoAlign (a noisy block to 0.05°, an open scan, a shaft with zero
  on its axis, a lug that turns the principal axes, coarse CAD meshes,
  drafted walls, an open housing whose slopes would win the frame without
  its rim, a ragged opening, a ball, the proposal as a 3-2-1 alignment and in the store);
  e2e-auto-align aligns a block lying at an odd angle and is then proposed
  the pose it is in (0°, 0 mm).

- **Find symmetry plane is several times faster** — most of its time went
  into the two principal planes that lose: a plane the part is not symmetric
  about never lets the mirror registration settle, so it ran every iteration
  of every pass. Candidates are now settled and judged on a sixth of the
  samples with a loose registration first, and only the winner (and a
  runner-up within a quarter of it) goes on to the full sample and the tight
  registration; after a pass has shown how far the mirror images lie from
  the scan, the next searches only a few times that far, which shortens the
  facing-aware closest-point search. The part's face directions from
  Auto-align stand beside the principal planes as candidates. The unseeded
  searches of the test suite went from 2.8 s to 0.4 s with the same planes to
  the same tolerances.

- **Drawn icons on the keys.** One set drawn for the tool (`ui/icons.tsx`,
  92 pictures) to four rules: ink is what is there, blue is what the key
  makes or changes, dashed is what goes or is only referred to, dots are
  the scan. Keys that start something carry the picture over their word —
  the element types of Measure and 2D Measure. The marking tools
  (Navigate, Pick points, Window, Brush, Lasso, Erase), the pencil, eye
  and bin at the end of every list row, Hide all, the view bar's keys,
  the workspace tabs (on a wide window), Save, Load and Settings, the 2D
  sheet's Rotate and Mirror carry theirs beside the word, in place of the ✥ ▭ ● ⌇ ◑ ✎ ◉ ✕ ↺ ↔ ⚙ ⇅
  characters that stood there.

- **Support card in ⚙ Settings** — a switch that keeps the thank-you card in
  the corner of the stage from coming up at all. Its × still closes it for
  the visit only; the switch is remembered per browser like the rest.

- **Fixed: a deviation or thickness map was not drawn on a part with
  sharp edges drawn sharp.** The colour buffer of such a part runs past the
  scan's vertices with the copies split off for shading, and the map — one
  reading per vertex of the scan — was refused for not being the buffer's
  length, so the figures were right and the part stayed bare. Found on the
  sample part, which is flat-faced.

## 0.4.3 — 2026-09-14

- **Sharp edges drawn sharp** (issue #5) — a mesh exported from CAD rather
  than scanned, a low-poly STL out of OpenSCAD or a slicer, used to shade
  like a pillow: the viewer had one normal per welded vertex, so a box's
  corner pointed out of the corner and every flat face ran a gradient from
  it, and a bored hole read as a dent. At every edge sharper than 30° the
  two faces now get their own normals — the vertex is drawn twice, once per
  side, with the copies kept after the mesh's own vertices so nothing
  measured, marked or mapped moves — and a box has six flat faces. A scan
  stays smooth, which is what a scanned surface is: drawing its noise sharp
  would speckle it and double its vertex list. **Sharp edges** in
  ⚙ Settings decides: **Auto**, the default, tells a tessellation from a
  scan by the mesh itself (a CAD part is full of dead-flat edges between
  coplanar triangles, a scan has practically none), **Always sharp** and
  **Always smooth** overrule it and take effect on the loaded scan at once,
  with the status line saying what was done. However it is set, a split
  that would add more vertices than the scan has is not made. The reference
  part is CAD and is always drawn sharp.
- **Fit to edge in 2D Measure** — the 2D twin of the fit from a click on
  the scan: Line and Circle gain a *Fit to edge* method that takes one
  click anywhere on a detected edge and grows the fit along it from there,
  refitting as it goes, until the edge bends away — at a corner, or where a
  fillet runs out into the side it joins. A click on one side of a part
  takes that side and stops at its fillets, a click on a fillet takes the
  fillet, and a click on a hole's rim takes the hole all the way round. The
  noise band and every sanity check are scaled by the chain's own scatter,
  so the same rule serves a 600 dpi scan in pixels and a section in
  millimetres. A line clicked on a curve, or a circle clicked on a straight
  edge, is refused with the reason in the box rather than fitted to
  whatever was there. A second click adds another stretch of the same edge.
  On a section, whose outline is one clean chain, **Line** and **Circle**
  open with the fit to edge rather than with hand picking.

## 0.4.2 — 2026-09-13

- **Symmetry plane and centroid of the scan** — two constructions that read
  their numbers off the scan instead of off other elements, for the
  reverse-engineering step that models one half of a symmetric part and
  needs the mirror plane exact. *Symmetry plane of the scan* reflects a
  sample of the scan through a candidate plane, fits the reflection back
  onto the scan with the same point-to-plane ICP the Deviation workspace
  uses, and reads the plane off the pairs — every sample and its registered
  mirror image are bisected by the true plane — for a few passes until it
  stops moving. **Find symmetry plane** starts from the scan's three
  principal planes, or from a **seed plane** you name first when the part's
  detail makes the choice ambiguous; a hole or a fixture on one side neither
  steers the plane nor inflates its σ, which is how far the mirror image
  lies from the scan, so an asymmetric part reports a loose fit rather than
  a confident plane. *Centroid of the scan* is the centre of the volume the
  mesh encloses, measured the moment the method is chosen; a scan that does
  not close gets the centre of its surface, and the box says so. Both are
  ordinary elements: they move with the part, save with the project, export
  to STEP, cut sections and serve as datums — align the symmetry plane onto a
  coordinate plane and the centroid onto the zero point, and the part is
  levelled about its own mirror.
- **Search on a marked surface** — either search can be confined to a
  marking: switch *Search on* to *Marked surface* and the window, brush and
  lasso a hand-marked fit uses appear. Only the marked points are searched
  and only the marked triangles are surface a mirror image may land on, so a
  fixture, a stamped number or a patch the scanner smeared is kept out of
  the search on both sides; the centroid of a marking is the centroid of
  that surface, measured again on every stroke. The marking saves with the
  element, is back on the part when it is re-opened, and the copied summary
  says how many points were searched.
- **A discarded marking comes back** — `Esc` on a marked search behaves as
  it does on a hand-marked fit now: the first press hands the camera back
  and leaves the marking alone, where it used to fall straight through to
  discarding the draft, marking and all. And the second press no longer
  costs the marking either: a draft closed with a marked surface on it — by
  that `Esc`, by a slip onto Cancel, or by an alignment, a section or a
  dimension pick taking the panel — waits in the panel where the draft was,
  with a **Restore** button that puts it back on the part, marking and all,
  and a **Forget** button; it is let go when the next element is started or
  a scan loads. A held `Esc` no longer repeats through both steps.
- **Ø min / max and the surface-to-surface range** — a fitted diameter is a
  Gaussian mean, and a bore 0.2 mm out of round reaches 0.1 mm inside that
  circle at its tightest and 0.1 mm outside at its widest, which is what a
  slice measured by hand in CAD, a caliper or a gauge pin finds first. A
  sphere, a cylinder and a circle now also read **Ø min and Ø max** — the
  smallest and the largest diameter the surface actually reaches — in the
  detail line, the Diameter dimension and the copied summary, which prints
  the residual extremes for every fitted element. The Point – Plane,
  Axis – Plane and Plane – Plane distances carry the **range** the value
  takes once each face's own form is counted in, the min and the max a
  caliper would find over two opposite faces, under the value and in the
  summary. An axis averages the whole wall, so Axis – Axis stays one number.
- **Export cloud** — beside Export STL, the scan as a **point cloud**, every
  vertex with its outward normal, in the pose the part is shown in: a
  datum alignment or the Deviation best fit comes along, as for the STL.
  Binary **PLY** with points only (Geomagic, CloudCompare, MeshLab and ReCap
  read it) or **XYZ text**, one `x y z nx ny nz` line per point in
  millimetres, the file ASC readers take; ReCap turns either into an RCP.
  The format is remembered per browser like the STEP style, and the file is
  `name-aligned` or `name-export`, never the scan's own name.
- **Align part leads with measured elements** — step 2's slot is
  *Direction* now, not *Edge*: it has always taken a plane by its normal or a
  cylinder by its axis, and both steps' help say so first, and why — an
  element averages thousands of scan points where a pick is one spot of
  noise. The Point – Plane hint says what it is for: the CMM way to measure
  a width, free of the in-plane offset two picked points carry. The README
  gains *Comparing with a 2D slice*: why an angle between planes read off a
  hand-placed slice comes out under the dihedral angle unless the cut is
  square to the line the faces meet along, and how to settle it in the app.

## 0.4.1 — 2026-09-11

- **A fitted region's border is as sharp as a marking's** — the surface a
  click-fitted element rests on, and the preview of one, used to be tinted
  through the vertex colours, which the GPU blends across every triangle, so
  the tint faded out over the ring of triangles around the region instead of
  stopping at it. It now wears its colour the way a hand-marked surface does:
  exactly the triangles whose three corners the fit uses are coloured, edge to
  edge, and the ring around them is bare scan. The deviation and thickness
  maps are readings at every vertex and stay as smooth as before.
- **The rounding at an edge stays out of a fit** — a scan rolls every edge
  off over a few vertex rings, and a click-fitted plane, cylinder, sphere or
  cone used to keep the first one or two of them: close enough to the surface
  and tilted little enough to pass the growing tests, but sitting
  systematically off it, so a face was pulled a micron or two into the part
  and a bore's flared mouth went into its cylindricity. The grown region is
  now peeled back ring by ring while the rim's normals turn away from the
  element clearly more than the surface's own noise does, the way GOM's
  selection stops short of an edge. On the block scan a face keeps the same
  points GOM selects to within 1%, and the 6.76 mm bore's cylindricity drops
  from 0.203 to 0.135 mm. A surface marked by hand is fitted as marked.

## 0.4.0 — 2026-09-11

- **Used points per element** — the outlier cut-off in the Fitting group is
  the open element's own and goes into the element with it, instead of one
  setting for the whole session that re-fitted every element at once. A clean
  bore keeps its 3σ while a noisy cast face beside it is fitted on all points;
  re-opening an element changes its own and no other. The last choice is what
  the next new element starts with, and the copied summary says which cut-off
  each element was measured with. Projects save the setting with the element;
  projects from before load with the cut-off they were saved under.
- **GD&T** — a group under Create dimensions that checks what a drawing's
  feature control frames ask for, the way a dimension is made: **New
  tolerance**, the characteristic, the element and its datum, **Add
  tolerance**. Flatness, cylindricity, sphericity and circularity read the
  form error the fit already reports; parallelism, perpendicularity and
  angularity (at a typed basic angle) are the width of the narrowest zone at
  that angle to the datum that still holds the feature — a plane by its
  measured surface, the scan points its fit rests on, so a face's
  parallelism includes its own flatness; a cylinder, a cone or a line by its
  axis; coaxiality and concentricity twice the furthest an axis or a centre
  strays from the datum axis. Datums are elements, named as in the list;
  rename one and the pin renames with it. Viewport clicks fill the slots and
  the type follows what is picked.
- **Limits** — every tolerance takes an optional limit, and every dimension
  an optional nominal with a + / − tolerance. The row, the pin on the part
  and the copied summary read the allowance and the signed deviation; the
  digits go red when the value is over, the summary says PASS or FAIL and
  tallies the checks at the end. A new **Diameter** dimension on a sphere, a
  cylinder or a circle lets a size be held the same way. Projects save it all.
- **Align part after a best fit** — a datum alignment set up in 3D Measure
  after the scan was best-fitted to a reference in Surface Deviation now
  previews and lands on the datum stage. The best-fit pose used to stay under
  the preview, carrying the levelled part off the stage and leaving the
  viewport looking at the wrong place once it was applied — it took a second,
  empty alignment to see the part where the first had put it.

## 0.3.0 — 2026-09-11

- **2D Measure** — **Mirror** beside Rotate 90°: two buttons that flip the
  sheet on the stage left-to-right or top-to-bottom, as it is shown. A
  flatbed scan is the part seen through the glass; mirrored, it is the part
  seen from above, the way a drawing shows it. The flip is in place, keeping
  the zoom and what is under the eye, the loupe flips with it, and Rotate
  90° keeps turning the way it says. Nothing measured moves — but an
  alignment on a mirrored sheet reads right-handed as shown, +Y up the
  screen, so coordinates and line angles compare with a drawing; the report
  says so, and Export SVG and Export DXF draw the sheet mirrored the same
  way, arcs and all. Each sheet keeps its own mirror, and a project saves it.
- **Hide pins behind the part** — a switch by the pinned readings, in the
  deviation and the thickness workspace alike, and on by default: a pin
  whose spot is on the far side of the part, or behind a feature of it, is
  put away until the part turns to show it, so a part carrying many pins
  shows only the numbers of the face you are looking at. Off, every pin
  shows through the part, which is what pins always did. Remembered like
  the other instrument settings.
- **Pinned readings** are all one tone now, ink on the chip and on the
  part, where they used to alternate ink and blue by turns — a pattern that
  read as a meaning it did not have.
- **Dark mode** — text in a colour of its own reads on the dark chassis now.
  A pinned reading's title was the light instrument's ink whatever the
  chassis, which on the dark chip made it all but invisible; the pins wear
  the theme's own ink and blue instead. And the titles of element pins,
  alignment picks and datum planes on the stage, and an element's own colour
  in the draft box, the section box and the tally, are lifted toward white on
  the dark chassis before they are used as text — the palette's deeper tones
  sank into the panel behind them. The swatches and the surfaces keep the
  true colour.
- **2D Measure** — **Export DXF** beside Export SVG: the sheet as the drawing
  CAD trades in — millimetres by declaration, y up, the origin on the
  alignment, every fit as its native entity (LINE, CIRCLE, ARC, POINT, and a
  SPLINE the sketch reads back exactly) on an `elements` layer, the edge
  chains as LWPOLYLINEs thinned to 0.01 mm on an `edges` layer, the labels
  as TEXT. Both drawing exports draw the edges only while they are shown on
  the sheet now, and sit on a row of their own under the report row.
- **3D Measure** — the coordinate planes a new section is offered are a
  fifth of the part's size now, about its centre, and drawn through the part
  rather than hidden inside it; an element under the cursor takes the click
  before a plane does, so they no longer stand in the way of picking one.
- **Alignment** is what the 2D sheet's *Datum* is called now, and it does
  what the name says: the moment the +X pick lands, the sheet rolls square to
  the part — +X to the right of the screen — in place, keeping the zoom and
  what is under the eye, instead of leaving the scan lying as it was scanned
  with a tilted grid drawn over it. Rotate 90° turns the sheet on top of that,
  the loupe turns with it, and Export SVG writes the drawing aligned the same
  way, so a part aligned along a reference edge comes into CAD square. The
  report and the CSV call the frame the *aligned part frame*.
- **A section's sheet is not a white card any more.** The cut lies straight
  on the stage, in 2D Measure as in 3D; the plane it used to be drawn on is
  still there to click and to frame, only unseen. The alignment grid on a
  section rules the whole view rather than stopping at that plane's edge.
- **Settings** — a dialog of its own, opened with **⚙ Settings** in the top
  bar, for what is set once and left: the **interface** (whatever the
  operating system says, which is the default, or light or dark regardless),
  the **colour mode** the part is shown in (Studio grey / Scanner blue — what
  the status strip used to call *View*), the **mouse controls**, how heavy
  the **section cuts**, the **2D fitted curves** and the **2D edges** are
  drawn, and the **guided hints**. All of it is remembered per browser, and
  none of it is saved with a project.
- **Dark mode** — the whole chassis, the stage behind the part included, in
  every viewport: the split view's halves, the point picker and the 2D sheet
  go dark together. Nothing that carries a reading changes with it — the
  element tints, the deviation and thickness ramps and the axis colours are
  the same on both — and a dark chassis comes up dark, without a light flash
  first.
- **View bar** — the ways of looking at the part have moved off the status
  strip into the bottom-left corner of the stage, where there is room for
  words: **Transparent**, **Mesh** and **Backfaces** on the bottom row, and
  above them the workspace's own — **Labels** in 3D Measure, **Split view**
  and **Colour plot** in Surface Deviation. The support card stacks above the
  bar rather than over it.
- **Labels** is what the strip's *Overlays* has become: it puts away the name
  tags and readouts on the part and nothing else. The fitted elements, the
  sections and the dimension lines stay — hiding those is what the list's
  **Hide all** is for, and a switch that did the same thing twice over was one
  switch too many.
- **Line width** — how heavy a section's cut is drawn on the part, how heavy
  the curves fitted over a flatbed scan are, and how heavy the edge chains
  under them are, each a slider in Settings. The first two carry everything
  drawn beside them — the preview cut, the sheet's curves stood up in 3D, the
  callouts and pin marks in 2D — in proportion. The edges, which were a
  one-pixel hair whatever the screen, are drawn as proper lines now and can
  be made as heavy as the curves.
- The status strip is a status strip again: the lamp, what the tool is doing,
  the tally of what has been measured, and the imprint.

## 0.2.1 — 2026-09-10

- **3D Measure** — a section can be cut along the scan's **coordinate
  planes**: while a new section has nothing to cut across, the XY, YZ and XZ
  planes are offered through the part's centre as translucent sheets in the
  axis colours, and a click on one — or its entry in the **Cut along** box —
  takes it, the offset then being the plane's coordinate on that axis. And
  the arrow a section plane wears has become a **gizmo**: drag the arrow to
  slide the plane, drag one of the two rings to **tilt** it about one of the
  sheet's axes, through the point the gizmo sits on. A tilted plane is
  recorded with its tilt off what it was taken across, the box shows the
  angle, and **Square** turns it back.
- **2D Measure** — a **Spline** beside the other kinds: the free curve a CAD
  sketch draws through fit points, with the controls Fusion's fit-point
  spline has. Click the points in order (they snap to the edge like any
  pick), click on the curve to insert a point, drag a pin to move it, and
  drag the **tangent handle** at any point to bend the curve through it — a
  dragged tangent stays put while the rest re-solve around it for the
  smoothest curve, a click on the handle lets it go automatic again, and
  **Free tangents** frees them all. A click on the first point closes the
  curve on itself, as does **Closed curve**. It reads as its arc length, is
  drawn on a section's cut in 3D, and leaves the
  tool as a real spline: a path of cubic Béziers in the SVG, a cubic
  `B_SPLINE_CURVE_WITH_KNOTS` in the STEP file.
- **3D Measure** — what is measured on a section's sheet belongs to the
  section: the points, lines, circles and arcs fitted there in 2D Measure are
  drawn on the cut in the 3D view, in the section's colour and hidden with
  it, without readouts of their own — and **Export STEP** writes them in a
  wireframe group named after the section, as curves in the cutting plane.
  Cut a section through a bore, fit its circle on the sheet, and CAD gets a
  circle in space to sketch on. The section's row counts what was measured
  on it, and the export key is live for sections alone.
- **2D Measure** — **Export SVG** beside Export CSV: the sheet as a drawing at
  true scale, every detected edge chain as a polyline and every visible
  element as a native line, circle or arc, in layers, turned as the sheet is
  shown — for a CAD sketch to trace or a vector editor to pick apart.

## 0.2.0 — 2026-09-10

The first numbered release. Everything the app does at this point:

- **3D Measure** — spheres, cylinders, cones, planes and circles fitted to the
  scan, from picks or from surface marked by hand with window, brush and
  lasso; points, lines and planes constructed from them; distance and angle
  dimensions, an assumed dimension beside each measured one, and the GD&T form
  error of every fit. A plane or cylinder can be extended past what was
  measured, a cylinder fitted only inside its drawn span, and a section cut
  through the scan lands on the 2D sheet to be measured there. Guided 3-2-1
  datum alignment, and STEP export of the analytic geometry at measured or
  assumed size.
- **Surface Deviation** — the scan best-fitted to a nominal part loaded as a
  mesh or as a STEP file tessellated in the browser, with a local fine fit for
  one region; or the deviation from a single fitted element, optionally within
  a marked region. Colour plot over the part, pinned readings, and a
  side-by-side compare view whose two viewports move together.
- **Wall Thickness** — the part measured against itself, by ray or by sphere,
  with an opening angle for chamfers and ribs; hover readout and pins.
- **2D Measure** — a flatbed scan on a millimetre sheet: calibration with
  scanner profiles, automatic sub-pixel edge detection, snapped picks and
  edge-region fits, constructions, a two-pick datum, dimensions, counting and
  free-text notes, a report with CSV export. The sheet turns a quarter at a
  time from the datum group.
- **Projects** — the scan, the reference, the image and every measurement saved
  as one `.scanruler` file; maps are re-measured on load, so an improved
  algorithm improves an old project.
- **Viewer** — mouse schemes matching common CAD tools, tablet gestures,
  standard views on the number keys and the gizmo arrows, fit to view, colour
  schemes, transparent, mesh and backface modes, and guided hints that ring the
  control to press next.
- The app now reports its version — in the top bar, in the imprint, and in the
  projects it saves.

## 0.1.0 — August 2026

The unnumbered first release at scanruler.com: ball bars and other artefacts
measured by fitted elements, deviation from a nominal part, wall thickness,
and STEP export. Deployed from every push, so no single commit is 0.1.0; it
is everything before the first numbered release.
## 0.0.37 — 2026-11-02 (local parity checkpoint)

- Measured elements and cross sections now have a real right-click Edit action in Objects. An idle user can reopen them from another workspace; selection remains separate from opening an editor.
- Tree editing and visibility respect actual drafts and running session/plugin work. Core menus render outside clipped panels and retain the existing dark theme without depending on optional plugin CSS.
- Includes the 0.0.36 checkpoint: persistent sketch and feature rows, existing-feature context editing, synchronized sketch visibility, confirmed tree deletion, undo/redo, dependency refusal and stale-confirmation protection.
- Full QUICKSURFACE parity remains incomplete. Other context commands and dependent-datum deletion need further paired testing; no placeholder commands were added.
