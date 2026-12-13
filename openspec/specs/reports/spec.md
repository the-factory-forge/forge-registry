# Reports

## Purpose

Define the reusable report drafting, versioning and approval component.

## Requirements

### Requirement: Reports component

Reports SHALL provide a draft, version preparation and final review in independently reopenable workflow steps. Completion SHALL follow saved report state. The host SHALL own report access, persistence, authorization and atomic revision checks.

#### Scenario: Review the saved version

- **WHEN** staff prepare a version from the saved draft
- **THEN** its text is retained as a snapshot, and an authorized reviewer can approve that exact current version
- **AND** later draft edits preserve all earlier versions and approvals while requiring fresh review of the revised text

#### Scenario: Return to an earlier step

- **WHEN** a user opens or closes a step
- **THEN** its saved status and local edits are preserved
- **AND** continuing after a successful action opens and focuses the next heading
- **AND** a failed action keeps the current draft available for retry
