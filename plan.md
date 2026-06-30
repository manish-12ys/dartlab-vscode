# DartLab VS Code Extension — Complete Product & Engineering Plan

## Project Overview

Build a production-grade VS Code extension that provides first-class support for Dart Notebook (`.dnb`) files.

The extension should make `.dnb` notebooks feel as native as:

* Jupyter Notebooks (.ipynb)
* VS Code Notebooks
* Kotlin Notebooks
* .NET Interactive Notebooks

The extension will integrate with:

* DNB Specification (already built)
* Dart Kernel (already built)
* DartLab Desktop (already built)
* Dart Analysis Server

---

# Objectives

## Notebook Support

* Open DNB notebooks
* Create DNB notebooks
* Save DNB notebooks
* Edit DNB notebooks
* Support notebook metadata
* Support cell metadata
* Support markdown cells
* Support Dart code cells

## Execution

* Run cell
* Run selected cells
* Run all cells
* Interrupt execution
* Restart kernel
* Shutdown kernel
* Execution count tracking
* Execution status tracking

## Developer Experience

* Syntax highlighting
* IntelliSense
* Autocomplete
* Hover documentation
* Diagnostics
* Go to definition
* Rename symbol
* Quick fixes

## Inspection Tools

* Variable explorer
* Notebook outline
* Kernel status panel
* Execution history

## Outputs

* Text output
* Error output
* Rich output
* Images
* Tables
* HTML output
* Markdown output

---

# High-Level Architecture

VS Code UI
↓
Notebook Controller
↓
Notebook Provider
↓
Kernel Client
↓
Dart Kernel
↓
Execution Engine
↓
Output Renderer

Additional Services:

Dart Analysis Server
↓
Language Intelligence Layer

Kernel
↓
Variable Service
↓
Variable Explorer

---

# Repository Structure

dartlab-vscode/

src/

extension.ts

notebook/

DnbSerializer.ts
NotebookProvider.ts
DnbController.ts
DnbExecution.ts
CellFactory.ts

kernel/

KernelClient.ts
KernelProcess.ts
KernelProtocol.ts
KernelEvents.ts
ExecutionQueue.ts

renderers/

OutputRenderer.ts
TextRenderer.ts
ErrorRenderer.ts
TableRenderer.ts
ImageRenderer.ts
HtmlRenderer.ts

variables/

VariableProvider.ts
VariableTreeItem.ts
VariableModel.ts
VariableView.ts

language/

CompletionProvider.ts
HoverProvider.ts
DiagnosticProvider.ts
DefinitionProvider.ts
RenameProvider.ts

commands/

RunCellCommand.ts
RunAllCommand.ts
RestartKernelCommand.ts
InterruptCommand.ts
ShutdownCommand.ts
ClearOutputsCommand.ts

protocol/

requests.ts
responses.ts
models.ts

syntaxes/

dart-notebook.tmLanguage.json

resources/

dnb.svg
dnb-dark.svg
dnb-light.svg

media/

README.md

package.json

tsconfig.json

---

# Core Modules

## DNB Serializer

Purpose:

Convert:

DNB JSON
↔
VS Code NotebookData

Responsibilities:

* Load notebook
* Save notebook
* Restore outputs
* Restore metadata
* Preserve execution counts
* Handle schema migrations

Methods:

deserializeNotebook()

serializeNotebook()

---

## Notebook Controller

Purpose:

Control notebook execution.

Uses:

vscode.NotebookController

Responsibilities:

* Run cell
* Run all cells
* Restart kernel
* Interrupt kernel
* Update outputs
* Update execution states

---

## Notebook Provider

Purpose:

Register DNB notebooks with VS Code.

Responsibilities:

* Associate *.dnb files
* Create notebook editor
* Manage notebook lifecycle

---

# Kernel Integration

## Kernel Client

Purpose:

Communication bridge between VS Code and Dart Kernel.

Responsibilities:

* Start kernel
* Execute code
* Receive outputs
* Receive errors
* Request variables
* Restart kernel
* Shutdown kernel

Public API:

execute(code)

runAll(cells)

variables()

restart()

interrupt()

shutdown()

---

## Kernel Process

Purpose:

Launch local Dart kernel.

Uses:

child_process.spawn()

Launch command:

dartlab-kernel

or

dart run kernel

Responsibilities:

* Start process
* Monitor health
* Restart on crash
* Manage lifecycle

---

# Communication Protocol

Transport:

stdin/stdout JSON-RPC

---

Execute Request

{
"id":1,
"type":"execute",
"code":"var x = 10;"
}

---

Execute Response

{
"id":1,
"success":true,
"outputs":[
{
"type":"text",
"value":"Done"
}
],
"errors":[],
"executionTime":120
}

---

Variables Request

{
"type":"variables"
}

---

Variables Response

{
"variables":[
{
"name":"x",
"type":"int",
"value":"10"
}
]
}

---

Restart Request

{
"type":"restart"
}

---

Interrupt Request

{
"type":"interrupt"
}

---

# Execution Workflow

Run Cell

User clicks Run
↓
Notebook Controller
↓
Kernel Client
↓
Kernel Execute
↓
Kernel Response
↓
Output Renderer
↓
Notebook Output

---

Run All Cells

Notebook
↓
Execution Queue
↓
Sequential Execution
↓
Outputs Updated

---

Restart Kernel

User Clicks Restart
↓
Kernel Shutdown
↓
New Kernel Process
↓
State Cleared
↓
Notebook Updated

---

# Output Rendering

## Text Output

print("Hello")

Displays:

Hello

---

## Error Output

print(a)

Displays:

Undefined variable a

Stack trace

---

## Markdown Output

Rendered as notebook markdown.

---

## Table Output

Supports:

* Data tables
* Lists
* Maps
* JSON structures

Rendered as interactive table view.

---

## Image Output

Supports:

* PNG
* JPG
* SVG
* WebP

---

## HTML Output

Rendered inside webview.

---

# Variable Explorer

## Sidebar View

Variables

x = 10

user = User()

products = List(50)

config = Map

---

Uses:

TreeDataProvider

TreeItem

---

Refresh Flow

Cell executes
↓
Kernel state changes
↓
Request variables
↓
Refresh tree

---

# Dart Language Intelligence

Integrate with Dart Analysis Server.

Do not implement a custom parser.

---

Features

Autocomplete

Hover Information

Diagnostics

Go To Definition

Rename Symbol

Code Actions

Quick Fixes

---

Language Components

CompletionProvider

HoverProvider

DiagnosticProvider

DefinitionProvider

RenameProvider

---

# DNB File Association

Goal:

When the extension is installed:

example.dnb

is recognized automatically.

---

Language Registration

Register:

.dnb

Language ID:

dart-notebook

Aliases:

Dart Notebook

DNB

---

# DNB Notebook Branding

Goal:

Make DNB appear as a first-class Dart file type.

---

DNB Icon Assets

resources/

dnb.svg

dnb-dark.svg

dnb-light.svg

---

Icon Design

Use:

Dart Logo
+
Notebook Symbol

Visual Meaning:

DNB = Dart Notebook

---

Explorer Integration

main.dart → Dart Icon

pubspec.yaml → YAML Icon

analysis_options.yaml → YAML Icon

example.dnb → Dart Notebook Icon

---

Notebook Editor Registration

Display Name:

Dart Notebook

Open With:

Dart Notebook Editor

---

# VS Code APIs Used

Notebook APIs

NotebookSerializer

NotebookController

NotebookCellExecution

NotebookCellOutput

NotebookData

NotebookDocument

---

Language APIs

CompletionItemProvider

HoverProvider

DefinitionProvider

RenameProvider

DiagnosticCollection

---

Tree APIs

TreeDataProvider

TreeItem

---

Commands APIs

registerCommand()

---

Workspace APIs

WorkspaceEdit

TextDocument

FileSystemWatcher

---

Webview APIs

WebviewPanel

WebviewViewProvider

---

# Commands

dartlab.runCell

dartlab.runAll

dartlab.restartKernel

dartlab.interruptKernel

dartlab.shutdownKernel

dartlab.clearOutputs

dartlab.openVariables

dartlab.openOutline

---

# UI Layout

Notebook Toolbar

▶ Run Cell

▶ Run All

■ Interrupt

↻ Restart

⏹ Shutdown

🧹 Clear Outputs

📦 Variables

---

Side Panels

Explorer

Variables

Notebook Outline

Kernel Status

Execution History

---

# Testing Strategy

Unit Tests

Serializer Tests

Kernel Protocol Tests

Variable Explorer Tests

Output Renderer Tests

---

Integration Tests

Notebook Loading

Kernel Communication

Execution Lifecycle

Restart Logic

---

End-to-End Tests

Open Notebook

Run Cell

Run All

Variable Refresh

Output Rendering

---

# Release Roadmap

Sprint 1

* DNB Registration
* Open Notebook
* Save Notebook
* Markdown Cells
* Code Cells
* DNB Icon

Sprint 2

* Kernel Connection
* Run Cell
* Outputs
* Error Rendering

Sprint 3

* Run All
* Interrupt
* Restart Kernel
* Execution Count

Sprint 4

* Variable Explorer
* Sidebar Views
* Kernel Status

Sprint 5

* Autocomplete
* Hover
* Diagnostics
* Definitions

Sprint 6

* Tables
* Images
* HTML Outputs
* Rich Rendering

Sprint 7

* Testing
* Documentation
* Marketplace Packaging
* Version 1.0 Release

---

# DartLab Ecosystem After Completion

DartLab

├── dnb-spec ✅

├── dart-kernel ✅

├── dartlab-desktop ✅

├── dartlab-vscode 🚧

├── dartlab-cli (future)

└── dartlab-ai (optional)

---

# Version 1.0 Success Criteria

✅ Open and save .dnb notebooks

✅ Markdown and Dart code cells

✅ Persistent kernel execution

✅ Run cell

✅ Run all cells

✅ Restart kernel

✅ Interrupt execution

✅ Variable explorer

✅ Syntax highlighting

✅ Autocomplete

✅ Hover documentation

✅ Diagnostics

✅ Rich outputs

✅ Custom DNB file icon

✅ Dart Notebook editor registration

✅ VS Code Marketplace release

The result should be the official notebook experience for the Dart ecosystem, comparable to what Jupyter provides for Python.
