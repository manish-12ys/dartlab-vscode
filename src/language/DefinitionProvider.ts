import * as vscode from 'vscode';
import { AnalysisServerClient } from './AnalysisServerClient';
import { VirtualDocManager } from './VirtualDocManager';

export class DefinitionProvider implements vscode.DefinitionProvider {
  constructor(
    private readonly client: AnalysisServerClient,
    private readonly virtualDocManager: VirtualDocManager
  ) {}

  public async provideDefinition(
    document: vscode.TextDocument,
    position: vscode.Position,
    token: vscode.CancellationToken
  ): Promise<vscode.Definition | vscode.LocationLink[] | null | undefined> {
    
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
      const response = await this.client.getDefinition(virtualUri, virtualLine, position.character);
      if (!response) {
        return null;
      }

      const locations = Array.isArray(response) ? response : [response];
      const mappedLocations: vscode.Location[] = [];

      for (const loc of locations) {
        if (!loc.uri) {
          continue;
        }

        let targetUri = vscode.Uri.parse(loc.uri);
        let targetRange = new vscode.Range(
          new vscode.Position(loc.range.start.line, loc.range.start.character),
          new vscode.Position(loc.range.end.line, loc.range.end.character)
        );

        // 4. Map coordinates back if pointing to the virtual cell file
        if (loc.uri === virtualUri) {
          const startLine = loc.range.start.line - lineOffset;
          const endLine = loc.range.end.line - lineOffset;
          const cellLinesCount = cell.document.lineCount;

          if (startLine >= 0 && startLine < cellLinesCount) {
            // Target is located inside the active cell
            targetUri = cell.document.uri;
            targetRange = new vscode.Range(
              new vscode.Position(startLine, loc.range.start.character),
              new vscode.Position(endLine >= 0 ? endLine : startLine, loc.range.end.character)
            );
          }
          // Otherwise keep the targetUri as the virtual file path (allows browsing full session file)
        }

        mappedLocations.push(new vscode.Location(targetUri, targetRange));
      }

      return mappedLocations;
    } catch (err) {
      console.error('Failed to provide symbol definitions:', err);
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
