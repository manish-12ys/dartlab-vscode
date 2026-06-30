import * as vscode from 'vscode';
import { DnbNotebookSerializer } from './notebook/DnbSerializer';
import { DnbController } from './notebook/DnbController';
import { VariableProvider } from './variables/VariableProvider';
import { KernelStatusProvider } from './status/KernelStatusProvider';
import { AnalysisServerClient } from './language/AnalysisServerClient';
import { VirtualDocManager } from './language/VirtualDocManager';
import { CompletionProvider } from './language/CompletionProvider';
import { HoverProvider } from './language/HoverProvider';
import { DefinitionProvider } from './language/DefinitionProvider';
import { RenameProvider } from './language/RenameProvider';

export function activate(context: vscode.ExtensionContext) {
  console.log('DartLab VS Code Extension is now active!');

  // Register the DNB Notebook Serializer
  context.subscriptions.push(
    vscode.workspace.registerNotebookSerializer(
      'dnb-notebook', 
      new DnbNotebookSerializer(), 
      {
        transientOutputs: false,
        transientCellMetadata: {
          inputCollapsed: true,
          outputCollapsed: true
        }
      }
    )
  );

  // Register the DNB Execution Controller
  const controller = new DnbController();
  context.subscriptions.push(controller);

  // Register Variable Explorer View
  const variableProvider = new VariableProvider(controller);
  context.subscriptions.push(
    vscode.window.registerTreeDataProvider('dartlab-variables', variableProvider)
  );

  // Register Kernel Status View
  const kernelStatusProvider = new KernelStatusProvider(controller);
  context.subscriptions.push(
    vscode.window.registerTreeDataProvider('dartlab-kernel-status', kernelStatusProvider)
  );

  // Register Refresh Variables Command
  context.subscriptions.push(
    vscode.commands.registerCommand('dartlab.refreshVariables', () => {
      variableProvider.refresh();
      kernelStatusProvider.refresh();
    })
  );

  // Initialize and register Dart Language Server LSP Client
  const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || '.';
  const lspClient = new AnalysisServerClient();
  lspClient.start(workspaceRoot).catch((err) => {
    console.error("Failed to start Dart Analysis Server LSP:", err);
  });
  context.subscriptions.push(lspClient);

  // Initialize Virtual Document Manager
  const virtualDocManager = new VirtualDocManager(lspClient, workspaceRoot);
  context.subscriptions.push(virtualDocManager);

  // Register Cell Language Providers
  const documentSelector = { language: 'dart', notebookType: 'dnb-notebook' };

  context.subscriptions.push(
    vscode.languages.registerCompletionItemProvider(
      documentSelector,
      new CompletionProvider(lspClient, virtualDocManager),
      '.', '=', '(', '$', '"', '\'', '{', '/', ':'
    )
  );

  context.subscriptions.push(
    vscode.languages.registerHoverProvider(
      documentSelector,
      new HoverProvider(lspClient, virtualDocManager)
    )
  );

  context.subscriptions.push(
    vscode.languages.registerDefinitionProvider(
      documentSelector,
      new DefinitionProvider(lspClient, virtualDocManager)
    )
  );

  context.subscriptions.push(
    vscode.languages.registerRenameProvider(
      documentSelector,
      new RenameProvider(lspClient, virtualDocManager)
    )
  );

  // Clean up diagnostics when a notebook document is closed
  context.subscriptions.push(
    vscode.workspace.onDidCloseNotebookDocument((notebook) => {
      virtualDocManager.clearDiagnosticsForNotebook(notebook);
    })
  );
}

export function deactivate() {
  console.log('DartLab VS Code Extension is now deactivated.');
}
