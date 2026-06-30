import * as vscode from 'vscode';
import { KernelProcess } from './KernelProcess';

export interface KernelEvent {
  type: 'event';
  event: 'stdout' | 'stderr' | 'status';
  sessionId: string;
  payload: {
    content?: string;
    state?: string;
  };
}

export interface ExecutionResponse {
  success: boolean;
  outputs: any[];
  variables: any[];
  errors: any[];
  executionTime: number;
}

export class KernelClient implements vscode.Disposable {
  private readonly process: KernelProcess;
  private readonly processDisposable: vscode.Disposable;
  private nextRequestId = 1;
  private readonly pendingRequests = new Map<
    string,
    { resolve: (payload: any) => void; reject: (reason: any) => void }
  >();

  private readonly eventEmitter = new vscode.EventEmitter<KernelEvent>();
  public readonly onEvent = this.eventEmitter.event;

  constructor(kernelPath?: string) {
    this.process = new KernelProcess(kernelPath);
    this.processDisposable = this.process.onLine((line) => this.handleLine(line));
  }

  public start(): void {
    if (!this.process.isAlive()) {
      this.process.start();
    }
  }

  private handleLine(line: string): void {
    const trimmed = line.trim();
    if (!trimmed) {
      return;
    }

    try {
      const msg = JSON.parse(trimmed);
      
      // Check if it is a real-time event
      if (msg.type === 'event') {
        this.eventEmitter.fire(msg as KernelEvent);
        return;
      }
      // Otherwise it must be a response to a request
      if (msg.id) {
        const pending = this.pendingRequests.get(msg.id);
        if (pending) {
          this.pendingRequests.delete(msg.id);
          if (msg.payload) {
            pending.resolve(msg.payload);
          } else {
            pending.reject(new Error('Response payload is missing'));
          }
        }
      }
    } catch (e) {
      console.error('Failed to parse line from kernel:', line, e);
    }
  }

  private sendRequest(type: string, sessionId: string, payload: any): Promise<any> {
    this.start();
    const id = String(this.nextRequestId++);
    const request = {
      id,
      type,
      sessionId,
      payload
    };

    return new Promise((resolve, reject) => {
      this.pendingRequests.set(id, { resolve, reject });
      try {
        this.process.send(JSON.stringify(request));
      } catch (err) {
        this.pendingRequests.delete(id);
        reject(err);
      }
    });
  }

  public execute(sessionId: string, code: string): Promise<ExecutionResponse> {
    return this.sendRequest('execute', sessionId, { code });
  }

  public interrupt(sessionId: string): Promise<any> {
    return this.sendRequest('interrupt', sessionId, {});
  }

  public restart(sessionId: string): Promise<any> {
    return this.sendRequest('restart', sessionId, {});
  }

  public shutdown(sessionId: string): Promise<any> {
    return this.sendRequest('shutdown', sessionId, {});
  }

  public dispose(): void {
    this.processDisposable.dispose();
    this.process.dispose();
    this.eventEmitter.dispose();
    for (const pending of this.pendingRequests.values()) {
      pending.reject(new Error('Kernel client was disposed.'));
    }
    this.pendingRequests.clear();
  }
}
