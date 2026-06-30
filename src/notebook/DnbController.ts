import * as vscode from 'vscode';
import { KernelClient, KernelEvent } from '../kernel/KernelClient';
import { DnbNotebookSerializer } from './DnbSerializer';

export class DnbController implements vscode.Disposable {
  private readonly controller: vscode.NotebookController;
  private readonly client: KernelClient;
  private readonly clientEventDisposable: vscode.Disposable;
  private readonly commandDisposables: vscode.Disposable[] = [];
  
  // Track active execution per notebook session
  private readonly activeExecutions = new Map<string, vscode.NotebookCellExecution>();
  
  // Track execution counts per notebook session to ensure separate file increments
  private readonly executionCounts = new Map<string, number>();

  // Event emitters for status and variables updates
  private readonly onVariablesUpdatedEmitter = new vscode.EventEmitter<{ sessionId: string, variables: any[] }>();
  public readonly onVariablesUpdated = this.onVariablesUpdatedEmitter.event;

  private readonly onStatusChangedEmitter = new vscode.EventEmitter<{ sessionId: string, status: 'idle' | 'busy' | 'offline' }>();
  public readonly onStatusChanged = this.onStatusChangedEmitter.event;

  private readonly variablesCache = new Map<string, any[]>();
  private readonly sessionStatuses = new Map<string, 'idle' | 'busy' | 'offline'>();
  private readonly safeToRawSessionId = new Map<string, string>();

  constructor(kernelPath?: string) {
    this.client = new KernelClient(kernelPath);
    
    // Create the VS Code notebook controller
    this.controller = vscode.notebooks.createNotebookController(
      'dnb-notebook-controller',
      'dnb-notebook',
      'Dart Notebook Kernel'
    );

    this.controller.supportedLanguages = ['dart'];
    this.controller.supportsExecutionOrder = true;
    this.controller.executeHandler = this.executeAll.bind(this);
    
    // Handle interrupt requests from the UI
    this.controller.interruptHandler = (notebook) => {
      this.interruptKernel(notebook).catch((err) => {
        console.error(`Failed to interrupt notebook:`, err);
      });
    };

    // Listen to real-time events streamed from the kernel client
    this.clientEventDisposable = this.client.onEvent((event) => this.handleKernelEvent(event));

    // Register editor toolbar commands
    this.commandDisposables.push(
      vscode.commands.registerCommand('dartlab.restartKernel', (ctx) => this.restartKernel(ctx)),
      vscode.commands.registerCommand('dartlab.interruptKernel', (ctx) => this.interruptKernel(ctx)),
      vscode.commands.registerCommand('dartlab.shutdownKernel', (ctx) => this.shutdownKernel(ctx)),
      vscode.commands.registerCommand('dartlab.clearOutputs', (ctx) => this.clearOutputs(ctx))
    );
  }

  private async executeAll(
    cells: vscode.NotebookCell[],
    _notebook: vscode.NotebookDocument,
    _controller: vscode.NotebookController
  ): Promise<void> {
    for (const cell of cells) {
      await this.executeCell(cell);
    }
  }

  private async executeCell(cell: vscode.NotebookCell): Promise<void> {
    const sessionId = cell.notebook.uri.toString();
    const safeSessionId = this.getSafeSessionId(sessionId);
    this.safeToRawSessionId.set(safeSessionId, sessionId);

    const execution = this.controller.createNotebookCellExecution(cell);
    
    execution.start(Date.now());
    
    // Increment and assign execution count for this specific notebook
    const currentCount = (this.executionCounts.get(sessionId) || 0) + 1;
    this.executionCounts.set(sessionId, currentCount);
    execution.executionOrder = currentCount;
    
    // Clear outputs before starting new execution
    execution.clearOutput();
    
    // Track this execution so we can append real-time streams
    this.activeExecutions.set(sessionId, execution);

    try {
      this.client.start();
      this.setSessionStatus(sessionId, 'busy');
      
      const response = await this.client.execute(safeSessionId, cell.document.getText());
      
      // Cache variables and notify
      if (response.variables) {
        this.variablesCache.set(sessionId, response.variables);
        this.onVariablesUpdatedEmitter.fire({ sessionId, variables: response.variables });
      }
      
      // If there are errors returned in the payload, append them
      if (response.errors && response.errors.length > 0) {
        for (const err of response.errors) {
          execution.appendOutput(new vscode.NotebookCellOutput([
            vscode.NotebookCellOutputItem.json({
              name: err.name || 'Error',
              message: err.message || '',
              stack: err.stackTrace || ''
            }, 'application/x.notebook.error-traceback')
          ]));
        }
        execution.end(false, Date.now());
      } else {
        execution.end(response.success, Date.now());
      }
    } catch (err: any) {
      // Handle communication or unexpected errors
      execution.appendOutput(new vscode.NotebookCellOutput([
        vscode.NotebookCellOutputItem.json({
          name: 'ExecutionError',
          message: err.message || String(err),
          stack: err.stack || ''
        }, 'application/x.notebook.error-traceback')
      ]));
      execution.end(false, Date.now());
    } finally {
      this.activeExecutions.delete(sessionId);
      this.setSessionStatus(sessionId, 'idle');
    }
  }

  private handleKernelEvent(event: KernelEvent): void {
    const payload = event.payload;
    if (!payload) {
      return;
    }

    const rawSessionId = this.safeToRawSessionId.get(event.sessionId) || event.sessionId;

    if (event.event === 'status' && payload.state) {
      this.setSessionStatus(rawSessionId, payload.state as 'idle' | 'busy' | 'offline');
      return;
    }

    const execution = this.activeExecutions.get(rawSessionId);
    if (!execution) {
      return;
    }

    if (event.event === 'stdout' && payload.content) {
      const content = payload.content;
      const trimmedContent = content.trim();
      if (trimmedContent.startsWith('[DNB_OUTPUT]:')) {
        const jsonStr = trimmedContent.substring('[DNB_OUTPUT]:'.length);
        try {
          const dnbOut = JSON.parse(jsonStr);
          const vsCodeOut = DnbNotebookSerializer.mapDnbOutputToVsCode(dnbOut);
          if (vsCodeOut) {
            execution.appendOutput(vsCodeOut);
          }
          return; // Suppress raw text from standard output
        } catch (e) {
          console.error('Failed to parse rich DNB output:', e);
        }
      }
      execution.appendOutput(new vscode.NotebookCellOutput([
        vscode.NotebookCellOutputItem.stdout(content)
      ]));
    } else if (event.event === 'stderr' && payload.content) {
      execution.appendOutput(new vscode.NotebookCellOutput([
        vscode.NotebookCellOutputItem.stderr(payload.content)
      ]));
    }
  }

  // Helper to extract NotebookDocument context from commands
  private getNotebookDocument(context: any): vscode.NotebookDocument | undefined {
    if (context && context.notebookEditor) {
      return context.notebookEditor.notebook;
    }
    if (context instanceof vscode.Uri) {
      return vscode.workspace.notebookDocuments.find(doc => doc.uri.toString() === context.toString());
    }
    return vscode.window.activeNotebookEditor?.notebook;
  }

  private async restartKernel(context: any): Promise<void> {
    const notebook = this.getNotebookDocument(context);
    if (!notebook) {
      vscode.window.showWarningMessage('No active notebook to restart.');
      return;
    }

    const sessionId = notebook.uri.toString();
    const safeSessionId = this.getSafeSessionId(sessionId);
    try {
      vscode.window.showInformationMessage('Restarting Dart Kernel...');
      this.setSessionStatus(sessionId, 'offline');
      await this.client.restart(safeSessionId);
      this.executionCounts.set(sessionId, 0); // Reset execution count
      this.variablesCache.delete(sessionId);
      this.onVariablesUpdatedEmitter.fire({ sessionId, variables: [] });
      this.setSessionStatus(sessionId, 'idle');
      vscode.window.showInformationMessage('Dart Kernel restarted successfully.');
    } catch (err: any) {
      vscode.window.showErrorMessage(`Failed to restart kernel: ${err.message || err}`);
    }
  }

  private async interruptKernel(context: any): Promise<void> {
    const notebook = this.getNotebookDocument(context);
    if (!notebook) {
      return;
    }

    const sessionId = notebook.uri.toString();
    const safeSessionId = this.getSafeSessionId(sessionId);
    try {
      await this.client.interrupt(safeSessionId);
      
      // End active execution as failed/cancelled if present
      const execution = this.activeExecutions.get(sessionId);
      if (execution) {
        execution.end(false, Date.now());
        this.activeExecutions.delete(sessionId);
      }
      
      vscode.window.showInformationMessage('Cell execution interrupted.');
    } catch (err: any) {
      vscode.window.showErrorMessage(`Failed to interrupt: ${err.message || err}`);
    }
  }

  private async shutdownKernel(context: any): Promise<void> {
    const notebook = this.getNotebookDocument(context);
    if (!notebook) {
      return;
    }

    const sessionId = notebook.uri.toString();
    const safeSessionId = this.getSafeSessionId(sessionId);
    try {
      await this.client.shutdown(safeSessionId);
      this.executionCounts.set(sessionId, 0);
      this.variablesCache.delete(sessionId);
      this.onVariablesUpdatedEmitter.fire({ sessionId, variables: [] });
      this.setSessionStatus(sessionId, 'offline');
      
      const execution = this.activeExecutions.get(sessionId);
      if (execution) {
        execution.end(false, Date.now());
        this.activeExecutions.delete(sessionId);
      }
      
      vscode.window.showInformationMessage('Dart Kernel shut down.');
    } catch (err: any) {
      vscode.window.showErrorMessage(`Failed to shut down kernel: ${err.message || err}`);
    }
  }

  private async clearOutputs(context: any): Promise<void> {
    await vscode.commands.executeCommand('notebook.clearAllCellsOutputs');
  }

  public dispose(): void {
    this.clientEventDisposable.dispose();
    this.client.dispose();
    this.controller.dispose();
    this.activeExecutions.clear();
    this.executionCounts.clear();
    this.onVariablesUpdatedEmitter.dispose();
    this.onStatusChangedEmitter.dispose();
    this.variablesCache.clear();
    this.sessionStatuses.clear();
    this.safeToRawSessionId.clear();
    for (const d of this.commandDisposables) {
      d.dispose();
    }
    this.commandDisposables.length = 0;
  }

  private getSafeSessionId(uri: string): string {
    return uri.replace(/[^a-zA-Z0-9]/g, '_');
  }

  private setSessionStatus(sessionId: string, status: 'idle' | 'busy' | 'offline') {
    const current = this.sessionStatuses.get(sessionId) || 'offline';
    if (current !== status) {
      this.sessionStatuses.set(sessionId, status);
      this.onStatusChangedEmitter.fire({ sessionId, status });
    }
  }

  public getVariables(sessionId: string): any[] {
    return this.variablesCache.get(sessionId) || [];
  }

  public getStatus(sessionId: string): 'idle' | 'busy' | 'offline' {
    return this.sessionStatuses.get(sessionId) || 'offline';
  }

  public getActiveSessions(): string[] {
    return Array.from(this.sessionStatuses.keys());
  }
}
