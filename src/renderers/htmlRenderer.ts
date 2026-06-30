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
        const htmlContent = outputItem.text();

        // Create main elements
        const container = document.createElement('div');
        container.className = 'dartlab-html-container';

        // Styling with VS Code variables and background themes
        const style = document.createElement('style');
        style.textContent = `
          .dartlab-html-container {
            position: relative;
            display: flex;
            flex-direction: column;
            width: 100%;
            margin: 12px 0;
            border-radius: 8px;
            overflow: hidden;
            background-color: var(--vscode-editor-background, #1e1e1e);
            border: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.2));
            box-shadow: 0 4px 16px rgba(0,0,0,0.12);
            font-family: var(--vscode-editor-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
          }
          
          /* Toolbar */
          .dartlab-html-toolbar {
            position: absolute;
            top: 12px;
            right: 12px;
            display: flex;
            align-items: center;
            gap: 6px;
            background: var(--vscode-editor-background, rgba(30, 30, 30, 0.85));
            border: 1px solid var(--vscode-widget-border, rgba(255, 255, 255, 0.1));
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            padding: 4px 8px;
            border-radius: 20px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
            z-index: 10;
            opacity: 0;
            transform: translateY(-8px);
            transition: opacity 0.25s ease, transform 0.25s ease;
          }
          .dartlab-html-container:hover .dartlab-html-toolbar {
            opacity: 1;
            transform: translateY(0);
          }

          .dartlab-html-btn {
            background: transparent;
            border: none;
            color: var(--vscode-editor-foreground, #e0e0e0);
            padding: 6px 10px;
            font-size: 11px;
            font-weight: 500;
            border-radius: 12px;
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 4px;
            transition: background-color 0.2s, color 0.2s, transform 0.1s;
          }
          .dartlab-html-btn:hover {
            background-color: var(--vscode-list-hoverBackground, rgba(255, 255, 255, 0.15));
            color: var(--vscode-editor-foreground, #ffffff);
          }
          .dartlab-html-btn:active {
            transform: scale(0.95);
          }
          .dartlab-html-btn.active {
            background-color: var(--vscode-button-background, #0e639c);
            color: var(--vscode-button-foreground, #ffffff);
          }

          .dartlab-html-icon-btn {
            background: transparent;
            border: none;
            color: var(--vscode-editor-foreground, #e0e0e0);
            padding: 6px;
            border-radius: 50%;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: background-color 0.2s, color 0.2s, transform 0.1s;
          }
          .dartlab-html-icon-btn:hover {
            background-color: var(--vscode-list-hoverBackground, rgba(255, 255, 255, 0.15));
            color: var(--vscode-editor-foreground, #ffffff);
          }
          .dartlab-html-icon-btn:active {
            transform: scale(0.9);
          }
          .dartlab-html-icon-btn.active {
            background-color: var(--vscode-button-background, #0e639c);
            color: var(--vscode-button-foreground, #ffffff);
          }
          
          .dartlab-html-divider {
            width: 1px;
            height: 16px;
            background-color: var(--vscode-widget-border, rgba(255, 255, 255, 0.15));
            margin: 0 4px;
          }

          /* Content wrappers */
          .dartlab-html-preview-wrapper {
            width: 100%;
            height: auto;
            min-height: 100px;
            display: block;
            border: none;
            transition: background-color 0.3s;
          }

          .dartlab-html-iframe {
            width: 100%;
            height: 100px;
            border: none;
            display: block;
          }

          /* Checkerboard Background */
          .bg-checkerboard {
            background-color: #333333;
            background-image: 
              linear-gradient(45deg, #282828 25%, transparent 25%), 
              linear-gradient(-45deg, #282828 25%, transparent 25%), 
              linear-gradient(45deg, transparent 75%, #282828 75%), 
              linear-gradient(-45deg, transparent 75%, #282828 75%);
            background-size: 20px 20px;
            background-position: 0 0, 0 10px, 10px -10px, -10px 0px;
          }
          .bg-dark {
            background-color: #121212 !important;
            background-image: none !important;
          }
          .bg-light {
            background-color: #f5f5f5 !important;
            background-image: none !important;
          }

          .dartlab-html-source-wrapper {
            display: none;
            width: 100%;
            max-height: 400px;
            margin: 0;
            padding: 16px;
            box-sizing: border-box;
            overflow: auto;
            background-color: var(--vscode-textBlockCodeBackground-background, rgba(0,0,0,0.2));
            color: var(--vscode-editor-foreground, #cccccc);
            font-family: var(--vscode-editor-font-family, "Courier New", Courier, monospace);
            font-size: 12px;
            line-height: 1.5;
            white-space: pre-wrap;
          }
        `;
        container.appendChild(style);

        // Toolbar HTML layout
        const toolbar = document.createElement('div');
        toolbar.className = 'dartlab-html-toolbar';

        // Preview Toggle Button
        const btnPreview = document.createElement('button');
        btnPreview.className = 'dartlab-html-btn active';
        btnPreview.title = 'Show Preview';
        btnPreview.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg> Preview`;

        // Source Toggle Button
        const btnSource = document.createElement('button');
        btnSource.className = 'dartlab-html-btn';
        btnSource.title = 'Show HTML Source';
        btnSource.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg> Code`;

        // Copy Button
        const btnCopy = document.createElement('button');
        btnCopy.className = 'dartlab-html-btn';
        btnCopy.title = 'Copy HTML Source';
        btnCopy.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg> Copy`;

        // Background switching controls (Grid, Dark, Light)
        const btnBgGrid = document.createElement('button');
        btnBgGrid.className = 'dartlab-html-icon-btn';
        btnBgGrid.title = 'Checkerboard Background';
        btnBgGrid.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><path d="M9 3v18M15 3v18M3 9h18M3 15h18"></path></svg>`;

        const btnBgDark = document.createElement('button');
        btnBgDark.className = 'dartlab-html-icon-btn';
        btnBgDark.title = 'Dark Background';
        btnBgDark.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;

        const btnBgLight = document.createElement('button');
        btnBgLight.className = 'dartlab-html-icon-btn active'; // Default to light background
        btnBgLight.title = 'Light Background';
        btnBgLight.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`;

        const divider1 = document.createElement('div');
        divider1.className = 'dartlab-html-divider';

        const divider2 = document.createElement('div');
        divider2.className = 'dartlab-html-divider';

        toolbar.appendChild(btnPreview);
        toolbar.appendChild(btnSource);
        toolbar.appendChild(divider1);
        toolbar.appendChild(btnBgGrid);
        toolbar.appendChild(btnBgDark);
        toolbar.appendChild(btnBgLight);
        toolbar.appendChild(divider2);
        toolbar.appendChild(btnCopy);
        container.appendChild(toolbar);

        // Preview Wrapper with iframe (isolated sandbox)
        const previewWrapper = document.createElement('div');
        previewWrapper.className = 'dartlab-html-preview-wrapper bg-light'; // Default to Light

        const iframe = document.createElement('iframe');
        iframe.className = 'dartlab-html-iframe';
        iframe.sandbox.add('allow-scripts', 'allow-popups', 'allow-forms');
        
        // Setup iframe document writing and auto height adjustment
        previewWrapper.appendChild(iframe);
        container.appendChild(previewWrapper);

        // Source Wrapper
        const sourceWrapper = document.createElement('pre');
        sourceWrapper.className = 'dartlab-html-source-wrapper';
        const codeEl = document.createElement('code');
        codeEl.textContent = htmlContent;
        sourceWrapper.appendChild(codeEl);
        container.appendChild(sourceWrapper);

        element.appendChild(container);

        // Populate iframe content and handle height calculation
        const writeIframeContent = () => {
          const doc = iframe.contentDocument || iframe.contentWindow?.document;
          if (!doc) return;

          // Inject basic resets to ensure it matches common web expectations
          const contentToWrite = `
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body {
                  margin: 0;
                  padding: 8px;
                  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
                  font-size: 13px;
                  background-color: transparent;
                  color: initial;
                }
              </style>
            </head>
            <body>
              ${htmlContent}
              <script>
                // Notify parent on content size change
                const sendHeight = () => {
                  window.parent.postMessage({
                    type: 'dartlab-html-height-change',
                    height: document.documentElement.scrollHeight
                  }, '*');
                };
                window.addEventListener('load', sendHeight);
                // Also listen to dynamic changes using ResizeObserver if available
                if (window.ResizeObserver) {
                  const observer = new ResizeObserver(sendHeight);
                  observer.observe(document.body);
                }
              </script>
            </body>
            </html>
          `;

          doc.open();
          doc.write(contentToWrite);
          doc.close();
        };

        // Message Listener to update height dynamically
        const messageListener = (e: MessageEvent) => {
          if (e.data && e.data.type === 'dartlab-html-height-change') {
            // Validate message sender belongs to this specific iframe
            if (iframe.contentWindow === e.source) {
              iframe.style.height = `${e.data.height}px`;
            }
          }
        };

        // Listen for height updates from the iframe sandbox
        window.addEventListener('message', messageListener);

        // Trigger iframe write
        writeIframeContent();

        // Wire Toolbar Events
        btnPreview.onclick = () => {
          btnPreview.className = 'dartlab-html-btn active';
          btnSource.className = 'dartlab-html-btn';
          previewWrapper.style.display = 'block';
          sourceWrapper.style.display = 'none';
          
          btnBgGrid.style.display = 'inline-flex';
          btnBgDark.style.display = 'inline-flex';
          btnBgLight.style.display = 'inline-flex';
          divider1.style.display = 'block';
        };

        btnSource.onclick = () => {
          btnPreview.className = 'dartlab-html-btn';
          btnSource.className = 'dartlab-html-btn active';
          previewWrapper.style.display = 'none';
          sourceWrapper.style.display = 'block';

          // Hide background switches in code view
          btnBgGrid.style.display = 'none';
          btnBgDark.style.display = 'none';
          btnBgLight.style.display = 'none';
          divider1.style.display = 'none';
        };

        // Background theme switches
        btnBgGrid.onclick = () => {
          previewWrapper.className = 'dartlab-html-preview-wrapper bg-checkerboard';
          btnBgGrid.className = 'dartlab-html-icon-btn active';
          btnBgDark.className = 'dartlab-html-icon-btn';
          btnBgLight.className = 'dartlab-html-icon-btn';
        };

        btnBgDark.onclick = () => {
          previewWrapper.className = 'dartlab-html-preview-wrapper bg-dark';
          btnBgGrid.className = 'dartlab-html-icon-btn';
          btnBgDark.className = 'dartlab-html-icon-btn active';
          btnBgLight.className = 'dartlab-html-icon-btn';
        };

        btnBgLight.onclick = () => {
          previewWrapper.className = 'dartlab-html-preview-wrapper bg-light';
          btnBgGrid.className = 'dartlab-html-icon-btn';
          btnBgDark.className = 'dartlab-html-icon-btn';
          btnBgLight.className = 'dartlab-html-icon-btn active';
        };

        btnCopy.onclick = async () => {
          try {
            await navigator.clipboard.writeText(htmlContent);
            btnCopy.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#4CAF50" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg> Copied!`;
            btnCopy.style.color = '#4CAF50';
            setTimeout(() => {
              btnCopy.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg> Copy`;
              btnCopy.style.color = 'var(--vscode-editor-foreground, #e0e0e0)';
            }, 2000);
          } catch (err) {
            console.error('Failed to copy HTML code:', err);
          }
        };

        // Dispose listener using AbortSignal to avoid memory leaks
        if (signal) {
          signal.addEventListener('abort', () => {
            window.removeEventListener('message', messageListener);
            btnPreview.onclick = null;
            btnSource.onclick = null;
            btnBgGrid.onclick = null;
            btnBgDark.onclick = null;
            btnBgLight.onclick = null;
            btnCopy.onclick = null;
          });
        }

      } catch (err) {
        element.textContent = 'Error rendering HTML: ' + String(err);
      }
    }
  };
};
