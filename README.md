# DartLab — VS Code Extension for Dart Notebooks

DartLab is the official notebook experience for the Dart programming language. It provides first-class support for opening, editing, saving, and executing Dart Notebook (`.dnb`) files natively inside VS Code—bringing a rich notebook environment to Dart developers similar to Jupyter for Python.

## Features

### 1. Native DNB Notebook Editor
- **File Association**: Automatically opens any `*.dnb` file in the native VS Code Notebook interface.
- **Dual Cell Types**: Full support for interactive Markdown documentation cells and executable Dart code cells.
- **Lossless Serialization**: High-fidelity translation of DNB specification-compliant JSON to VS Code `NotebookData` and back.

### 2. Isolate-based Execution & Kernel Control
- **Persistent Sessions**: Execution state persists across cell runs in a sandboxed Dart process.
- **Execution Toolbar**: Control execution directly with standard toolbar buttons:
  - `▶ Run Cell` & `▶ Run All`
  - `■ Interrupt Execution` (cancels running cells)
  - `↻ Restart Kernel` (resets state and execution counts)
  - `⏹ Shutdown Kernel` (clean process termination)
  - `🧹 Clear Outputs`
- **Execution Order**: Visual execution count badges tracking runtime state sequentially per notebook.

### 3. Sidebar Inspector Panel
- **Variable Explorer**: A real-time tree sidebar showing active variable names, types, values, and structures (e.g. lists, maps, primitives) with custom type icons.
- **Kernel Status Panel**: Live connection tracking indicating kernel health state (`IDLE`, `BUSY`, `OFFLINE`), active notebook target, and active kernel sessions.

### 4. Language Intelligence (Dart Analysis Server Integration)
- **Diagnostics**: Real-time lint and compilation errors displayed as inline cell code diagnostics.
- **Autocomplete (IntelliSense)**: High-speed completion suggestions for variables, methods, properties, and packages.
- **Hover Tooltips**: In-depth API documentation and parameter descriptions.
- **Go to Definition**: Navigate to declarations and definitions in workspace source files.
- **Rename Symbol**: Safely rename variables/symbols across cell document boundaries.

### 5. Custom Rich Output Renderers
- **Data Tables**: Renders map lists and structures in a clean, scrollable, interactive grid format.
- **Interactive Image Viewer**: Provides custom SVG, PNG, JPEG, GIF, and WebP viewer with interactive zoom/pan controls, background theme toggles (transparent grid, light, dark), and copy/download links.
- **Sandboxed HTML Viewer**: Safely renders HTML widget/CSS outputs inside isolated iframes with automatic vertical resizing and a toggle to view/copy the raw HTML source code.

---

## Extension Architecture

```text
dartlab-vscode/
├── resources/             # Branding icons (dnb.svg)
├── src/
│   ├── extension.ts       # Main activation and registration
│   ├── notebook/
│   │   ├── DnbSerializer.ts  # DNB JSON serialization / deserialization
│   │   └── DnbController.ts  # VS Code cell execution controller
│   ├── kernel/
│   │   ├── KernelClient.ts   # JSON-RPC protocol client
│   │   └── KernelProcess.ts  # Local Dart process launcher
│   ├── language/
│   │   ├── AnalysisServerClient.ts # LSP Dart Language Server wrapper
│   │   ├── VirtualDocManager.ts    # Cell virtualization mapper
│   │   ├── CompletionProvider.ts
│   │   ├── HoverProvider.ts
│   │   ├── DefinitionProvider.ts
│   │   └── RenameProvider.ts
│   ├── renderers/
│   │   ├── tableRenderer.ts  # Custom JSON table renderer
│   │   ├── imageRenderer.ts  # Custom zoomable image renderer
│   │   └── htmlRenderer.ts   # Custom sandboxed iframe renderer
│   └── test/
│       ├── runTest.ts        # Integration test runner launcher
│       └── suite/
│           ├── index.ts      # Mocha test runner index
│           ├── serializer.test.ts
│           └── kernel.test.ts
```

---

## Development & Testing

### Prerequisites
- [Node.js](https://nodejs.org/) (v16.0.0 or higher)
- [VS Code](https://code.visualstudio.com/)
- [Dart SDK](https://dart.dev/)

### Building the Extension
1. Install dependencies:
   ```bash
   npm install
   ```
2. Build the TypeScript source:
   ```bash
   npm run compile
   ```
3. Open the project folder in VS Code, and press `F5` to open the **Extension Development Host** to run and debug.

### Running Automated Test Suites
Run the automated test runner inside a headless VS Code test shell:
```bash
npm test
```
This executes tests covering the deserialization/serialization round-trip outputs and kernel JSON-RPC client communication events.

### Packaging
Build the production-ready `.vsix` extension package file for installation and marketplace publication:
```bash
npx @vscode/vsce package --allow-missing-repository
```
