# Proposal — Reliable image entry and recovery

## Why

The builder starts in 3D and can hide a successfully decoded photo when processing fails. A valid local image may also fail only when the customer saves a link.

## What Changes

- Start in 2D, keep the effective artwork visible while tracing or recovering, and give one actionable error for the failing step.
- Validate picker, drop, paste and user-initiated clipboard reads together. Confirm ambiguous front replacements and ignore stale reads.
- Keep editing local. Prepare only required uploads within the existing 2048 px and 10 MiB limits, preserve transparency and verify saved links.
- Provide the shared error codes, revision checks and recovery entry point used by crop and background removal. Keep their editors in their own changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keychain-preview-experience` covers safe targeting, local feedback and recovery from processing errors.
- `keychain-media-uploads` covers intake and bounded export copies.

## Impact

P0, first integration. Update session defaults, image selection, media store, builder, 2D/3D fallback, geometry error transport and tests. Retain the v1 snapshot schema, server validator, existing upload cache, contour algorithm and analytics names. The existing default-2D requirement already applies. The layout change owns its replacement.
