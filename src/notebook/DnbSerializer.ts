import * as vscode from 'vscode';
import { TextDecoder, TextEncoder } from 'util';

export class DnbNotebookSerializer implements vscode.NotebookSerializer {
  async deserializeNotebook(content: Uint8Array, token: vscode.CancellationToken): Promise<vscode.NotebookData> {
    const contents = new TextDecoder('utf-8').decode(content);
    if (!contents.trim()) {
      return new vscode.NotebookData([]);
    }

    try {
      const dnb = JSON.parse(contents);
      const cells = (dnb.cells || []).map((cell: any) => {
        const kind = cell.type === 'markdown' 
          ? vscode.NotebookCellKind.Markup 
          : vscode.NotebookCellKind.Code;
          
        const sourceValue = Array.isArray(cell.source) ? cell.source.join('\n') : (cell.source || '');
        const cellData = new vscode.NotebookCellData(
          kind, 
          sourceValue, 
          cell.type === 'markdown' ? 'markdown' : 'dart'
        );
        
        // Preserve cell ID and all metadata fields
        cellData.metadata = { 
          id: cell.id || this.generateCellId(),
          collapsed: cell.metadata?.collapsed ?? false,
          editable: cell.metadata?.editable ?? true,
          hidden: cell.metadata?.hidden ?? false,
          custom: cell.metadata?.custom ?? {}
        };
        
        // Map outputs for code cells
        if (cell.outputs && cell.type === 'code') {
          cellData.outputs = cell.outputs
            .map((out: any) => DnbNotebookSerializer.mapDnbOutputToVsCode(out))
            .filter((out: any) => out !== null);
        }
        
        // Set execution count
        if (cell.type === 'code' && typeof cell.executionCount === 'number') {
          cellData.executionSummary = {
            executionOrder: cell.executionCount
          };
        }
        
        return cellData;
      });

      const notebookData = new vscode.NotebookData(cells);
      notebookData.metadata = {
        specVersion: dnb.specVersion || '1.0.0',
        metadata: dnb.metadata || {},
        kernel: dnb.kernel || {
          name: 'dart',
          displayName: 'Dart'
        },
        attachments: dnb.attachments || []
      };
      return notebookData;
    } catch (e) {
      throw new Error(`Failed to parse DNB file: ${e}`);
    }
  }

  async serializeNotebook(data: vscode.NotebookData, token: vscode.CancellationToken): Promise<Uint8Array> {
    const cells = data.cells.map((cell) => {
      const dnbCell: any = {
        id: cell.metadata?.id || this.generateCellId(),
        type: cell.kind === vscode.NotebookCellKind.Markup ? 'markdown' : 'code',
        source: cell.value,
        metadata: {
          collapsed: cell.metadata?.collapsed ?? false,
          editable: cell.metadata?.editable ?? true,
          hidden: cell.metadata?.hidden ?? false,
          custom: cell.metadata?.custom ?? {}
        }
      };

      if (cell.kind === vscode.NotebookCellKind.Code) {
        dnbCell.executionCount = cell.executionSummary?.executionOrder ?? null;
        dnbCell.outputs = (cell.outputs || [])
          .map((out) => DnbNotebookSerializer.mapVsCodeOutputToDnb(out))
          .filter((out) => out !== null);
      }

      return dnbCell;
    });

    const dnbFormat = {
      specVersion: data.metadata?.specVersion || '1.0.0',
      metadata: data.metadata?.metadata || {},
      kernel: data.metadata?.kernel || {
        name: 'dart',
        displayName: 'Dart'
      },
      cells: cells,
      attachments: data.metadata?.attachments || []
    };

    return new TextEncoder().encode(JSON.stringify(dnbFormat, null, 2));
  }

  public static mapDnbOutputToVsCode(out: any): vscode.NotebookCellOutput | null {
    if (!out || !out.type) {
      return null;
    }

    let item: vscode.NotebookCellOutputItem;
    
    switch (out.type) {
      case 'stdout':
        item = vscode.NotebookCellOutputItem.stdout(out.content || '');
        break;
      case 'stderr':
        item = vscode.NotebookCellOutputItem.stderr(out.content || '');
        break;
      case 'result': {
        const val = out.value;
        if (typeof val === 'string') {
          item = vscode.NotebookCellOutputItem.text(val, 'text/plain');
        } else {
          item = vscode.NotebookCellOutputItem.json(val, 'application/json');
        }
        break;
      }
      case 'image': {
        try {
          const dataBytes = Uint8Array.from(Buffer.from(out.data || '', 'base64'));
          item = new vscode.NotebookCellOutputItem(dataBytes, out.mimeType || 'image/png');
        } catch (e) {
          item = vscode.NotebookCellOutputItem.text(`[Invalid Image Data]: ${e}`, 'text/plain');
        }
        break;
      }
      case 'html':
        item = vscode.NotebookCellOutputItem.text(out.content || '', 'text/html');
        break;
      case 'markdown':
        item = vscode.NotebookCellOutputItem.text(out.content || '', 'text/markdown');
        break;
      case 'json':
        item = vscode.NotebookCellOutputItem.json(out.data, 'application/json');
        break;
      case 'table':
        item = vscode.NotebookCellOutputItem.json(out, 'application/vnd.code.notebook.table');
        break;
      case 'error':
        item = vscode.NotebookCellOutputItem.json({
          name: out.name || 'Error',
          message: out.message || '',
          stack: out.stackTrace || ''
        }, 'application/vnd.code.notebook.error');
        break;
      default:
        // Graceful degradation
        item = vscode.NotebookCellOutputItem.text(JSON.stringify(out), 'text/plain');
        break;
    }
    
    // Wrap in a NotebookCellOutput and attach the original DNB output for roundtrip preservation
    return new vscode.NotebookCellOutput([item], { dnbOutput: out });
  }

  public static mapVsCodeOutputToDnb(out: vscode.NotebookCellOutput): any {
    // Roundtrip preservation: if metadata contains the original DNB output, reuse it
    if (out.metadata && out.metadata.dnbOutput) {
      return out.metadata.dnbOutput;
    }
    
    if (!out.items || out.items.length === 0) {
      return null;
    }
    
    const primaryItem = out.items[0];
    const mime = primaryItem.mime;
    const decoder = new TextDecoder('utf-8');
    
    if (mime === 'application/vnd.code.notebook.stdout' || mime === 'application/x.notebook.stdout') {
      return {
        type: 'stdout',
        content: decoder.decode(primaryItem.data)
      };
    }
    
    if (mime === 'application/vnd.code.notebook.stderr' || mime === 'application/x.notebook.stderr') {
      return {
        type: 'stderr',
        content: decoder.decode(primaryItem.data)
      };
    }
    
    if (mime === 'text/plain') {
      return {
        type: 'result',
        value: decoder.decode(primaryItem.data)
      };
    }
    
    if (mime === 'application/json') {
      try {
        const parsed = JSON.parse(decoder.decode(primaryItem.data));
        return {
          type: 'result',
          value: parsed
        };
      } catch {
        return {
          type: 'result',
          value: decoder.decode(primaryItem.data)
        };
      }
    }
    
    if (['image/png', 'image/jpeg', 'image/gif', 'image/svg+xml', 'image/webp'].includes(mime)) {
      return {
        type: 'image',
        mimeType: mime,
        data: Buffer.from(primaryItem.data).toString('base64')
      };
    }
    
    if (mime === 'text/html') {
      return {
        type: 'html',
        content: decoder.decode(primaryItem.data)
      };
    }
    
    if (mime === 'text/markdown') {
      return {
        type: 'markdown',
        content: decoder.decode(primaryItem.data)
      };
    }
    
    if (mime === 'application/vnd.code.notebook.table') {
      try {
        const parsed = JSON.parse(decoder.decode(primaryItem.data));
        return {
          type: 'table',
          columns: parsed.columns || [],
          rows: parsed.rows || []
        };
      } catch {
        return null;
      }
    }
    
    if (mime === 'application/vnd.code.notebook.error' || mime === 'application/x.notebook.error-traceback') {
      try {
        const parsed = JSON.parse(decoder.decode(primaryItem.data));
        return {
          type: 'error',
          name: parsed.name || 'Error',
          message: parsed.message || '',
          stackTrace: parsed.stack || ''
        };
      } catch {
        return {
          type: 'error',
          name: 'Error',
          message: decoder.decode(primaryItem.data),
          stackTrace: ''
        };
      }
    }
    
    // Default fallback
    return {
      type: 'result',
      value: decoder.decode(primaryItem.data)
    };
  }

  private generateCellId(): string {
    return 'cell_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now().toString(36);
  }
}
