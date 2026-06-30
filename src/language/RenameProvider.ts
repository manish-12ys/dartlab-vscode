import * as vscode from 'vscode';
import { AnalysisServerClient } from './AnalysisServerClient';
import { VirtualDocManager } from './VirtualDocManager';

export class RenameProvider implements vscode.RenameProvider {
  constructor(
    private readonly client: AnalysisServerClient,
    private readonly virtualDocManager: VirtualDocManager
  ) {}

  public async provideRenameEdits(
    document: vscode.TextDocument,
    position: vscode.Position,
    newName: string,
    token: vscode.CancellationToken
  ): Promise<vscode.WorkspaceEdit | null | undefined> {
    
    // 1. Locate notebook cell
    const cell = this.findCellForDocument(document);
    if (!cell) {
      return null;
    }

    // 2. Sync cell and translate position
    const { virtualUri, lineOffset } = this.virtualDocManager.syncCell(cell);
    const virtualLine = lineOffset + position.line;

    try {
      // 3. Query LSP server
      const response = await this.client.getRenameEdits(virtualUri, virtualLine, position.character, newName);
      if (!response) {
        return null;
      }

      const workspaceEdit = new vscode.WorkspaceEdit();

      // 4. Map changes back
      if (response.changes) {
        for (const [uriStr, edits] of Object.entries(response.changes)) {
          let targetUri = vscode.Uri.parse(uriStr);
          const mappedEdits: vscode.TextEdit[] = [];

          for (const edit of edits as any[]) {
            let startLine = edit.range.start.line;
            let endLine = edit.range.end.line;
            
            if (uriStr === virtualUri) {
              startLine -= lineOffset;
              endLine -= lineOffset;
              targetUri = cell.document.uri;
            }

            const range = new vscode.Range(
              new vscode.Position(startLine, edit.range.start.character),
              new vscode.Position(endLine, edit.range.end.character)
            );
            mappedEdits.push(new vscode.TextEdit(range, edit.newText));
          }

          workspaceEdit.set(targetUri, mappedEdits);
        }
      }

      if (response.documentChanges) {
        for (const change of response.documentChanges) {
          if (change.textDocument && change.edits) {
            const uriStr = change.textDocument.uri;
            let targetUri = vscode.Uri.parse(uriStr);
            const mappedEdits: vscode.TextEdit[] = [];

            for (const edit of change.edits) {
              let startLine = edit.range.start.line;
              let endLine = edit.range.end.line;
              
              if (uriStr === virtualUri) {
                startLine -= lineOffset;
                endLine -= lineOffset;
                targetUri = cell.document.uri;
              }

              const range = new vscode.Range(
                new vscode.Position(startLine, edit.range.start.character),
                new vscode.Position(endLine, edit.range.end.character)
              );
              mappedEdits.push(new vscode.TextEdit(range, edit.newText));
            }

            workspaceEdit.set(targetUri, mappedEdits);
          }
        }
      }

      return workspaceEdit;
    } catch (err) {
      console.error('Failed to provide rename edits:', err);
      return null;
    }
  }

  private findCellForDocument(document: vscode.TextDocument): vscode.NotebookCell | undefined {
    for (const nb of vscode.workspace.notebookDocuments) {
      if (nb.notebookType === 'dnb-notebook') {
        for (const cell of nb.getCells()) {
          if (cell.document.uri.toString() === document.uri.toString()) {
            return cell;
          }
        }
      }
    }
    return undefined;
  }
}
