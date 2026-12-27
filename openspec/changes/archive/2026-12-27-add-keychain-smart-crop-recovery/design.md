# Design — Reversible front crop

## Context

The [handoff](../../idea/builder-keychain/INUT-Keychain-Builder-27-12-2026.handoff.md) records a 1080 × 1920 surfboard with 49 regions and a mascot with 30. Its independent 5 cm / 2 mm probes succeeded after excluding rows from 1200 and 960 respectively. Those coordinates describe fixtures only. Synthetic masks at the same bounds reproduced the failure and recovery. The private images still need visual verification.

| Private fixture | Reported main bounds [x0, y0, x1, y1) | Visual check |
| --- | --- | --- |
| 15460.png | [221, 158, 904, 1172) | Whole surfboard without order note or page 11 |
| 15461.png | [23, 83, 1027, 923) | Tray, ears, hat and board without caption or page 10 |

The historical probe used tolerance 1.5. Also exercise the live worker's effective tolerance from smoothness (1 at the current default of 4).

## Goals / Non-Goals

Recover a disconnected front with a rectangular selection. Keep the existing 1 mm bridge limit, geometry revision, source placement and locked front pan/zoom. Only the front drives the cut. A custom back keeps its independent transform. No persisted recipe or general undo stack.

## Decisions

### 1. Suggest conservatively

Use the intake change's `DISCONNECTED_COMPONENTS` code. A completely empty input offers replacement, while an empty selection stays editable. Keep a fixed frame available for intentional separate details.

Compute 8-connected foreground components in `image/smartCrop.ts`. Start with the existing mask conventions. A reduced mask up to 1024 px is sufficient for suggestions. Compare component gaps once against 2.5% of the long side, grouping nearby accents. Do not expand both boxes by the full margin. On the mascot a 66 px caption gap exceeds the 48 px allowance but would fall inside a doubled margin.

Use 75% foreground share and 5× the runner-up as initial conservative heuristics. Add about 3% padding around the main group, clamp to source bounds and reject a suggestion that clips a retained accent or reintroduces excluded marks. With ambiguous subjects, no useful exclusion or uncertain grouping, start at full bounds. Show all excluded pixels dimmed for inspection. No automatic commit or hard-coded image coordinates.

### 2. Use one coordinate system and one final check

Store the rectangle as integer half-open pixel bounds in the EXIF-corrected source before user rotation or flip. Map pointer positions through canvas fit and zoom back to those bounds. Use the same crop for visible pixels and mask. Apply the saved user orientation once through the existing geometry and render paths. Keep the lug at the top.

Reuse `useDieCutGeometry` request construction, worker cancellation, timeout and placement. Coalesce drag updates and prioritize drag-end. A cheap preview may show progress. Before enabling “Dùng vùng này”, check the actual candidate at the normal 2048 px ceiling with the current size, effective border, smoothness, rotation, flip and alpha threshold. A downscaled mask can use threshold 8 instead of 16. A successful suggestion cannot certify the final cut. Disable confirmation on edits, stale results, blank selection, disconnected islands or any other invalid geometry. Keep the editor open and identify the problem.

Slice directly from the retained source to a local PNG without repeated resampling. Avoid copying a full source canvas just to crop. On allocation/encoding failure retain the previous design and offer a smaller region or frame. Leave upload-size preparation to intake.

### 3. Commit, Undo and source ownership

| Action | Expected ownership |
| --- | --- |
| Open or cancel | Keep the committed face unchanged. Release only abandoned draft media. Frame fallback uses the uncropped active artwork. |
| Confirm | Retain the pre-crop front face and alpha classification on the session variant. Set a fresh front URL, clear stale CMS and processed refs and preserve orientation. Recompute geometry and invalidate old comparison, proof and export results. |
| Re-crop or Undo | Re-crop from the same pre-crop effective source. Undo restores its original/processed choice and transform. A cutout can then be switched back to its original. |
| Clone, switch, delete | Include the retained face in slot cloning and blob collection, including B becoming A. Replace or clear history on new image, reset, load or unmount. Release URLs only once unreachable across both slots and drafts. |
| Export or reload | Keep Undo in the live session after export. Upload the approved crop for that front without the discarded sheet or intermediate cutout. Reload the crop as a normal v1 front with no session history. |

Use `getFaceImageUrl` and the existing geometry cache key. Protect the editor with the selection, active variant, base source, geometry revision and latest request. Keep temporary data out of `KeychainConfig`. Do not add an independent worker protocol.

### 4. Editor

Show “Có chi tiết nằm xa hình chính”, “Chọn vùng cắt” and “Dùng khung có sẵn”. Provide whole-box movement, corner drag, zoom, reset, visible focus and 44 × 44 CSS px hit areas. Tab selects handles, arrows nudge, Shift accelerates, Enter confirms a valid result and Escape cancels. Keep “Huỷ”, “Đặt lại” and the primary action clear of handles and safe-area insets. Distinguish view zoom from print scaling.

## Risks / Trade-offs

A rectangle cannot isolate overlapping subjects. Offer manual adjustment or frame without deleting content. Avoid full worker restarts for every pointer event. Measure drag responsiveness and stale results on mobile before tuning debounce. Revert the crop entry and session fields together if needed.
