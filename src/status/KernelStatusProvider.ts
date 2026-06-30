import * as vscode from 'vscode';
import { DnbController } from '../notebook/DnbController';
import * as path from 'path';

export class StatusTreeItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly value: string,
    iconName?: string,
    tooltipText?: string
  ) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.description = value;
    this.tooltip = tooltipText || `${label}: ${value}`;
    if (iconName) {
      this.iconPath = new vscode.ThemeIcon(iconName);
    }
  }
}

export class KernelStatusProvider implements vscode.TreeDataProvider<StatusTreeItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<StatusTreeItem | undefined | null | void> = new vscode.EventEmitter<StatusTreeItem | undefined | null | void>();
  readonly onDidChangeTreeData: vscode.Event<StatusTreeItem | undefined | null | void> = this._onDidChangeTreeData.event;

  private activeSessionId: string | undefined;

  constructor(private readonly controller: DnbController) {
    // Listen for status events from the controller
    controller.onStatusChanged(() => {
      this.refresh();
    });

    // Listen to changes of the active notebook editor
    vscode.window.onDidChangeActiveNotebookEditor((editor) => {
      this.updateActiveEditor(editor);
    });

    // Initialize with current active editor
    this.updateActiveEditor(vscode.window.activeNotebookEditor);
  }

  private updateActiveEditor(editor: vscode.NotebookEditor | undefined): void {
    if (editor && editor.notebook.notebookType === 'dnb-notebook') {
      this.activeSessionId = editor.notebook.uri.toString();
    } else {
      this.activeSessionId = undefined;
    }
    this.refresh();
  }

  public refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: StatusTreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: StatusTreeItem): Thenable<StatusTreeItem[]> {
    if (element) {
      return Promise.resolve([]);
    }

    const items: StatusTreeItem[] = [];

    // 1. Kernel Status Node
    let statusVal = 'offline';
    let statusIcon = 'debug-disconnect';
    if (this.activeSessionId) {
      statusVal = this.controller.getStatus(this.activeSessionId);
      if (statusVal === 'busy') {
        statusIcon = 'sync~spin';
      } else if (statusVal === 'idle') {
        statusIcon = 'circle-large-filled';
      }
    }
    items.push(new StatusTreeItem('Kernel Status', statusVal.toUpperCase(), statusIcon));

    // 2. Active Session Node
    if (this.activeSessionId) {
      try {
        const uri = vscode.Uri.parse(this.activeSessionId);
        const fileName = path.basename(uri.fsPath);
        items.push(new StatusTreeItem('Active Notebook', fileName, 'notebook', uri.fsPath));
      } catch {
        items.push(new StatusTreeItem('Active Notebook', 'Unknown', 'notebook'));
      }
    } else {
      items.push(new StatusTreeItem('Active Notebook', 'None', 'notebook'));
    }

    // 3. Total Sessions Node
    const sessions = this.controller.getActiveSessions();
    // Filter to only include sessions with non-offline status
    const activeCount = sessions.filter(s => this.controller.getStatus(s) !== 'offline').length;
    items.push(new StatusTreeItem('Active Sessions', String(activeCount), 'files'));

    return Promise.resolve(items);
  }
}
