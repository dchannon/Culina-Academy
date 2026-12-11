import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const validator = fileURLToPath(new URL('../scripts/validate-metadata.mjs', import.meta.url));
const sample = fileURLToPath(new URL('../examples/current/', import.meta.url));
const run = promisify(execFile);

test('validates a client-side addition and reports contract reference and binding errors', async t => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), 'academy-authoring-'));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const client = path.join(workspace, 'client-metadata');
  await cp(sample, client, { recursive: true });
  const root = path.join(client, 'contract-template');
  const read = async file => JSON.parse(await readFile(path.join(root, file), 'utf8'));
  const write = (file, value) => writeFile(path.join(root, file), JSON.stringify(value));
  const args = [validator, root, '--values', path.join(client, 'value-sets', 'dev.example.json')];

  const job = await read('jobs/orders-file.json');
  const source = await read('source-details/orders-file.json');
  const metadata = await read('metadata.json');
  await write('jobs/archived-orders.json', { ...job, id: 901, entityName: 'STG.Orders_Archived' });
  const archived = {
    ...source, id: 902, jobId: 901, sourceEntityName: 'Orders_Archived', stagingTableName: 'Orders_Archived',
    sourceSelectQuery: { ...source.sourceSelectQuery, path: 'archived-orders/*.json' },
  };
  await write('source-details/archived-orders.json', archived);
  metadata.summary.jobs++;
  metadata.summary.sourceDetails++;
  await write('metadata.json', metadata);
  assert.match((await run(process.execPath, args)).stdout, /14 records\. Value-set coverage checked/);
  assert.match((await run(process.execPath, [validator, root])).stdout, /14 records\. Target value set unchecked/);

  archived.linkedServiceConfigId = 999;
  archived.sourceSelectQuery.path = '${ENV.REST_BASE_URL}';
  archived.jobId = 990;
  await write('source-details/archived-orders.json', archived);
  await assert.rejects(run(process.execPath, args), error => {
    assert.match(error.stderr, /linkedServiceConfigId does not resolve/);
    assert.match(error.stderr, /REST_BASE_URL is undeclared or outside its scope/);
    assert.match(error.stderr, /ingestion requires exactly one source detail/);
    return error.code === 1;
  });

  await write('dependencies/ingestion-depends-on-int.json', {
    id: 903, jobId: '10000000-0000-4000-8000-000000000001', dependentJobId: '10000000-0000-4000-8000-000000000003',
  });
  await assert.rejects(run(process.execPath, args), error => {
    assert.match(error.stderr, /summary\.dependencies must equal 3/);
    assert.match(error.stderr, /dependency cycle detected/);
    return error.code === 1;
  });
});
