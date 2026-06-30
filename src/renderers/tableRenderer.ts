export interface RendererContext<T = any> {
  // context properties if needed
}

export interface OutputItem {
  id: string;
  mime: string;
  data(): Uint8Array;
  text(): string;
  json(): any;
}

export interface RendererApi {
  renderOutputItem(outputItem: OutputItem, element: HTMLElement, signal: AbortSignal): void | Promise<void>;
  disposeOutputItem?(id?: string): void;
}

export type ActivationFunction = (context: RendererContext) => RendererApi | Promise<RendererApi>;

export const activate: ActivationFunction = (context) => {
  return {
    renderOutputItem(outputItem, element) {
      try {
        const tableData = outputItem.json();
        const columns: string[] = tableData.columns || [];
        const rows: any[][] = tableData.rows || [];

        // Create HTML table
        const container = document.createElement('div');
        container.className = 'dartlab-table-container';

        const style = document.createElement('style');
        style.textContent = `
          .dartlab-table-container {
            width: 100%;
            overflow-x: auto;
            margin: 8px 0;
            font-family: var(--vscode-editor-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif);
            font-size: var(--vscode-editor-font-size, 13px);
          }
          .dartlab-table {
            border-collapse: collapse;
            width: 100%;
            border: 1px solid var(--vscode-panel-border, #808080);
            color: var(--vscode-editor-foreground, #cccccc);
            background-color: var(--vscode-editor-background, #1e1e1e);
          }
          .dartlab-table th, .dartlab-table td {
            border: 1px solid var(--vscode-panel-border, #808080);
            padding: 8px 12px;
            text-align: left;
          }
          .dartlab-table th {
            background-color: var(--vscode-list-hoverBackground, rgba(128,128,128,0.15));
            font-weight: bold;
          }
          .dartlab-table tr:nth-child(even) {
            background-color: var(--vscode-editor-lineHighlightBackground, rgba(128,128,128,0.05));
          }
          .dartlab-table tr:hover {
            background-color: var(--vscode-list-hoverBackground, rgba(128,128,128,0.15));
          }
        `;
        container.appendChild(style);

        const table = document.createElement('table');
        table.className = 'dartlab-table';

        // Build header
        const thead = document.createElement('thead');
        const headerRow = document.createElement('tr');
        for (const col of columns) {
          const th = document.createElement('th');
          th.textContent = String(col);
          headerRow.appendChild(th);
        }
        thead.appendChild(headerRow);
        table.appendChild(thead);

        // Build body
        const tbody = document.createElement('tbody');
        for (const row of rows) {
          const tr = document.createElement('tr');
          for (const cell of row) {
            const td = document.createElement('td');
            td.textContent = cell !== null ? String(cell) : '';
            tr.appendChild(td);
          }
          tbody.appendChild(tr);
        }
        table.appendChild(tbody);

        container.appendChild(table);
        element.appendChild(container);
      } catch (err) {
        element.textContent = 'Error rendering table: ' + String(err);
      }
    }
  };
};
