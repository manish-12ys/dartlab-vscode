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
        const mimeType = outputItem.mime;
        const bytes = outputItem.data();
        
        // Convert to Base64 to render as a source
        let base64String = '';
        // Using chunks to avoid call stack size exceeded errors on large files
        const chunkSize = 0xffff;
        for (let i = 0; i < bytes.length; i += chunkSize) {
          const chunk = bytes.subarray(i, i + chunkSize);
          base64String += String.fromCharCode.apply(null, chunk as unknown as number[]);
        }
        const b64 = btoa(base64String);
        const dataUrl = `data:${mimeType};base64,${b64}`;

        const sizeKb = (bytes.length / 1024).toFixed(1);
        const sizeText = bytes.length > 1024 * 1024 
          ? `${(bytes.length / (1024 * 1024)).toFixed(2)} MB`
          : `${sizeKb} KB`;

        // Create main elements
        const container = document.createElement('div');
        container.className = 'dartlab-image-container';

        // Styling
        const style = document.createElement('style');
        style.textContent = `
          .dartlab-image-container {
            position: relative;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            width: 100%;
            min-height: 250px;
            max-height: 600px;
            margin: 12px 0;
            border-radius: 8px;
            overflow: hidden;
            background-color: var(--vscode-editor-background, #1e1e1e);
            border: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.2));
            box-shadow: 0 4px 16px rgba(0,0,0,0.15);
            font-family: var(--vscode-editor-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
          }
          .dartlab-image-wrapper {
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 100%;
            height: 100%;
            min-height: 220px;
            max-height: 550px;
            overflow: auto;
            cursor: grab;
            transition: background-color 0.3s ease;
          }
          .dartlab-image-wrapper:active {
            cursor: grabbing;
          }
          
          /* Background themes */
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

          .dartlab-image-viewport {
            display: flex;
            align-items: center;
            justify-content: center;
            transform-origin: center center;
            transition: transform 0.15s ease-out;
            user-select: none;
            -webkit-user-drag: none;
          }

          .dartlab-image-el {
            max-width: 100%;
            max-height: 480px;
            object-fit: contain;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            pointer-events: none;
            user-select: none;
          }

          /* Premium Toolbar overlay */
          .dartlab-image-toolbar {
            position: absolute;
            top: 12px;
            right: 12px;
            display: flex;
            align-items: center;
            gap: 6px;
            background: var(--vscode-editor-background, rgba(30, 30, 30, 0.85));
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            border: 1px solid var(--vscode-widget-border, rgba(255, 255, 255, 0.1));
            padding: 4px 8px;
            border-radius: 20px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
            z-index: 10;
            opacity: 0;
            transform: translateY(-8px);
            transition: opacity 0.25s ease, transform 0.25s ease;
          }
          .dartlab-image-container:hover .dartlab-image-toolbar {
            opacity: 1;
            transform: translateY(0);
          }

          .dartlab-toolbar-btn {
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
          .dartlab-toolbar-btn:hover {
            background-color: var(--vscode-list-hoverBackground, rgba(255, 255, 255, 0.15));
            color: var(--vscode-editor-foreground, #ffffff);
          }
          .dartlab-toolbar-btn:active {
            transform: scale(0.92);
          }
          
          .dartlab-toolbar-divider {
            width: 1px;
            height: 16px;
            background-color: var(--vscode-widget-border, rgba(255, 255, 255, 0.15));
            margin: 0 4px;
          }

          /* Info Metadata Badge */
          .dartlab-image-meta {
            position: absolute;
            bottom: 12px;
            left: 12px;
            background: var(--vscode-editor-background, rgba(30, 30, 30, 0.75));
            backdrop-filter: blur(6px);
            -webkit-backdrop-filter: blur(6px);
            border: 1px solid var(--vscode-widget-border, rgba(255, 255, 255, 0.08));
            color: var(--vscode-editor-foreground, #cccccc);
            padding: 4px 10px;
            font-size: 11px;
            border-radius: 12px;
            box-shadow: 0 2px 6px rgba(0,0,0,0.2);
            z-index: 10;
            pointer-events: none;
            opacity: 0.8;
            transition: opacity 0.2s;
          }
          .dartlab-image-container:hover .dartlab-image-meta {
            opacity: 1;
          }
        `;
        container.appendChild(style);

        // Toolbar HTML layout
        const toolbar = document.createElement('div');
        toolbar.className = 'dartlab-image-toolbar';

        // Zoom Out
        const btnZoomOut = document.createElement('button');
        btnZoomOut.className = 'dartlab-toolbar-btn';
        btnZoomOut.title = 'Zoom Out';
        btnZoomOut.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>`;

        // Zoom In
        const btnZoomIn = document.createElement('button');
        btnZoomIn.className = 'dartlab-toolbar-btn';
        btnZoomIn.title = 'Zoom In';
        btnZoomIn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>`;

        // Reset Zoom
        const btnReset = document.createElement('button');
        btnReset.className = 'dartlab-toolbar-btn';
        btnReset.title = 'Reset Zoom (100%)';
        btnReset.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"></path><path d="M9 21H3v-6"></path><path d="M21 3l-7 7"></path><path d="M3 21l7-7"></path></svg>`;

        // Divider
        const divider1 = document.createElement('div');
        divider1.className = 'dartlab-toolbar-divider';

        // Toggle Grid (Checkerboard)
        const btnBgGrid = document.createElement('button');
        btnBgGrid.className = 'dartlab-toolbar-btn';
        btnBgGrid.title = 'Checkerboard Background';
        btnBgGrid.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><path d="M9 3v18M15 3v18M3 9h18M3 15h18"></path></svg>`;

        // Toggle Dark
        const btnBgDark = document.createElement('button');
        btnBgDark.className = 'dartlab-toolbar-btn';
        btnBgDark.title = 'Dark Background';
        btnBgDark.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;

        // Toggle Light
        const btnBgLight = document.createElement('button');
        btnBgLight.className = 'dartlab-toolbar-btn';
        btnBgLight.title = 'Light Background';
        btnBgLight.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`;

        // Divider
        const divider2 = document.createElement('div');
        divider2.className = 'dartlab-toolbar-divider';

        // Copy Image
        const btnCopy = document.createElement('button');
        btnCopy.className = 'dartlab-toolbar-btn';
        btnCopy.title = 'Copy Image Base64 Data';
        btnCopy.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`;

        // Download Image
        const btnDownload = document.createElement('button');
        btnDownload.className = 'dartlab-toolbar-btn';
        btnDownload.title = 'Download Image';
        btnDownload.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>`;

        toolbar.appendChild(btnZoomOut);
        toolbar.appendChild(btnZoomIn);
        toolbar.appendChild(btnReset);
        toolbar.appendChild(divider1);
        toolbar.appendChild(btnBgGrid);
        toolbar.appendChild(btnBgDark);
        toolbar.appendChild(btnBgLight);
        toolbar.appendChild(divider2);
        toolbar.appendChild(btnCopy);
        toolbar.appendChild(btnDownload);
        container.appendChild(toolbar);

        // Metadata Badge
        const metaBadge = document.createElement('div');
        metaBadge.className = 'dartlab-image-meta';
        metaBadge.textContent = `${mimeType.split('/')[1].toUpperCase()} • ${sizeText}`;
        container.appendChild(metaBadge);

        // Image elements
        const wrapper = document.createElement('div');
        wrapper.className = 'dartlab-image-wrapper bg-checkerboard';

        const viewport = document.createElement('div');
        viewport.className = 'dartlab-image-viewport';

        const img = document.createElement('img');
        img.className = 'dartlab-image-el';
        img.src = dataUrl;

        viewport.appendChild(img);
        wrapper.appendChild(viewport);
        container.appendChild(wrapper);
        element.appendChild(container);

        // Zoom / Pan Logic
        let zoom = 1.0;
        let panX = 0;
        let panY = 0;
        let isDragging = false;
        let startX = 0;
        let startY = 0;

        const updateTransform = () => {
          viewport.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
        };

        // Zoom functions
        btnZoomIn.onclick = () => {
          zoom = Math.min(zoom * 1.25, 8.0);
          updateTransform();
        };

        btnZoomOut.onclick = () => {
          zoom = Math.max(zoom / 1.25, 0.25);
          updateTransform();
        };

        btnReset.onclick = () => {
          zoom = 1.0;
          panX = 0;
          panY = 0;
          updateTransform();
        };

        // Background switching functions
        btnBgGrid.onclick = () => {
          wrapper.className = 'dartlab-image-wrapper bg-checkerboard';
        };
        btnBgDark.onclick = () => {
          wrapper.className = 'dartlab-image-wrapper bg-dark';
        };
        btnBgLight.onclick = () => {
          wrapper.className = 'dartlab-image-wrapper bg-light';
        };

        // Drag / Pan logic
        wrapper.onmousedown = (e) => {
          // Only pan with left click
          if (e.button !== 0) return;
          isDragging = true;
          startX = e.clientX - panX;
          startY = e.clientY - panY;
          e.preventDefault();
        };

        const onMouseMove = (e: MouseEvent) => {
          if (!isDragging) return;
          
          const newPanX = e.clientX - startX;
          const newPanY = e.clientY - startY;

          // Limit panning so the image stays partially within the container bounds
          const rect = wrapper.getBoundingClientRect();
          const limitX = rect.width * 0.9;
          const limitY = rect.height * 0.9;

          panX = Math.max(-limitX, Math.min(limitX, newPanX));
          panY = Math.max(-limitY, Math.min(limitY, newPanY));
          
          updateTransform();
        };

        const onMouseUp = () => {
          isDragging = false;
        };

        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);

        // Mouse Wheel Zoom implementation
        const onWheel = (e: WheelEvent) => {
          e.preventDefault();
          const zoomFactor = 1.08;
          if (e.deltaY < 0) {
            zoom = Math.min(zoom * zoomFactor, 8.0);
          } else {
            zoom = Math.max(zoom / zoomFactor, 0.25);
          }
          updateTransform();
        };
        wrapper.addEventListener('wheel', onWheel, { passive: false });

        // Load meta info details (dimensions)
        img.onload = () => {
          metaBadge.textContent = `${mimeType.split('/')[1].toUpperCase()} • ${img.naturalWidth} x ${img.naturalHeight} • ${sizeText}`;
        };

        // Copy base64 data to clipboard
        btnCopy.onclick = async () => {
          try {
            await navigator.clipboard.writeText(b64);
            const originalText = btnCopy.title;
            btnCopy.title = 'Copied!';
            btnCopy.style.color = '#4CAF50';
            setTimeout(() => {
              btnCopy.title = originalText;
              btnCopy.style.color = 'var(--vscode-editor-foreground, #e0e0e0)';
            }, 2000);
          } catch (err) {
            console.error('Failed to copy image payload:', err);
          }
        };

        // Download image action
        btnDownload.onclick = () => {
          const a = document.createElement('a');
          const ext = mimeType.split('/')[1] || 'png';
          a.href = dataUrl;
          a.download = `output_image_${Date.now()}.${ext}`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        };

        // Cleanup on abort to completely prevent memory leaks
        if (signal) {
          signal.addEventListener('abort', () => {
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
            wrapper.removeEventListener('wheel', onWheel);
            
            btnZoomIn.onclick = null;
            btnZoomOut.onclick = null;
            btnReset.onclick = null;
            btnBgGrid.onclick = null;
            btnBgDark.onclick = null;
            btnBgLight.onclick = null;
            btnCopy.onclick = null;
            btnDownload.onclick = null;
            wrapper.onmousedown = null;
          });
        }

      } catch (err) {
        element.textContent = 'Error rendering image: ' + String(err);
      }
    }
  };
};
