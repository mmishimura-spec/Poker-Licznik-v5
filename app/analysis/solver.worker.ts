import { checkedInput, solveAllocation } from './solver';
import { requestSchema, resultSchema } from './solver-protocol';

let running: { attemptId: string; requestId: string; cancelled: boolean } | null = null;

self.addEventListener('message', async (event: MessageEvent<unknown>) => {
  const started = performance.now();
  const request = requestSchema.safeParse(event.data);
  if (!request.success) return;
  const data = request.data;
  const { requestId, attemptId } = data;
  if (data.type === 'CANCEL') {
    if (running?.attemptId === attemptId && running.requestId === requestId) running.cancelled = true;
    return;
  }
  if (running) return;
  const active = { requestId, attemptId, cancelled: false };
  running = active;
  const send = (payload: object) => self.postMessage({ protocolVersion: 1, requestId, attemptId, ...payload });
  try {
    const input = await checkedInput(data.input);
    if (requestId !== input.requestId) throw new RangeError('Solver request differs');
    send({ type: 'STARTED', inputHash: input.inputHash });
    const result = await solveAllocation(input, () => active.cancelled,
      metrics => send({ type: 'PROGRESS', metrics, phase: 'SEARCH' }), undefined, started);
    if (active.cancelled) send({ type: 'CANCELLED', metrics: result.metrics });
    else send({ type: 'RESULT', result: resultSchema.parse({ ...result, attemptId }) });
  } catch (error) {
    send({ type: 'ERROR', code: error instanceof RangeError ? 'INVALID_INPUT' : 'ERROR' });
  } finally { running = null; }
});
