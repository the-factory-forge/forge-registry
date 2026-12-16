## Why

The Chrome popup still requires a project and has read-only running metadata, while the employee tracker supports incomplete starts and inline work. Popup closure must not lose drafts.

## What Changes

Add an opt-in v2 timer API, category/project creation through host permissions, exact descriptions and empty starts. Keep legacy state/issue commands compatible. Adopt in TC Website, then provide an inline optimistic Chrome tracker with scoped recovery and pause/resume. Keep detailed timesheets/reports on the existing host route.

## Capabilities

### New Capabilities

- `browser-inline-tracking`: shared timer behavior through the API and popup.

### Modified Capabilities

- `plugins`: empty starts remain optional metadata and shared service validation.

## Impact

Registry model, tracker editor, extension transport, generated storage/source artifacts and tests; TC installed source/adapter; forge-browser-extensions popup, worker, tests and local package. No new database schema, permission, external service or production deployment. Delivery is local commits followed by a disposable Portless stack and unpacked browser test.
