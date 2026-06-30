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
    renderOutputItem(outputItem, element, signal) {
      try {
        const tableData = outputItem.json();
        const columns: string[] = tableData.columns || [];
        const rows: any[][] = tableData.rows || [];

        // Table states
        let currentSearch = '';
        let currentPage = 1;
        let pageSize = 10;
        let sortColumnIndex = -1; // -1 means unsorted
        let sortDirection: 'asc' | 'desc' | 'none' = 'none';

        // Main elements container
        const container = document.createElement('div');
        container.className = 'dartlab-table-container';

        // Add styling with CSS variables for dynamic VS Code theme matching
        const style = document.createElement('style');
        style.textContent = `
          .dartlab-table-container {
            width: 100%;
            margin: 12px 0;
            font-family: var(--vscode-editor-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif);
            font-size: var(--vscode-editor-font-size, 13px);
            background-color: var(--vscode-editor-background, #1e1e1e);
            color: var(--vscode-editor-foreground, #cccccc);
            border: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.2));
            border-radius: 8px;
            box-shadow: 0 4px 16px rgba(0,0,0,0.15);
            overflow: hidden;
            display: flex;
            flex-direction: column;
            box-sizing: border-box;
          }

          /* Header bar styling */
          .dartlab-table-header-bar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 8px 12px;
            border-bottom: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.2));
            background-color: var(--vscode-editor-background, #1e1e1e);
            gap: 12px;
            flex-wrap: wrap;
          }

          /* Search inputs styling */
          .dartlab-table-search-wrapper {
            position: relative;
            flex: 1;
            min-width: 200px;
            max-width: 400px;
          }

          .dartlab-table-search-input {
            width: 100%;
            box-sizing: border-box;
            background-color: var(--vscode-input-background, #2d2d2d);
            color: var(--vscode-input-foreground, #cccccc);
            border: 1px solid var(--vscode-input-border, var(--vscode-widget-border, rgba(128,128,128,0.3)));
            padding: 6px 12px 6px 30px;
            border-radius: 16px;
            font-size: var(--vscode-editor-font-size, 12px);
            outline: none;
            transition: border-color 0.2s, box-shadow 0.2s;
          }

          .dartlab-table-search-input:focus {
            border-color: var(--vscode-focusBorder, #0e639c);
          }

          .dartlab-table-search-icon {
            position: absolute;
            left: 10px;
            top: 50%;
            transform: translateY(-50%);
            color: var(--vscode-input-placeholderForeground, rgba(255,255,255,0.4));
            pointer-events: none;
            display: flex;
            align-items: center;
            justify-content: center;
          }

          /* Toolbar actions */
          .dartlab-table-toolbar {
            display: flex;
            align-items: center;
            gap: 6px;
          }

          .dartlab-table-btn {
            background-color: rgba(255,255,255,0.05);
            border: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.2));
            color: var(--vscode-editor-foreground, #cccccc);
            padding: 4px 10px;
            font-size: 11px;
            font-weight: 500;
            border-radius: 4px;
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 4px;
            transition: background-color 0.2s, color 0.2s, transform 0.1s;
          }

          .dartlab-table-btn:hover {
            background-color: var(--vscode-list-hoverBackground, rgba(128,128,128,0.15));
            color: var(--vscode-editor-foreground, #ffffff);
          }

          .dartlab-table-btn:active {
            transform: scale(0.96);
          }

          /* Scrollable table container */
          .dartlab-table-scroll-wrapper {
            width: 100%;
            overflow-x: auto;
            max-height: 450px;
          }

          /* Custom scrollbars */
          .dartlab-table-scroll-wrapper::-webkit-scrollbar {
            width: 8px;
            height: 8px;
          }
          .dartlab-table-scroll-wrapper::-webkit-scrollbar-track {
            background: transparent;
          }
          .dartlab-table-scroll-wrapper::-webkit-scrollbar-thumb {
            background: var(--vscode-scrollbarSlider-background, rgba(128,128,128,0.3));
            border-radius: 4px;
          }
          .dartlab-table-scroll-wrapper::-webkit-scrollbar-thumb:hover {
            background: var(--vscode-scrollbarSlider-hoverBackground, rgba(128,128,128,0.5));
          }

          /* Table element styles */
          .dartlab-table {
            border-collapse: collapse;
            width: 100%;
            color: var(--vscode-editor-foreground, #cccccc);
            background-color: var(--vscode-editor-background, #1e1e1e);
            border: none;
          }

          .dartlab-table th, .dartlab-table td {
            padding: 10px 14px;
            text-align: left;
            border-bottom: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.15));
            white-space: nowrap;
            text-overflow: ellipsis;
            overflow: hidden;
            max-width: 250px;
          }

          .dartlab-table th {
            background-color: var(--vscode-list-hoverBackground, rgba(128,128,128,0.12));
            font-weight: 600;
            position: sticky;
            top: 0;
            z-index: 1;
            cursor: pointer;
            user-select: none;
            transition: background-color 0.2s;
            border-bottom: 2px solid var(--vscode-widget-border, rgba(128,128,128,0.3));
          }

          .dartlab-table th:hover {
            background-color: var(--vscode-list-hoverBackground, rgba(128,128,128,0.2));
          }

          .dartlab-sort-indicator {
            display: inline-block;
            margin-left: 6px;
            font-size: 10px;
            color: var(--vscode-textLink-foreground, #0e639c);
            vertical-align: middle;
            transition: transform 0.2s;
          }

          .dartlab-table tr:nth-child(even) {
            background-color: var(--vscode-editor-lineHighlightBackground, rgba(128,128,128,0.03));
          }

          .dartlab-table tr:hover {
            background-color: var(--vscode-list-hoverBackground, rgba(128,128,128,0.1));
          }

          /* Footer pagination bar */
          .dartlab-table-footer {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 8px 12px;
            border-top: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.2));
            background-color: var(--vscode-editor-background, #1e1e1e);
            gap: 12px;
            flex-wrap: wrap;
          }

          .dartlab-table-status {
            font-size: 11px;
            opacity: 0.8;
            color: var(--vscode-editor-foreground, #cccccc);
          }

          .dartlab-table-pagination {
            display: flex;
            align-items: center;
            gap: 8px;
          }

          .dartlab-page-size-selector {
            font-size: 11px;
            display: flex;
            align-items: center;
            gap: 4px;
            margin-right: 8px;
          }

          .dartlab-select-page-size {
            background-color: var(--vscode-select-background, #2d2d2d);
            color: var(--vscode-select-foreground, #cccccc);
            border: 1px solid var(--vscode-select-border, rgba(128,128,128,0.3));
            border-radius: 4px;
            padding: 2px 4px;
            font-size: 11px;
            outline: none;
            cursor: pointer;
          }

          .dartlab-page-counter {
            font-size: 11px;
            font-weight: 500;
            padding: 0 4px;
          }
        `;
        container.appendChild(style);

        // Header bar containing Search and Action Buttons
        const headerBar = document.createElement('div');
        headerBar.className = 'dartlab-table-header-bar';

        // Search Box input structure
        const searchWrapper = document.createElement('div');
        searchWrapper.className = 'dartlab-table-search-wrapper';
        searchWrapper.innerHTML = `
          <span class="dartlab-table-search-icon">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
          </span>
        `;
        const searchInput = document.createElement('input');
        searchInput.type = 'text';
        searchInput.className = 'dartlab-table-search-input';
        searchInput.placeholder = 'Filter rows...';
        searchWrapper.appendChild(searchInput);
        headerBar.appendChild(searchWrapper);

        // Toolbar for copy / download
        const toolbar = document.createElement('div');
        toolbar.className = 'dartlab-table-toolbar';

        const btnCopyCsv = document.createElement('button');
        btnCopyCsv.className = 'dartlab-table-btn';
        btnCopyCsv.title = 'Copy as CSV';
        btnCopyCsv.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg> CSV`;

        const btnCopyJson = document.createElement('button');
        btnCopyJson.className = 'dartlab-table-btn';
        btnCopyJson.title = 'Copy as JSON';
        btnCopyJson.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg> JSON`;

        const btnDownloadCsv = document.createElement('button');
        btnDownloadCsv.className = 'dartlab-table-btn';
        btnDownloadCsv.title = 'Download as CSV File';
        btnDownloadCsv.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg> Download`;

        toolbar.appendChild(btnCopyCsv);
        toolbar.appendChild(btnCopyJson);
        toolbar.appendChild(btnDownloadCsv);
        headerBar.appendChild(toolbar);
        container.appendChild(headerBar);

        // Scrollable Table layout
        const scrollWrapper = document.createElement('div');
        scrollWrapper.className = 'dartlab-table-scroll-wrapper';

        const table = document.createElement('table');
        table.className = 'dartlab-table';

        // Headers row setup
        const thead = document.createElement('thead');
        const headerRow = document.createElement('tr');

        columns.forEach((col, idx) => {
          const th = document.createElement('th');
          th.setAttribute('data-col-index', String(idx));
          th.innerHTML = `${String(col)}<span class="dartlab-sort-indicator"></span>`;
          headerRow.appendChild(th);
        });

        thead.appendChild(headerRow);
        table.appendChild(thead);

        // Body shell
        const tbody = document.createElement('tbody');
        table.appendChild(tbody);
        scrollWrapper.appendChild(table);
        container.appendChild(scrollWrapper);

        // Footer Pagination Setup
        const footer = document.createElement('div');
        footer.className = 'dartlab-table-footer';

        const statusLabel = document.createElement('span');
        statusLabel.className = 'dartlab-table-status';
        footer.appendChild(statusLabel);

        const paginationControls = document.createElement('div');
        paginationControls.className = 'dartlab-table-pagination';

        // Page size selector dropdown
        const pageSizeWrapper = document.createElement('div');
        pageSizeWrapper.className = 'dartlab-page-size-selector';
        pageSizeWrapper.innerHTML = `Show:`;
        const selectPageSize = document.createElement('select');
        selectPageSize.className = 'dartlab-select-page-size';
        [10, 25, 50, 100].forEach(size => {
          const opt = document.createElement('option');
          opt.value = String(size);
          opt.textContent = String(size);
          selectPageSize.appendChild(opt);
        });
        pageSizeWrapper.appendChild(selectPageSize);
        paginationControls.appendChild(pageSizeWrapper);

        // Prev page button
        const btnPrev = document.createElement('button');
        btnPrev.className = 'dartlab-table-btn';
        btnPrev.title = 'Previous Page';
        btnPrev.innerHTML = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>`;

        const pageCounterText = document.createElement('span');
        pageCounterText.className = 'dartlab-page-counter';

        // Next page button
        const btnNext = document.createElement('button');
        btnNext.className = 'dartlab-table-btn';
        btnNext.title = 'Next Page';
        btnNext.innerHTML = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>`;

        paginationControls.appendChild(btnPrev);
        paginationControls.appendChild(pageCounterText);
        paginationControls.appendChild(btnNext);
        footer.appendChild(paginationControls);
        container.appendChild(footer);

        element.appendChild(container);

        // Render pipeline implementation
        let processedRows: any[][] = [...rows]; // filtered & sorted copy

        const updateDataPipeline = () => {
          // 1. Search Filtering
          const query = currentSearch.toLowerCase().trim();
          if (query) {
            processedRows = rows.filter(row =>
              row.some(cell => cell !== null && String(cell).toLowerCase().includes(query))
            );
          } else {
            processedRows = [...rows];
          }

          // 2. Sorting
          if (sortColumnIndex !== -1 && sortDirection !== 'none') {
            processedRows.sort((a, b) => {
              const valA = a[sortColumnIndex];
              const valB = b[sortColumnIndex];

              const numA = Number(valA);
              const numB = Number(valB);

              if (valA !== null && valB !== null && !isNaN(numA) && !isNaN(numB)) {
                return sortDirection === 'asc' ? numA - numB : numB - numA;
              }

              const strA = valA !== null ? String(valA).toLowerCase() : '';
              const strB = valB !== null ? String(valB).toLowerCase() : '';

              if (strA < strB) return sortDirection === 'asc' ? -1 : 1;
              if (strA > strB) return sortDirection === 'asc' ? 1 : -1;
              return 0;
            });
          }

          // Bound currentPage
          const maxPages = Math.max(1, Math.ceil(processedRows.length / pageSize));
          if (currentPage > maxPages) {
            currentPage = maxPages;
          }
        };

        const renderTableBody = () => {
          tbody.innerHTML = '';

          const startIdx = (currentPage - 1) * pageSize;
          const endIdx = Math.min(startIdx + pageSize, processedRows.length);
          const paginatedRows = processedRows.slice(startIdx, endIdx);

          if (paginatedRows.length === 0) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.setAttribute('colspan', String(columns.length || 1));
            td.style.textAlign = 'center';
            td.style.padding = '24px';
            td.style.opacity = '0.5';
            td.textContent = 'No matching rows found';
            tr.appendChild(td);
            tbody.appendChild(tr);

            statusLabel.textContent = `Showing 0 to 0 of 0 entries`;
            pageCounterText.textContent = '1 / 1';
            btnPrev.disabled = true;
            btnNext.disabled = true;
            return;
          }

          paginatedRows.forEach(row => {
            const tr = document.createElement('tr');
            row.forEach(cell => {
              const td = document.createElement('td');
              const textVal = cell !== null ? String(cell) : '';
              td.textContent = textVal;
              td.title = textVal; // Hover tooltip for truncated content
              tr.appendChild(td);
            });
            tbody.appendChild(tr);
          });

          // Update pagination labels
          statusLabel.textContent = `Showing ${startIdx + 1} to ${endIdx} of ${processedRows.length} rows` + (processedRows.length !== rows.length ? ` (filtered from ${rows.length})` : '');
          const maxPages = Math.ceil(processedRows.length / pageSize);
          pageCounterText.textContent = `${currentPage} / ${maxPages}`;

          // Update disabled state on nav buttons
          btnPrev.disabled = currentPage <= 1;
          btnNext.disabled = currentPage >= maxPages;
        };

        const fullRefresh = () => {
          updateDataPipeline();
          renderTableBody();
        };

        // Wire Event Listeners
        // 1. Search filter input handler
        searchInput.oninput = () => {
          currentSearch = searchInput.value;
          currentPage = 1;
          fullRefresh();
        };

        // 2. Pagination controls
        btnPrev.onclick = () => {
          if (currentPage > 1) {
            currentPage--;
            renderTableBody();
          }
        };

        btnNext.onclick = () => {
          const maxPages = Math.ceil(processedRows.length / pageSize);
          if (currentPage < maxPages) {
            currentPage++;
            renderTableBody();
          }
        };

        selectPageSize.onchange = () => {
          pageSize = parseInt(selectPageSize.value, 10);
          currentPage = 1;
          fullRefresh();
        };

        // 3. Sorting header event handler
        const headers = thead.querySelectorAll('th');
        headers.forEach((th, idx) => {
          th.onclick = () => {
            if (sortColumnIndex === idx) {
              // Alternate direction
              if (sortDirection === 'asc') {
                sortDirection = 'desc';
              } else if (sortDirection === 'desc') {
                sortDirection = 'none';
                sortColumnIndex = -1;
              } else {
                sortDirection = 'asc';
              }
            } else {
              sortColumnIndex = idx;
              sortDirection = 'asc';
            }

            // Update header UI indicators
            headers.forEach((h, hIdx) => {
              const indicator = h.querySelector('.dartlab-sort-indicator') as HTMLElement;
              if (hIdx === sortColumnIndex) {
                if (sortDirection === 'asc') {
                  indicator.innerHTML = ' ▲';
                  indicator.style.opacity = '1';
                } else if (sortDirection === 'desc') {
                  indicator.innerHTML = ' ▼';
                  indicator.style.opacity = '1';
                } else {
                  indicator.innerHTML = '';
                  indicator.style.opacity = '0';
                }
              } else {
                indicator.innerHTML = '';
                indicator.style.opacity = '0';
              }
            });

            currentPage = 1;
            fullRefresh();
          };
        });

        // 4. Action Export Helpers
        const convertToCsv = (): string => {
          const headerLine = columns.map(col => `"${String(col).replace(/"/g, '""')}"`).join(',');
          const dataLines = processedRows.map(row =>
            row.map(cell => {
              const val = cell !== null ? String(cell) : '';
              return `"${val.replace(/"/g, '""')}"`;
            }).join(',')
          );
          return [headerLine, ...dataLines].join('\n');
        };

        btnCopyCsv.onclick = async () => {
          try {
            const csv = convertToCsv();
            await navigator.clipboard.writeText(csv);
            btnCopyCsv.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#4CAF50" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg> Copied!`;
            btnCopyCsv.style.color = '#4CAF50';
            setTimeout(() => {
              btnCopyCsv.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg> CSV`;
              btnCopyCsv.style.color = 'var(--vscode-editor-foreground)';
            }, 2000);
          } catch (err) {
            console.error('Failed to copy table as CSV:', err);
          }
        };

        btnCopyJson.onclick = async () => {
          try {
            const objects = processedRows.map(row => {
              const obj: any = {};
              columns.forEach((col, idx) => {
                obj[col] = row[idx];
              });
              return obj;
            });
            await navigator.clipboard.writeText(JSON.stringify(objects, null, 2));
            btnCopyJson.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#4CAF50" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg> Copied!`;
            btnCopyJson.style.color = '#4CAF50';
            setTimeout(() => {
              btnCopyJson.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg> JSON`;
              btnCopyJson.style.color = 'var(--vscode-editor-foreground)';
            }, 2000);
          } catch (err) {
            console.error('Failed to copy table as JSON:', err);
          }
        };

        btnDownloadCsv.onclick = () => {
          const csv = convertToCsv();
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.setAttribute('href', url);
          link.setAttribute('download', `table_export_${Date.now()}.csv`);
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
        };

        // Initialize table body render
        fullRefresh();

        // Safe cleanup on abort to prevent memory leak
        if (signal) {
          signal.addEventListener('abort', () => {
            // Remove event handlers from DOM elements just to be safe
            searchInput.oninput = null;
            btnPrev.onclick = null;
            btnNext.onclick = null;
            selectPageSize.onchange = null;
            headers.forEach(th => { th.onclick = null; });
            btnCopyCsv.onclick = null;
            btnCopyJson.onclick = null;
            btnDownloadCsv.onclick = null;
          });
        }

      } catch (err) {
        element.textContent = 'Error rendering table: ' + String(err);
      }
    }
  };
};
