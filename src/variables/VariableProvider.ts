import * as vscode from 'vscode';
import { DnbController } from '../notebook/DnbController';

export class VariableTreeItem extends vscode.TreeItem {
  constructor(
    public readonly name: string,
    public readonly type: string,
    public readonly value: string
  ) {
    super(name, vscode.TreeItemCollapsibleState.None);
    this.description = `= ${value}`;
    this.tooltip = `Type: ${type}\nValue: ${value}`;
    
    // Select appropriate VS Code theme icons based on type metadata
    const lowerType = type.toLowerCase();
    const isPrimitive = ['int', 'double', 'num', 'bool', 'string', 'smi', 'integer'].some(
      t => lowerType.includes(t)
    );

    if (isPrimitive) {
      this.iconPath = new vscode.ThemeIcon('symbol-variable');
    } else if (['list', 'map', 'set', 'iterable'].some(t => lowerType.startsWith(t))) {
      this.iconPath = new vscode.ThemeIcon('symbol-array');
    } else {
      this.iconPath = new vscode.ThemeIcon('symbol-class');
    }
  }
}

export class VariableProvider implements vscode.TreeDataProvider<VariableTreeItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<VariableTreeItem | undefined | null | void> = new vscode.EventEmitter<VariableTreeItem | undefined | null | void>();
  readonly onDidChangeTreeData: vscode.Event<VariableTreeItem | undefined | null | void> = this._onDidChangeTreeData.event;

  private activeSessionId: string | undefined;

  constructor(private readonly controller: DnbController) {
    // Listen for variable changes from the active controller
    controller.onVariablesUpdated((e) => {
      if (e.sessionId === this.activeSessionId) {
        this.refresh();
      }
    });

    // Listen to changes of the active notebook editor to switch variables display dynamically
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

  getTreeItem(element: VariableTreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: VariableTreeItem): Thenable<VariableTreeItem[]> {
    if (element) {
      return Promise.resolve([]);
    }

    if (!this.activeSessionId) {
      return Promise.resolve([]);
    }

    const variables = this.controller.getVariables(this.activeSessionId);
    const treeItems = variables.map(
      (v: any) => new VariableTreeItem(v.name, v.type, v.value)
    );

    return Promise.resolve(treeItems);
  }
}
