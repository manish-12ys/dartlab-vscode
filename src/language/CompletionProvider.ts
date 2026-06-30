import * as vscode from 'vscode';
import { AnalysisServerClient } from './AnalysisServerClient';
import { VirtualDocManager } from './VirtualDocManager';

export class CompletionProvider implements vscode.CompletionItemProvider {
  constructor(
    private readonly client: AnalysisServerClient,
    private readonly virtualDocManager: VirtualDocManager
  ) {}

  public async provideCompletionItems(
    document: vscode.TextDocument,
    position: vscode.Position,
    token: vscode.CancellationToken,
    context: vscode.CompletionContext
  ): Promise<vscode.CompletionItem[] | vscode.CompletionList | null | undefined> {
    
    // 1. Locate the notebook cell corresponding to the cell document
    const cell = this.findCellForDocument(document);
    if (!cell) {
      return null;
    }

    // 2. Synchronize virtual document state on disk & server
    const { virtualUri, lineOffset } = this.virtualDocManager.syncCell(cell);
    const virtualLine = lineOffset + position.line;

    try {
      // 3. Query the LSP language server for autocomplete options
      const response = await this.client.getCompletions(virtualUri, virtualLine, position.character);
      if (!response) {
        return null;
      }

      const items = Array.isArray(response) ? response : (response.items || []);

      // 4. Map LSP completion items back to VS Code completion items
      const completionItems = items.map((item: any) => {
        let kind = vscode.CompletionItemKind.Variable;
        if (item.kind !== undefined) {
          kind = item.kind;
        }

        const vscodeItem = new vscode.CompletionItem(item.label, kind);
        vscodeItem.detail = item.detail;
        
        if (item.documentation) {
          if (typeof item.documentation === 'string') {
            vscodeItem.documentation = item.documentation;
          } else if (item.documentation.value) {
            vscodeItem.documentation = new vscode.MarkdownString(item.documentation.value);
          }
        }

        vscodeItem.insertText = item.insertText || item.label;
        vscodeItem.sortText = item.sortText;
        vscodeItem.filterText = item.filterText;

        return vscodeItem;
      });

      return completionItems;
    } catch (err) {
      console.error('Failed to provide autocomplete items:', err);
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
