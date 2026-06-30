import * as vscode from 'vscode';
import { AnalysisServerClient } from './AnalysisServerClient';
import { VirtualDocManager } from './VirtualDocManager';

export class HoverProvider implements vscode.HoverProvider {
  constructor(
    private readonly client: AnalysisServerClient,
    private readonly virtualDocManager: VirtualDocManager
  ) {}

  public async provideHover(
    document: vscode.TextDocument,
    position: vscode.Position,
    token: vscode.CancellationToken
  ): Promise<vscode.Hover | null | undefined> {
    
    // 1. Locate the notebook cell corresponding to the document
    const cell = this.findCellForDocument(document);
    if (!cell) {
      return null;
    }

    // 2. Synchronize cell virtualization state
    const { virtualUri, lineOffset } = this.virtualDocManager.syncCell(cell);
    const virtualLine = lineOffset + position.line;

    try {
      // 3. Query the LSP language server for hover information
      const response = await this.client.getHover(virtualUri, virtualLine, position.character);
      if (!response || !response.contents) {
        return null;
      }

      // 4. Parse LSP Hover content and convert to Markdown strings
      const rawContents = Array.isArray(response.contents) ? response.contents : [response.contents];
      const hoverMarkdownContents = rawContents
        .map((c: any) => {
          if (typeof c === 'string') {
            return new vscode.MarkdownString(c);
          } else if (c && c.value) {
            return new vscode.MarkdownString(c.value);
          }
          return null;
        })
        .filter((c: vscode.MarkdownString | null): c is vscode.MarkdownString => c !== null);

      if (hoverMarkdownContents.length === 0) {
        return null;
      }

      // Map hover range back to local cell coordinates if returned in LSP response
      let hoverRange: vscode.Range | undefined;
      if (response.range) {
        const startLine = response.range.start.line - lineOffset;
        const endLine = response.range.end.line - lineOffset;
        if (startLine >= 0 && endLine >= 0) {
          hoverRange = new vscode.Range(
            new vscode.Position(startLine, response.range.start.character),
            new vscode.Position(endLine, response.range.end.character)
          );
        }
      }

      return new vscode.Hover(hoverMarkdownContents, hoverRange);
    } catch (err) {
      console.error('Failed to provide hover documentation:', err);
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
