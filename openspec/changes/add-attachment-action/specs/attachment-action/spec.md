## ADDED Requirements

### Requirement: Attachment action tile

Forge Registry SHALL provide an installable button tile with file and audio variants, overridable labels and an optional description.

#### Scenario: Activating a tile

- **WHEN** a user activates an enabled file or audio tile with the keyboard or pointer
- **THEN** the tile invokes the host-provided action
- **AND** assistive technology exposes the label and any description separately from the decorative icon

#### Scenario: Inspecting the showroom

- **WHEN** a developer opens Attachments
- **THEN** the file and audio tiles appear in a live preview with a copyable install command
- **AND** the existing image attachment examples remain available

#### Scenario: Choosing an attachment in the showroom

- **WHEN** a developer activates the file attachment tile
- **THEN** the existing gallery picker opens with sample images and an upload action
- **AND** choosing an image or uploading a file closes the picker and reports the selected filename

#### Scenario: Previewing the gallery picker on its own

- **WHEN** a developer clicks Open gallery below the image attachment examples
- **THEN** the existing gallery modal opens
- **AND** choosing or uploading an image reports the selected filename in that preview
