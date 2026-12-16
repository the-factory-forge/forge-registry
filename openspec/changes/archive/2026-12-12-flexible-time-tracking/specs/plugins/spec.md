## ADDED Requirements

### Requirement: Flexible time entry editing

Employees SHALL be able to start a timer without a project or description, assign multiple shared categories, and edit metadata inline while a timer runs or after it stops. Hosts SHALL enforce employee and project permissions and preserve reviewed revisions.

#### Scenario: Start now and complete later

- **WHEN** an employee starts an empty timer
- **THEN** it starts without a project, description or categories
- **AND** later metadata edits preserve its identity, start and elapsed time
- **AND** unassigned time is non-billable and appears in authorized reports

#### Scenario: Optimistic edits and recovery

- **WHEN** an employee edits text, project or categories inline
- **THEN** the change is visible while it saves and persists after confirmation and reload
- **AND** a rejected write retains the draft with retry feedback without overwriting newer server data
- **AND** start and stop capture all current fields without requiring Enter first

#### Scenario: Create classification from a picker

- **WHEN** an authorized employee creates a project or category from its picker
- **THEN** the host creates the record and the picker selects the saved identity
- **AND** failed creation retains the entered name and creates no phantom assignment

#### Scenario: Preserve multiple category assignments

- **WHEN** time is edited, split, or a shared category is replaced
- **THEN** all surviving categories and recorded intervals are preserved, without duplicate assignments
- **AND** migration preserves every existing single-category assignment

#### Scenario: Durable scoped draft recovery

- **WHEN** an employee reloads after typing or a failed write
- **THEN** their local metadata and incomplete manual-entry drafts are restored for explicit review
- **AND** another employee scope does not load those drafts and storage denial is visible
- **AND** recovery never automatically starts, stops or replays a timer command

#### Scenario: Pausing and resuming work

- **WHEN** an employee pauses an active timer
- **THEN** its exact elapsed interval and metadata are saved and the fields remain available after reload
- **WHEN** the employee resumes
- **THEN** a new interval starts with those fields and categories while the break is excluded

#### Scenario: Filtered weekly report and safe export

- **WHEN** an employee filters their authorized week by project, category or billability
- **THEN** the filters survive reload through host URL state and matching entries count once
- **AND** displayed filtered totals and CSV share the same clipped intervals and running cutoff
- **AND** CSV preserves exact durations and text while quoting and neutralizing spreadsheet formulas

#### Scenario: Retaining short elapsed work

- **WHEN** an employee stops a positive timer, saves a positive manual interval or trims overlaps
- **THEN** every positive interval and surviving fragment is retained without a minute threshold
- **AND** deleting unwanted work remains explicit
