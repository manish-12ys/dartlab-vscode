import * as assert from 'assert';
import { KernelClient, KernelEvent } from '../../kernel/KernelClient';

suite('Kernel Client & Protocol Test Suite', () => {
  test('Instantiates correctly and sets up event listener', () => {
    const client = new KernelClient('dummy-path');
    assert.ok(client);
    client.dispose();
  });

  test('Streams real-time events on stdout/stderr lines', (done) => {
    const client = new KernelClient('dummy-path');
    
    const expectedEvent: KernelEvent = {
      type: 'event',
      event: 'stdout',
      sessionId: 'session-123',
      payload: { content: 'Hello from Dart stdout!' }
    };

    client.onEvent((event) => {
      assert.deepStrictEqual(event, expectedEvent);
      client.dispose();
      done();
    });

    // Simulate stdout event line coming from the kernel process
    const clientPrivate = client as any;
    clientPrivate.handleLine(JSON.stringify(expectedEvent));
  });

  test('Resolves pending execution requests upon matching response message', async () => {
    const client = new KernelClient('dummy-path');
    const clientPrivate = client as any;

    // Hook send to mock writing request to stdin
    const sentMessages: string[] = [];
    clientPrivate.process.send = (msg: string) => {
      sentMessages.push(msg);
    };

    // Override start to prevent actual child process spawning
    clientPrivate.process.start = () => {};
    clientPrivate.process.isAlive = () => true;

    // Start request execution promise
    const execPromise = client.execute('session-456', 'var x = 1;');

    // Verify request message was constructed and sent
    assert.strictEqual(sentMessages.length, 1);
    const sentReq = JSON.parse(sentMessages[0]);
    assert.strictEqual(sentReq.type, 'execute');
    assert.strictEqual(sentReq.sessionId, 'session-456');
    assert.strictEqual(sentReq.payload.code, 'var x = 1;');
    assert.ok(sentReq.id);

    // Simulate response payload arriving from stdout
    const mockResponse = {
      id: sentReq.id,
      payload: {
        success: true,
        outputs: [],
        variables: [{ name: 'x', type: 'int', value: '1' }],
        errors: [],
        executionTime: 12
      }
    };

    clientPrivate.handleLine(JSON.stringify(mockResponse));

    const response = await execPromise;
    assert.ok(response.success);
    assert.strictEqual(response.variables.length, 1);
    assert.strictEqual(response.variables[0].name, 'x');
    assert.strictEqual(response.variables[0].value, '1');

    client.dispose();
  });

  test('Rejects pending requests upon disposal', async () => {
    const client = new KernelClient('dummy-path');
    const clientPrivate = client as any;
    clientPrivate.process.send = () => {};
    clientPrivate.process.start = () => {};
    clientPrivate.process.isAlive = () => true;

    const execPromise = client.execute('session-789', 'print("Disposed soon");');

    // Dispose client while execution request is pending
    client.dispose();

    try {
      await execPromise;
      assert.fail('Should have thrown an error on disposal');
    } catch (err: any) {
      assert.ok(err.message.includes('disposed'));
    }
  });
});
