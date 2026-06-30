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
        const htmlContent = outputItem.text();

        // Create main elements
        const container = document.createElement('div');
        container.className = 'dartlab-html-container';

        // Styling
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
            background: rgba(30, 30, 30, 0.85);
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            border: 1px solid rgba(255, 255, 255, 0.1);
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
            color: #e0e0e0;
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
            background-color: rgba(255, 255, 255, 0.15);
            color: #ffffff;
          }
          .dartlab-html-btn:active {
            transform: scale(0.95);
          }
          .dartlab-html-btn.active {
            background-color: var(--vscode-button-background, #0e639c);
            color: var(--vscode-button-foreground, #ffffff);
          }
          
          .dartlab-html-divider {
            width: 1px;
            height: 16px;
            background-color: rgba(255, 255, 255, 0.15);
            margin: 0 4px;
          }

          /* Content wrappers */
          .dartlab-html-preview-wrapper {
            width: 100%;
            height: auto;
            min-height: 100px;
            display: block;
            border: none;
            background: #ffffff; /* Default white background for typical HTML snippets */
            transition: background-color 0.3s;
          }
          .dartlab-html-iframe {
            width: 100%;
            height: 100px;
            border: none;
            display: block;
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

        // Divider
        const divider = document.createElement('div');
        divider.className = 'dartlab-html-divider';

        // Copy Button
        const btnCopy = document.createElement('button');
        btnCopy.className = 'dartlab-html-btn';
        btnCopy.title = 'Copy HTML Source';
        btnCopy.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg> Copy`;

        toolbar.appendChild(btnPreview);
        toolbar.appendChild(btnSource);
        toolbar.appendChild(divider);
        toolbar.appendChild(btnCopy);
        container.appendChild(toolbar);

        // Preview Wrapper with iframe (isolated sandbox)
        const previewWrapper = document.createElement('div');
        previewWrapper.className = 'dartlab-html-preview-wrapper';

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

        // Listen for height updates from the iframe sandbox
        window.addEventListener('message', (e) => {
          if (e.data && e.data.type === 'dartlab-html-height-change') {
            // Validate message sender belongs to this specific iframe
            if (iframe.contentWindow === e.source) {
              iframe.style.height = `${e.data.height}px`;
            }
          }
        });

        // Trigger iframe write
        writeIframeContent();

        // Wire Toolbar Events
        btnPreview.onclick = () => {
          btnPreview.className = 'dartlab-html-btn active';
          btnSource.className = 'dartlab-html-btn';
          previewWrapper.style.display = 'block';
          sourceWrapper.style.display = 'none';
        };

        btnSource.onclick = () => {
          btnPreview.className = 'dartlab-html-btn';
          btnSource.className = 'dartlab-html-btn active';
          previewWrapper.style.display = 'none';
          sourceWrapper.style.display = 'block';
        };

        btnCopy.onclick = async () => {
          try {
            await navigator.clipboard.writeText(htmlContent);
            const originalText = btnCopy.textContent;
            btnCopy.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#4CAF50" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg> Copied!`;
            btnCopy.style.color = '#4CAF50';
            setTimeout(() => {
              btnCopy.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg> Copy`;
              btnCopy.style.color = '#e0e0e0';
            }, 2000);
          } catch (err) {
            console.error('Failed to copy HTML code:', err);
          }
        };

      } catch (err) {
        element.textContent = 'Error rendering HTML: ' + String(err);
      }
    }
  };
};
