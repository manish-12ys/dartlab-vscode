import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { AnalysisServerClient } from './AnalysisServerClient';

export class VirtualDocManager implements vscode.Disposable {
  private readonly documentVersions = new Map<string, number>();
  private readonly documentOpened = new Set<string>();
  private readonly sessionActiveCell = new Map<string, vscode.NotebookCell>();
  private readonly documentLineOffsets = new Map<string, number>();
  private readonly diagnosticCollection: vscode.DiagnosticCollection;
  private readonly disposables: vscode.Disposable[] = [];

  constructor(
    private readonly client: AnalysisServerClient,
    private readonly workspaceRoot: string
  ) {
    this.diagnosticCollection = vscode.languages.createDiagnosticCollection('dartlab-language');
    this.disposables.push(this.diagnosticCollection);

    // Listen to diagnostics published from language server
    this.disposables.push(
      client.onDiagnostics((event) => this.handlePublishDiagnostics(event))
    );
  }

  public getSafeSessionId(uri: string): string {
    return uri.replace(/[^a-zA-Z0-9]/g, '_');
  }

  /**
   * Virtualizes a notebook cell's content into a standalone Dart file,
   * writes it to disk, and updates the LSP Analysis Server.
   * Returns the virtual document's file URI, mapped line offset, and safe session ID.
   */
  public syncCell(cell: vscode.NotebookCell): { virtualUri: string; lineOffset: number; safeSessionId: string } {
    const notebookUri = cell.notebook.uri.toString();
    const safeSessionId = this.getSafeSessionId(notebookUri);

    // 1. Locate session template file and analysis target file
    const sessionFilePath = path.join(this.workspaceRoot, '.dartlab_kernel', 'sessions', `session_${safeSessionId}.dart`);
    const analysisFilePath = path.join(this.workspaceRoot, 'dartlab_analysis', `analysis_${safeSessionId}.dart`);

    // 2. Read template base from executed cells or use default template
    let baseContent = '';
    if (fs.existsSync(sessionFilePath)) {
      baseContent = fs.readFileSync(sessionFilePath, 'utf8');
    } else {
      baseContent = DEFAULT_TEMPLATE;
    }

    // 3. Replace body of _executeCell() async { ... } with active cell code
    const lines = baseContent.split('\n');
    const execIndex = lines.findIndex(line => line.trim().startsWith('dynamic _executeCell() async {'));
    
    let virtualContent = '';
    let lineOffset = 0;

    const cellCode = cell.document.getText();

    if (execIndex !== -1) {
      const header = lines.slice(0, execIndex + 1).join('\n');
      virtualContent = `${header}\n${cellCode}\n}`;
      lineOffset = execIndex + 1; // 0-indexed line index of cell's first line in the virtual file
    } else {
      // Fallback fallback if template was tampered with
      virtualContent = `${DEFAULT_TEMPLATE.replace('// code', cellCode)}`;
      const fallbackLines = DEFAULT_TEMPLATE.split('\n');
      const fallbackExecIndex = fallbackLines.findIndex(line => line.trim().startsWith('dynamic _executeCell() async {'));
      lineOffset = fallbackExecIndex !== -1 ? fallbackExecIndex + 1 : 0;
    }

    // 4. Save analysis file to disk
    const analysisDir = path.dirname(analysisFilePath);
    if (!fs.existsSync(analysisDir)) {
      fs.mkdirSync(analysisDir, { recursive: true });
    }
    fs.writeFileSync(analysisFilePath, virtualContent, 'utf8');

    const virtualUri = vscode.Uri.file(analysisFilePath).toString();
    this.sessionActiveCell.set(safeSessionId, cell);
    this.documentLineOffsets.set(virtualUri, lineOffset);

    // 5. Update LSP Analysis Server with new virtual contents
    const nextVer = (this.documentVersions.get(virtualUri) || 0) + 1;
    this.documentVersions.set(virtualUri, nextVer);

    if (this.documentOpened.has(virtualUri)) {
      this.client.changeDocument(virtualUri, virtualContent, nextVer);
    } else {
      this.client.openDocument(virtualUri, virtualContent);
      this.documentOpened.add(virtualUri);
    }

    return { virtualUri, lineOffset, safeSessionId };
  }

  private handlePublishDiagnostics(event: { uri: string; diagnostics: any[] }): void {
    const lineOffset = this.documentLineOffsets.get(event.uri);
    if (lineOffset === undefined) {
      return;
    }

    // Recover the safe session ID from the analysis file URI
    const parsedUri = vscode.Uri.parse(event.uri);
    const fileName = path.basename(parsedUri.fsPath);
    const safeSessionId = fileName.replace('analysis_', '').replace('.dart', '');
    const activeCell = this.sessionActiveCell.get(safeSessionId);
    if (!activeCell) {
      return;
    }

    const cellLinesCount = activeCell.document.lineCount;
    const translatedDiagnostics: vscode.Diagnostic[] = [];

    for (const d of event.diagnostics) {
      // Diagnostic position is 0-indexed line numbers
      const startLine = d.range.start.line - lineOffset;
      const endLine = d.range.end.line - lineOffset;

      // Filter: only show diagnostics that lie strictly inside the active cell block
      if (startLine >= 0 && startLine < cellLinesCount) {
        const mappedRange = new vscode.Range(
          new vscode.Position(startLine, d.range.start.character),
          new vscode.Position(endLine >= 0 ? endLine : startLine, d.range.end.character)
        );

        let severity = vscode.DiagnosticSeverity.Error;
        if (d.severity === 2) {
          severity = vscode.DiagnosticSeverity.Warning;
        } else if (d.severity === 3) {
          severity = vscode.DiagnosticSeverity.Information;
        } else if (d.severity === 4) {
          severity = vscode.DiagnosticSeverity.Hint;
        }

        const diag = new vscode.Diagnostic(mappedRange, d.message, severity);
        diag.code = d.code;
        diag.source = 'dartlab';
        translatedDiagnostics.push(diag);
      }
    }

    // Display the diagnostics inside the cell document
    this.diagnosticCollection.set(activeCell.document.uri, translatedDiagnostics);
  }

  public clearDiagnosticsForNotebook(notebook: vscode.NotebookDocument): void {
    for (const cell of notebook.getCells()) {
      this.diagnosticCollection.delete(cell.document.uri);
    }
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.documentVersions.clear();
    this.documentOpened.clear();
    this.sessionActiveCell.clear();
    this.documentLineOffsets.clear();
  }
}

const DEFAULT_TEMPLATE = `import 'dart:async';
import 'dart:io';

dynamic _lastResult;
dynamic _lastError;
dynamic _lastStackTrace;
bool _cellCompleted = false;

dynamic _executeCellWrapper() {
  _lastResult = null;
  _lastError = null;
  _lastStackTrace = null;
  _cellCompleted = false;
  try {
    final res = _executeCell();
    if (res is Future) {
      res.then((val) {
        _lastResult = val;
        _cellCompleted = true;
      }).catchError((err, stack) {
        _lastError = err;
        _lastStackTrace = stack;
        _cellCompleted = true;
      });
      return res;
    } else {
      _lastResult = res;
      _cellCompleted = true;
      return res;
    }
  } catch (e, s) {
    _lastError = e;
    _lastStackTrace = s;
    _cellCompleted = true;
    rethrow;
  }
}

void main() async {
  print("RUNNER_READY");
  final completer = Completer<void>();
  stdin.listen(
    (data) {},
    onDone: () => completer.complete(),
  );
  await completer.future;
}

dynamic _executeCell() async {
// code
}
`;
