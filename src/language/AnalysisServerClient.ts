import { ChildProcess, spawn } from 'child_process';
import * as vscode from 'vscode';

export interface DiagnosticPublishEvent {
  uri: string;
  diagnostics: any[];
}

export class AnalysisServerClient implements vscode.Disposable {
  private process: ChildProcess | null = null;
  private nextRequestId = 1;
  private readonly pendingRequests = new Map<
    number,
    { resolve: (payload: any) => void; reject: (reason: any) => void }
  >();
  
  private buffer: Buffer = Buffer.alloc(0);
  private isInitialized = false;

  private readonly diagnosticsEmitter = new vscode.EventEmitter<DiagnosticPublishEvent>();
  public readonly onDiagnostics = this.diagnosticsEmitter.event;

  constructor() {}

  public async start(workspaceRoot: string): Promise<void> {
    if (this.process) {
      return;
    }

    console.log("Spawning Dart Language Server: dart language-server");
    this.process = spawn('dart', ['language-server'], {
      env: process.env
    });

    this.process.stderr?.on('data', (data) => {
      console.error(`Dart Language Server stderr: ${data.toString()}`);
    });

    this.process.stdout?.on('data', (data) => this.handleData(data));

    this.process.on('exit', (code) => {
      console.log(`Dart Language Server exited with code ${code}`);
      this.process = null;
      this.clearPending(new Error(`Language server exited.`));
    });

    // Send initialize request
    await this.sendRequest('initialize', {
      processId: process.pid,
      rootUri: vscode.Uri.file(workspaceRoot).toString(),
      capabilities: {
        textDocument: {
          completion: {
            completionItem: {
              snippetSupport: true,
              labelDetailsSupport: true
            }
          },
          hover: {
            contentFormat: ['markdown', 'plaintext']
          },
          definition: {
            dynamicRegistration: false
          }
        }
      },
      workspaceFolders: [
        {
          uri: vscode.Uri.file(workspaceRoot).toString(),
          name: 'workspace'
        }
      ]
    });

    // Send initialized notification
    this.sendNotification('initialized', {});
    this.isInitialized = true;
    console.log("Dart Language Server initialized successfully.");
  }

  private handleData(data: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, data]);

    while (true) {
      const headerEndIndex = this.buffer.indexOf('\r\n\r\n');
      if (headerEndIndex === -1) {
        break;
      }

      const headers = this.buffer.subarray(0, headerEndIndex).toString('utf8');
      const contentLengthMatch = headers.match(/Content-Length:\s*(\d+)/i);
      if (!contentLengthMatch) {
        this.buffer = this.buffer.subarray(headerEndIndex + 4);
        continue;
      }

      const contentLength = parseInt(contentLengthMatch[1], 10);
      const headerLength = headerEndIndex + 4;

      if (this.buffer.length < headerLength + contentLength) {
        break; // Need more data
      }

      const payloadBuffer = this.buffer.subarray(headerLength, headerLength + contentLength);
      this.buffer = this.buffer.subarray(headerLength + contentLength);

      const payloadStr = payloadBuffer.toString('utf8');
      try {
        const payload = JSON.parse(payloadStr);
        this.handleMessage(payload);
      } catch (e) {
        console.error("Failed to parse LSP JSON-RPC payload:", payloadStr, e);
      }
    }
  }

  private handleMessage(msg: any): void {
    if (msg.id !== undefined) {
      // It is a response
      const pending = this.pendingRequests.get(Number(msg.id));
      if (pending) {
        this.pendingRequests.delete(Number(msg.id));
        if (msg.error) {
          pending.reject(new Error(msg.error.message || 'LSP Request Error'));
        } else {
          pending.resolve(msg.result);
        }
      }
    } else if (msg.method) {
      // It is a notification
      if (msg.method === 'textDocument/publishDiagnostics') {
        const params = msg.params;
        if (params && params.uri && Array.isArray(params.diagnostics)) {
          this.diagnosticsEmitter.fire({
            uri: params.uri,
            diagnostics: params.diagnostics
          });
        }
      }
    }
  }

  private sendRequest(method: string, params: any): Promise<any> {
    const id = this.nextRequestId++;
    const request = {
      jsonrpc: '2.0',
      id,
      method,
      params
    };

    const payload = JSON.stringify(request);
    const message = `Content-Length: ${Buffer.byteLength(payload, 'utf8')}\r\n\r\n${payload}`;

    return new Promise((resolve, reject) => {
      if (!this.process || !this.process.stdin) {
        return reject(new Error('Language server process is not running'));
      }
      this.pendingRequests.set(id, { resolve, reject });
      try {
        this.process.stdin.write(message);
      } catch (err) {
        this.pendingRequests.delete(id);
        reject(err);
      }
    });
  }

  private sendNotification(method: string, params: any): void {
    const request = {
      jsonrpc: '2.0',
      method,
      params
    };

    const payload = JSON.stringify(request);
    const message = `Content-Length: ${Buffer.byteLength(payload, 'utf8')}\r\n\r\n${payload}`;

    if (this.process && this.process.stdin) {
      try {
        this.process.stdin.write(message);
      } catch (err) {
        console.error(`Failed to send LSP notification ${method}:`, err);
      }
    }
  }

  public async openDocument(uri: string, content: string): Promise<void> {
    this.sendNotification('textDocument/didOpen', {
      textDocument: {
        uri,
        languageId: 'dart',
        version: 1,
        text: content
      }
    });
  }

  public async changeDocument(uri: string, content: string, version: number): Promise<void> {
    this.sendNotification('textDocument/didChange', {
      textDocument: {
        uri,
        version
      },
      contentChanges: [
        {
          text: content
        }
      ]
    });
  }

  public async getCompletions(uri: string, line: number, character: number): Promise<any> {
    return this.sendRequest('textDocument/completion', {
      textDocument: { uri },
      position: { line, character }
    });
  }

  public async getHover(uri: string, line: number, character: number): Promise<any> {
    return this.sendRequest('textDocument/hover', {
      textDocument: { uri },
      position: { line, character }
    });
  }

  public async getDefinition(uri: string, line: number, character: number): Promise<any> {
    return this.sendRequest('textDocument/definition', {
      textDocument: { uri },
      position: { line, character }
    });
  }

  public async getRenameEdits(uri: string, line: number, character: number, newName: string): Promise<any> {
    return this.sendRequest('textDocument/rename', {
      textDocument: { uri },
      position: { line, character },
      newName
    });
  }

  private clearPending(error: Error): void {
    for (const pending of this.pendingRequests.values()) {
      pending.reject(error);
    }
    this.pendingRequests.clear();
  }

  public dispose(): void {
    this.clearPending(new Error('LSP client disposed.'));
    if (this.process) {
      this.process.kill();
      this.process = null;
    }
    this.diagnosticsEmitter.dispose();
  }
}
