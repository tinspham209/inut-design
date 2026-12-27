# Spec Delta

## ADDED Requirements

### Requirement: Non-destructive Smart Crop recovery for disconnected die-cut artwork
When die-cut contour generation fails because foreground regions are too far apart (`residual gap > 1.0 mm`), the builder SHALL keep the original image visible, report `"Có chi tiết nằm xa hình chính"`, offer an in-place `"Chọn vùng cắt"` editor (plus `"Dùng khung có sẵn"` escape hatch), suggest a padded crop rectangle only when a single dominant cluster clearly leads, preview the resulting single contour live before confirmation, and preserve the uncropped original locally for Undo.

#### Scenario: Dominant artwork with distant captions or page numbers recovers cleanly without losing attached details
- **GIVEN** a guest uploads a transparent PNG whose main artwork accounts for `>= 75%` of foreground pixels and `>= 5×` the next cluster while stray text or page numbers sit far away (such as order-sheet exports)
- **WHEN** die-cut fails with disconnected components and the guest clicks `"Chọn vùng cắt"`
- **THEN** the builder displays the full original canvas on a high-contrast backdrop, dims pixels outside the suggested box, keeps the entire main artwork (including adjacent detached accessories within grouping margin) inside the box, and previews the single closed die-cut contour live
- **AND** clicking `"Dùng vùng này"` produces one approved cropped local PNG used consistently across 2D, 3D, showcase PNG, dual-face proof, and eligible internal pilot package while preserving the uncropped original for Undo

#### Scenario: Comparable multi-subject artwork refuses to auto-exclude and keeps user in control
- **GIVEN** a transparent PNG containing two separated subjects of comparable size (`< 75%` dominance or `< 5×` ratio)
- **WHEN** the guest opens `"Chọn vùng cắt"`
- **THEN** the builder initializes the crop box to the full artwork bounds without auto-excluding either subject and prompts the guest to adjust the box manually or choose `"Dùng khung có sẵn"`

#### Scenario: Still-disconnected crop or blank transparent image fails safely without losing edits
- **GIVEN** a guest adjusts a crop box that still contains disconnected fragments beyond the bridge limit, or selects a blank portion of the source
- **WHEN** the live preview evaluates the selection
- **THEN** the editor remains open, highlights the remaining separated piece(s) or reports the empty image clearly, prevents confirming an invalid cut as ready, and preserves `"Dùng khung có sẵn"` and `"Huỷ"` without altering previously valid artwork

#### Scenario: Cropping in one A/B variant never mutates or revokes the other variant's source
- **GIVEN** `Phương án A` and `Phương án B` share the same original transparent PNG
- **WHEN** the guest crops `Phương án B` and confirms `"Dùng vùng này"`
- **THEN** `Phương án B` uses its new cropped local blob URL while `Phương án A` keeps its original uncropped artwork and valid preview intact, with zero media uploads during editing

#### Scenario: Suggestion and final geometry disagree
- **WHEN** the guest moves or zooms the crop, changes orientation, or a faint detail survives only in the final mask
- **THEN** confirmation stays unavailable until the latest actual crop passes the normal tracing pipeline at the effective size, border and orientation
- **AND** a failed result preserves the selection for adjustment, while a completely empty source offers image replacement

#### Scenario: Re-crop, Undo and frame fallback preserve the intended source
- **WHEN** the guest re-crops, cancels, switches to a frame or undoes a confirmed crop after an export
- **THEN** re-cropping uses the uncropped effective source, cancel leaves the committed face intact, the frame can keep all details and Undo restores the pre-crop face in the live variant
- **AND** the retained source survives cloning and deleting the other variant, and unreachable temporary URLs are released

#### Scenario: Only approved front pixels enter the saved design
- **WHEN** the guest exports a crop and reopens the saved link
- **THEN** the snapshot uses the approved cropped front without the prior sheet, stale asset references or crop history
- **AND** rotation and flip apply once, rear reflection and custom-back alignment remain correct, and all outputs use the same current contour and hole placement
