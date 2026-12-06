import { checkedInput, SolverSearch } from './solver';
import { requestSchema, resultSchema } from './solver-protocol';

let running: { attemptId: string; requestId: string; cancelled: boolean } | null = null;
let retained: { token: string; attemptId: string; search: SolverSearch } | null = null;

self.addEventListener('message', async (event: MessageEvent<unknown>) => {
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
    let search: SolverSearch;
    if (data.type === 'RESUME') {
      if (!retained || retained.token !== data.resumeToken || retained.attemptId === attemptId || retained.search.input.inputHash !== data.inputHash ||
        retained.search.input.requestId !== requestId) throw new RangeError('Checkpoint is unavailable');
      search = retained.search;
      retained = null;
      search.checkFrontier();
    } else {
      const input = await checkedInput(data.input);
      if (requestId !== input.requestId) throw new RangeError('Solver request differs');
      search = new SolverSearch(input);
    }
    retained = null;
    send({ type: 'STARTED', inputHash: search.input.inputHash });
    const budget = data.type === 'RESUME' ? data.budget : search.input.budget;
    const result = await search.run(budget, () => active.cancelled,
      metrics => send({ type: 'PROGRESS', metrics, phase: 'SEARCH' }));
    if (active.cancelled) send({ type: 'CANCELLED', metrics: result.metrics });
    else {
      const canResume = !result.proof.searchComplete && result.terminationReason !== 'MEMORY_LIMIT' &&
        result.metrics.peakControlledBytes <= Math.min(budget.maxMemoryBytes, 8388608);
      const resumeToken = canResume ? crypto.randomUUID() : null;
      if (resumeToken) search.checkFrontier();
      if (resumeToken) retained = { token: resumeToken, attemptId, search };
      send({ type: 'RESULT', result: resultSchema.parse({ ...result, resumeToken, attemptId,
        metrics: { ...result.metrics, checkpointBytes: resumeToken ? result.metrics.peakControlledBytes : 0 } }) });
    }
  } catch (error) {
    send({ type: 'ERROR', code: error instanceof RangeError ? 'INVALID_INPUT' : 'ERROR' });
  } finally { running = null; }
});
