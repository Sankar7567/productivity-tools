# Changelog

All notable changes to the OmniTool Platform project will be documented in this file.

## [1.0.0] - 2026-06-27

### Added (Sprint 3 — PDF Merge Plugin)
- **PDF Merge Plugin**: reference production-quality plugin using Python `pypdf` to merge PDFs under the `Documents` category.
- **Dynamic File List Selector**: custom dynamic form selector supporting file additions, order swaps (Up/Down), removals, and absolute paths retrieval.
- **Verification Loop**: validates that the merged output exists, is readable, and contains the correct cumulative sum of pages.
- **Validation Blocks**: prohibits self-overwriting of source files, validates PDF extensions, and blocks existing output conflicts.
- **Automated Tests**: Added 13 integration test cases in `tests/pdf-merge.test.js`.

### Added (Sprint 2 — Plugin Framework)
- **PluginRegistry**: automatically scans directories, tests Semver formats, ignores disabled scripts, and detects duplicate IDs.
- **PluginManager**: schedules execution jobs, assigns random execution UUIDs, and forwards state messages.
- **ExecutionEngine**: runs parameter validations, monitors cancellation loops, and formats outcomes to a standard `ToolResult` model.
- **Developer Mode**: toggled via clicking the sidebar logo 5 times, exposing debug crash logs and plugin reloading hooks.
- **Automated Tests**: Added 9 test cases in `tests/plugins.test.js`.

### Added (Sprint 1 — Core App Shell)
- **App Shell window**: responsive Electron BrowserWindow with title, placeholder logo, and startup/graceful exit logging.
- **Services Layer**: `ConfigManager` (persisted window size and theme parameters), `Logger` (logs stack traces), `OutputManager` (creates and tests directories), and `WindowStateManager` (debounced size listeners).
- **Navigation & Themes**: sidebar tabs switching and CSS custom variable themes.
- **Automated Tests**: Added 19 test cases covering lifecycle and service components.
