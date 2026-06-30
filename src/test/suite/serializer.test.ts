import * as assert from 'assert';
import * as vscode from 'vscode';
import { DnbNotebookSerializer } from '../../notebook/DnbSerializer';
import { TextDecoder, TextEncoder } from 'util';

suite('DNB Notebook Serializer Test Suite', () => {
  const serializer = new DnbNotebookSerializer();

  test('Deserialize empty content returns empty NotebookData', async () => {
    const emptyBytes = new TextEncoder().encode('');
    const notebookData = await serializer.deserializeNotebook(emptyBytes, new vscode.CancellationTokenSource().token);
    assert.strictEqual(notebookData.cells.length, 0);
  });

  test('Deserialize valid DNB JSON', async () => {
    const dnbData = {
      specVersion: '1.0.0',
      metadata: { author: 'DartLab' },
      kernel: { name: 'dart', displayName: 'Dart Kernel' },
      cells: [
        {
          id: 'cell-1',
          type: 'markdown',
          source: '# Welcome to DartLab',
          metadata: { collapsed: false, editable: true, hidden: false }
        },
        {
          id: 'cell-2',
          type: 'code',
          source: 'print("Hello, World!");',
          executionCount: 5,
          metadata: { collapsed: true, editable: true, hidden: false },
          outputs: [
            {
              type: 'stdout',
              content: 'Hello, World!\n'
            }
          ]
        }
      ]
    };

    const bytes = new TextEncoder().encode(JSON.stringify(dnbData));
    const notebookData = await serializer.deserializeNotebook(bytes, new vscode.CancellationTokenSource().token);

    assert.strictEqual(notebookData.cells.length, 2);
    
    // Markdown cell verification
    const cell1 = notebookData.cells[0];
    assert.strictEqual(cell1.kind, vscode.NotebookCellKind.Markup);
    assert.strictEqual(cell1.value, '# Welcome to DartLab');
    assert.strictEqual(cell1.languageId, 'markdown');
    assert.strictEqual(cell1.metadata?.id, 'cell-1');
    assert.strictEqual(cell1.metadata?.collapsed, false);

    // Code cell verification
    const cell2 = notebookData.cells[1];
    assert.strictEqual(cell2.kind, vscode.NotebookCellKind.Code);
    assert.strictEqual(cell2.value, 'print("Hello, World!");');
    assert.strictEqual(cell2.languageId, 'dart');
    assert.strictEqual(cell2.metadata?.id, 'cell-2');
    assert.strictEqual(cell2.metadata?.collapsed, true);
    assert.strictEqual(cell2.executionSummary?.executionOrder, 5);
    
    // Outputs verification
    assert.strictEqual(cell2.outputs?.length, 1);
    const output = cell2.outputs[0];
    assert.strictEqual(output.items.length, 1);
    assert.strictEqual(output.items[0].mime, 'application/vnd.code.notebook.stdout');
    assert.strictEqual(new TextDecoder().decode(output.items[0].data), 'Hello, World!\n');
  });

  test('Round-trip serialization and deserialization matches', async () => {
    const initialData = new vscode.NotebookData([
      new vscode.NotebookCellData(vscode.NotebookCellKind.Markup, '## Section 1', 'markdown'),
      new vscode.NotebookCellData(vscode.NotebookCellKind.Code, 'var a = 42;', 'dart')
    ]);
    initialData.metadata = {
      specVersion: '1.0.0',
      metadata: { custom: 'value' },
      kernel: { name: 'dart', displayName: 'Dart' }
    };
    
    // Assign metadata details to cells
    initialData.cells[0].metadata = { id: 'm-1', collapsed: false, editable: true, hidden: false };
    initialData.cells[1].metadata = { id: 'c-1', collapsed: false, editable: true, hidden: false };
    initialData.cells[1].executionSummary = { executionOrder: 42 };
    
    // Attach dummy output to code cell
    initialData.cells[1].outputs = [
      new vscode.NotebookCellOutput([
        vscode.NotebookCellOutputItem.stderr('Compilation Error')
      ])
    ];

    const serializedBytes = await serializer.serializeNotebook(initialData, new vscode.CancellationTokenSource().token);
    const deserializedData = await serializer.deserializeNotebook(serializedBytes, new vscode.CancellationTokenSource().token);

    assert.strictEqual(deserializedData.metadata?.specVersion, '1.0.0');
    assert.strictEqual(deserializedData.metadata?.metadata?.custom, 'value');
    assert.strictEqual(deserializedData.cells.length, 2);

    assert.strictEqual(deserializedData.cells[0].kind, vscode.NotebookCellKind.Markup);
    assert.strictEqual(deserializedData.cells[0].value, '## Section 1');
    assert.strictEqual(deserializedData.cells[0].metadata?.id, 'm-1');

    assert.strictEqual(deserializedData.cells[1].kind, vscode.NotebookCellKind.Code);
    assert.strictEqual(deserializedData.cells[1].value, 'var a = 42;');
    assert.strictEqual(deserializedData.cells[1].metadata?.id, 'c-1');
    assert.strictEqual(deserializedData.cells[1].executionSummary?.executionOrder, 42);

    assert.strictEqual(deserializedData.cells[1].outputs?.length, 1);
    const output = deserializedData.cells[1].outputs[0];
    assert.strictEqual(output.items.length, 1);
    assert.strictEqual(output.items[0].mime, 'application/vnd.code.notebook.stderr');
    assert.strictEqual(new TextDecoder().decode(output.items[0].data), 'Compilation Error');
  });

  test('MIME output mapping logic (DNB <-> VS Code)', () => {
    // 1. stdout mapping
    const dnbStdout = { type: 'stdout', content: 'hello' };
    const vsStdout = DnbNotebookSerializer.mapDnbOutputToVsCode(dnbStdout);
    assert.ok(vsStdout);
    assert.strictEqual(vsStdout.items[0].mime, 'application/vnd.code.notebook.stdout');
    assert.strictEqual(DnbNotebookSerializer.mapVsCodeOutputToDnb(vsStdout).type, 'stdout');

    // 2. stderr mapping
    const dnbStderr = { type: 'stderr', content: 'error' };
    const vsStderr = DnbNotebookSerializer.mapDnbOutputToVsCode(dnbStderr);
    assert.ok(vsStderr);
    assert.strictEqual(vsStderr.items[0].mime, 'application/vnd.code.notebook.stderr');
    assert.strictEqual(DnbNotebookSerializer.mapVsCodeOutputToDnb(vsStderr).type, 'stderr');

    // 3. result mapping (text)
    const dnbResultText = { type: 'result', value: '42' };
    const vsResultText = DnbNotebookSerializer.mapDnbOutputToVsCode(dnbResultText);
    assert.ok(vsResultText);
    assert.strictEqual(vsResultText.items[0].mime, 'text/plain');
    assert.strictEqual(DnbNotebookSerializer.mapVsCodeOutputToDnb(vsResultText).type, 'result');

    // 4. image mapping
    const dnbImage = { type: 'image', mimeType: 'image/png', data: 'dGVzdA==' }; // 'test' in base64
    const vsImage = DnbNotebookSerializer.mapDnbOutputToVsCode(dnbImage);
    assert.ok(vsImage);
    assert.strictEqual(vsImage.items[0].mime, 'image/png');
    assert.strictEqual(DnbNotebookSerializer.mapVsCodeOutputToDnb(vsImage).type, 'image');

    // 5. html mapping
    const dnbHtml = { type: 'html', content: '<h1>Hi</h1>' };
    const vsHtml = DnbNotebookSerializer.mapDnbOutputToVsCode(dnbHtml);
    assert.ok(vsHtml);
    assert.strictEqual(vsHtml.items[0].mime, 'text/html');
    assert.strictEqual(DnbNotebookSerializer.mapVsCodeOutputToDnb(vsHtml).type, 'html');

    // 6. table mapping
    const dnbTable = { type: 'table', columns: ['A'], rows: [[1]] };
    const vsTable = DnbNotebookSerializer.mapDnbOutputToVsCode(dnbTable);
    assert.ok(vsTable);
    assert.strictEqual(vsTable.items[0].mime, 'application/vnd.code.notebook.table');
    assert.strictEqual(DnbNotebookSerializer.mapVsCodeOutputToDnb(vsTable).type, 'table');
  });
});
