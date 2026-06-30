# Changelog

All notable changes to the DartLab VS Code Extension will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.4.0] - 2026-07-01
 
### Added
- **Interactive Image Renderer**: Implemented custom notebook renderer for PNG, JPEG, GIF, SVG, and WebP outputs with zooming, panning, and clipboard copying. Includes checkerboard, light, and dark background toggles to guarantee readability of transparent vector outputs.
- **Sandboxed HTML Renderer**: Added dynamic height auto-sizing `iframe` HTML renderer. Includes source preview toggle and code copy capabilities.
- **Renderer Registrations**: Registered `dartlab-image-renderer` and `dartlab-html-renderer` in `package.json` to natively override standard VS Code rendering behaviors inside `.dnb` notebooks.

## [0.3.0] - 2026-06-24

### Added
- **Toolbar Actions & Commands**: Registered custom editor toolbar controls (`Restart Kernel`, `Interrupt Execution`, `Shutdown Kernel`, `Clear Outputs`) with standard VS Code icons, visible in the notebook editor title.
- **Session-scoped Execution Counts**: Refactored `DnbController` to track execution order counts per-notebook session URI.
- **Kernel Restarts & Interrupts**: Wired UI toolbar clicks directly to client session controls, enabling on-demand isolate reset and execution cancellation.

## [0.2.0] - 2026-06-24

### Added
- **Kernel Connection**: Created `KernelProcess` to spawn and manage the life cycle of the Dart Kernel process.
- **JSON-RPC Protocol Client**: Implemented `KernelClient` to communicate with the kernel process using asynchronous JSON-RPC requests (`execute`, `interrupt`, `restart`, `shutdown`).
- **Notebook Controller**: Built `DnbController` to bridge VS Code's editor actions to the kernel client.
  - Implements sequential cell execution and updates cell statuses.
  - Streams standard output and standard error events in real-time.
  - Integrates exception and compiler error tracebacks using VS Code's native error UI format.

## [0.1.0] - 2026-06-24

### Added
- **Project Scaffolding**: Initialized standard VS Code extension with TypeScript compilation (`tsconfig.json`), npm scripts, build watch tasks, and workspace launch settings.
- **Notebook Serializer**: Implemented `DnbNotebookSerializer` to seamlessly serialize and deserialize Dart Notebooks (`.dnb`) files.
  - Correctly maps markdown and code cells to VS Code notebook formats.
  - Maps and preserves all 9 DNB output types (stdout, stderr, result, image, HTML, markdown, tables, JSON, error tracebacks) with zero data loss.
  - Implemented cell ID generation and metadata preservation (collapsed/editable states, etc.).
- **Branding Assets**: Created custom `dnb.svg`, `dnb-dark.svg`, and `dnb-light.svg` icons representing the Dart Notebook format.
- **File Association**: Configured `.dnb` file extension association with the new Dart Notebook editor interface.
