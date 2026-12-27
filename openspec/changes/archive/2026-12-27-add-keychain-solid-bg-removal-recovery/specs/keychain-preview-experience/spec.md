# Spec Delta

## ADDED Requirements

### Requirement: Uniform solid-color edge-connected background removal with interactive recovery
For opaque images with a uniform perimeter background color, the builder SHALL sample color and uniformity from the image edge, remove only edge-connected pixels (preserving enclosed artwork colors), offer an in-place interactive preview with seed sampling, `"Độ nhạy"` slider, and frame fallback before committing, and preserve the original image for Undo.

#### Scenario: Opaque graphic with thick outline on solid yellow background preserves interior details
- **GIVEN** a guest uploads an uniform-background opaque JPEG or WebP artwork featuring a dark outer outline, interior yellow halo, and yellow flower details on a uniform solid yellow background
- **WHEN** the guest runs `"Tách nền"` and inspects the preview before confirming `"Dùng ảnh này"`
- **THEN** the edge-connected flood fill removes the outer yellow background while stopping at the outer stroke, keeping the interior yellow halo, flower details, and dark outline intact
- **AND** committing produces a lossless PNG local `processedUrl` with a verified single die-cut contour for this fixture while retaining the untouched original image for `"Dùng ảnh gốc"` / Undo with zero external AI fetches or server uploads

#### Scenario: Already-transparent PNGs and classic black/white solid backgrounds remain protected
- **GIVEN** a guest uploads an already-transparent PNG or an opaque artwork on a uniform black or white background
- **WHEN** background analysis runs
- **THEN** already-transparent PNGs pass through untouched (`preserve-original`) with original padding and white ink intact
- **AND** solid black and white backgrounds continue to isolate cleanly via edge-connected flood fill

#### Scenario: Uncertain or complex background warns honestly without corrupting artwork
- **GIVEN** a guest uploads a photographic or complex-gradient image with low edge uniformity, or adjusts `"Độ nhạy"` so `< 2%` or `> 96%` of pixels are removed
- **WHEN** the preview updates
- **THEN** the builder warns clearly instead of silently committing an empty or eroded image, keeps manual color-seed sampling and `"Độ nhạy"` available, and provides a one-click escape to `"Giữ nền trong khung"`

#### Scenario: An eyedropper tap does not create an interior flood source
- **WHEN** the guest samples a yellow detail fully enclosed by a dark stroke
- **THEN** the fill begins only from matching perimeter pixels and preserves every enclosed matching detail

#### Scenario: Confirm, cancel, restore and retry are reversible
- **WHEN** a new opaque die-cut front is analyzed or the guest changes the seed or sensitivity
- **THEN** the committed face stays unchanged until confirmation, the latest final pixels determine removal coverage and empty or unchanged output cannot be applied
- **AND** cancel retains the prior face, frame fallback keeps the original background, and restoring the original after confirmation does not automatically remove its background again
- **AND** an explicit processed choice on a saved design stays active without another automatic removal

#### Scenario: A cutout still contains separated details
- **WHEN** the guest approves a nonempty cutout with disconnected details and then uses crop recovery
- **THEN** the builder keeps the cutout visible, prevents export as a valid die-cut until geometry passes and offers crop or frame
- **AND** Undo after cropping restores the cutout, the original remains recoverable in session and changes stay isolated to the active variant

#### Scenario: Export contains only assets required for the current choice
- **WHEN** the guest exports the processed front, restores the original or exports a later crop
- **THEN** an active processed face retains both original and processed references, an unused local cutout is omitted and a confirmed crop replaces the front without its earlier sheet or intermediate media
