import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';

const records = {
  jobs: ['jobs', 'jobType', 'entityName', 'frequencyGroup'],
  'linked-services': ['linkedServices', 'sourceName', 'sourceType', 'configJson'],
  'source-details': ['sourceDetails', 'jobId', 'sourceEntityName', 'sourceSelectQuery'],
  transformations: ['transformations', 'jobId', 'transformationName', 'parameters'],
  'service-configs': ['serviceConfigs', 'jobId', 'serviceType', 'configValue'],
  dependencies: ['dependencies', 'jobId', 'dependentJobId'],
  domains: ['domains', 'domainName'],
  'domain-mappings': ['domainMappings', 'jobId'],
};
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const token = /\${ENV\.([A-Za-z][A-Za-z0-9_]*)}/g;
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = value => typeof value === 'string' && value.trim().length > 0;
const validId = value => typeof value === 'string' ? uuid.test(value) : Number.isSafeInteger(value) && value > 0;
const repositoryEntries = new Set(['.git', '.gitignore', '.gitattributes', 'AGENTS.md', 'README.md', 'LICENSE']);

async function validate(root, options) {
  const errors = [];
  const issue = (file, message) => errors.push(`${file}: ${message}`);
  const folders = new Map(Object.keys(records).map(name => [name, []]));
  const documents = new Map();
  const ids = new Map();

  async function readObject(file, label) {
    let source;
    try {
      source = await readFile(file, 'utf8');
    } catch (error) {
      issue(label, `cannot read file (${error.code})`);
      return {};
    }
    try {
      const data = JSON.parse(source.replace(/^\uFEFF/, ''));
      if (isObject(data)) return data;
    } catch {
      issue(label, 'invalid JSON');
      return {};
    }
    issue(label, 'expected a JSON object');
    return {};
  }

  async function scan(relative = '') {
    const entries = await readdir(path.join(root, relative), { withFileTypes: true });
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const file = relative ? `${relative}/${entry.name}` : entry.name;
      if (!relative && repositoryEntries.has(entry.name)) continue;
      if (entry.isSymbolicLink()) {
        issue(file, 'symbolic links are outside the supported package shape');
        continue;
      }
      if (entry.isDirectory()) {
        if (relative || folders.has(entry.name) || entry.name === 'client') await scan(file);
        else issue(file, 'unexpected folder inside contract root');
        continue;
      }
      if (file === 'deployment-variable-manifest.json') continue;
      const folder = file.split('/')[0];
      if (!['metadata.json', 'client/client.json'].includes(file) && !(relative && folders.has(folder) && file.endsWith('.json'))) {
        issue(file, 'unexpected file inside contract root');
        continue;
      }
      const data = await readObject(path.join(root, file), file);
      documents.set(file, data);
      if (!folders.has(folder)) continue;
      folders.get(folder).push({ file, data });
      if (!validId(data.id)) issue(file, 'expected a UUID or a positive safe integer in id');
      else {
        const key = typeof data.id === 'string' ? data.id.toLowerCase() : data.id;
        const folderIds = ids.get(folder) ?? new Map();
        if (folderIds.has(key)) issue(file, `id also appears in ${folderIds.get(key)}`);
        else folderIds.set(key, file);
        ids.set(folder, folderIds);
      }
      for (const field of records[folder].slice(1)) {
        const allowsObject = ['configJson', 'sourceSelectQuery', 'parameters', 'configValue'].includes(field);
        const valid = field.endsWith('Id') ? validId(data[field]) : isText(data[field]) || (allowsObject && isObject(data[field]));
        if (!valid) issue(file, `missing or invalid ${field}`);
      }
    }
  }

  await scan();
  const metadata = documents.get('metadata.json') ?? {};
  if (!/^2\.\d+\.\d+$/.test(metadata.contractVersion ?? '') || !isObject(metadata.summary)) {
    issue('metadata.json', 'expected a V2 contractVersion and summary object');
  }
  if (metadata.packageType !== undefined && metadata.packageType !== 'metadata-v2') {
    issue('metadata.json', 'expected packageType metadata-v2');
  }
  for (const [folder, [key]] of Object.entries(records)) {
    const count = folders.get(folder).length;
    if ((count || metadata.summary?.[key] !== undefined) && metadata.summary?.[key] !== count) {
      issue('metadata.json', `summary.${key} must equal ${count}`);
    }
  }

  function index(folder, field = 'id') {
    return new Map(folders.get(folder).map(({ data }) => [data[field], data])
      .filter(([key]) => field === 'id' ? validId(key) : isText(key)));
  }
  const jobs = index('jobs');
  const services = index('linked-services');
  const domains = index('domains');
  const domainNames = index('domains', 'domainName');
  const dependencies = new Map([...jobs.keys()].map(id => [id, new Set()]));
  const sourceCounts = new Map();
  const jobNames = new Set();
  for (const { file, data } of folders.get('jobs')) {
    const key = typeof data.entityName === 'string' ? data.entityName.trim().toLowerCase() : '';
    if (key && jobNames.has(key)) issue(file, 'entityName duplicates another job name');
    jobNames.add(key);
  }

  function reference(file, field, key, entries) {
    if (!entries.has(key)) issue(file, `${field} does not resolve within this contract`);
  }
  for (const folder of ['source-details', 'transformations', 'service-configs', 'dependencies', 'domain-mappings']) {
    for (const { file, data } of folders.get(folder)) {
      reference(file, 'jobId', data.jobId, jobs);
      if (data.clientId !== undefined && data.clientId !== metadata.clientId) issue(file, 'clientId differs from metadata.json');
      if (folder === 'source-details' && data.linkedServiceConfigId != null) {
        reference(file, 'linkedServiceConfigId', data.linkedServiceConfigId, services);
      }
      if (folder === 'source-details') {
        sourceCounts.set(data.jobId, (sourceCounts.get(data.jobId) ?? 0) + 1);
      }
      if (folder === 'service-configs') {
        if (!isObject(data.configValue) || data.configValue.schema_version !== '1.0' || !isObject(data.configValue.execution)) {
          issue(file, 'expected an object with configValue.schema_version 1.0 and execution');
        }
        for (const field of ['source_linked_service_config_id', 'target_linked_service_config_id']) {
          if (data.configValue?.[field] != null) reference(file, field, data.configValue[field], services);
        }
      }
      if (folder === 'domain-mappings') {
        if (data.domainId != null) reference(file, 'domainId', data.domainId, domains);
        else reference(file, 'domainName', data.domainName, domainNames);
      }
      if (folder !== 'dependencies') continue;
      reference(file, 'dependentJobId', data.dependentJobId, jobs);
      if (data.jobId === data.dependentJobId) issue(file, 'job cannot depend on itself');
      const upstream = dependencies.get(data.jobId);
      if (!upstream || !jobs.has(data.dependentJobId)) continue;
      if (upstream.has(data.dependentJobId)) issue(file, 'duplicate dependency edge');
      upstream.add(data.dependentJobId);
    }
  }

  for (const { file, data } of folders.get('jobs')) {
    const type = isText(data.jobType) ? data.jobType.trim().toLowerCase() : '';
    if (type === 'ingestion' && sourceCounts.get(data.id) !== 1) issue(file, 'ingestion requires exactly one source detail');
  }

  const dependents = new Map([...jobs.keys()].map(id => [id, []]));
  for (const [job, upstream] of dependencies) {
    for (const id of upstream) dependents.get(id).push(job);
  }
  const ready = [...jobs.keys()].filter(id => !dependencies.get(id).size);
  for (let i = 0; i < ready.length; i++) {
    for (const id of dependents.get(ready[i])) {
      dependencies.get(id).delete(ready[i]);
      if (!dependencies.get(id).size) ready.push(id);
    }
  }
  if (ready.length !== jobs.size) issue('dependencies', 'dependency cycle detected');

  let manifestPath = options.manifest;
  if (!manifestPath) {
    const candidates = [path.join(root, 'deployment-variable-manifest.json')];
    if (path.basename(path.resolve(root)) === 'contract-template') {
      candidates.push(path.resolve(root, '..', 'deployment-variable-manifest.json'));
    }
    for (const candidate of candidates) {
      const info = await stat(candidate).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
      if (info?.isFile()) {
        manifestPath = candidate;
        break;
      }
    }
  }
  const manifest = manifestPath ? await readObject(manifestPath, 'manifest') : {};
  const declarations = new Map();
  if (manifestPath && (!Array.isArray(manifest.variables) || !Array.isArray(manifest.environments))) {
    issue('manifest', 'expected variables and environments arrays');
  }
  for (const entry of Array.isArray(manifest.variables) ? manifest.variables : []) {
    if (typeof entry?.name !== 'string' || !/^[A-Za-z][A-Za-z0-9_]*$/.test(entry.name)
        || entry.token !== '${ENV.' + entry.name + '}' || declarations.has(entry.name)
        || typeof entry.secret !== 'boolean' || !Array.isArray(entry.scope)
        || entry.scope.some(folder => !folders.has(folder))) {
      issue('manifest', 'invalid or duplicate variable declaration');
      continue;
    }
    declarations.set(entry.name, entry);
  }

  const values = new Map();
  if (options.values) {
    const valueSet = await readObject(options.values, 'value set');
    if (!Array.isArray(valueSet.values) || !Array.isArray(manifest.environments)
        || !manifest.environments.includes(valueSet.environment)) issue('value set', 'invalid values or environment');
    for (const item of Array.isArray(valueSet.values) ? valueSet.values : []) {
      const entry = declarations.get(item?.name);
      if (!entry || values.has(item.name) || !isText(item.value) || /[\x00-\x1f"\\]/.test(item.value)
          || item.value.includes('${ENV.') || (entry.secret && !/^secret:\/\/[A-Za-z0-9_./:-]+$/.test(item.value))) {
        issue('value set', 'invalid, duplicate, or undeclared value');
        continue;
      }
      values.set(item.name, item.value);
    }
    for (const [name, entry] of declarations) {
      if (entry.required && !values.has(name)) issue('value set', `missing required ${name}`);
    }
  }

  function validateTokens(value, file, folder) {
    if (typeof value === 'string') {
      for (const [, name] of value.matchAll(token)) {
        if (!declarations.get(name)?.scope.includes(folder)) issue(file, `${name} is undeclared or outside its scope`);
        else if (options.values && !values.has(name)) issue(file, `value set lacks ${name}`);
      }
      if (value.replace(token, '').includes('${ENV.')) issue(file, 'malformed environment token');
    } else if (isObject(value)) {
      for (const [key, child] of Object.entries(value)) {
        if (key.includes('${ENV.')) issue(file, 'environment tokens must be in values');
        validateTokens(child, file, folder);
      }
    } else if (Array.isArray(value)) {
      for (const child of value) validateTokens(child, file, folder);
    }
  }
  for (const [file, data] of documents) {
    if (['jobs', 'linked-services'].includes(file.split('/')[0]) && data.clientId !== undefined && data.clientId !== metadata.clientId) {
      issue(file, 'clientId differs from metadata.json');
    }
    for (const field of ['configJson', 'sourceSelectQuery', 'parameters']) {
      if (typeof data[field] === 'string' && (field !== 'sourceSelectQuery' || /^[{\[]/.test(data[field].trim()))) {
        try {
          if (!isObject(JSON.parse(data[field]))) issue(file, `${field} must encode an object`);
        } catch {
          issue(file, `invalid JSON in ${field}`);
        }
      }
    }
    validateTokens(data, file, file.split('/')[0]);
  }
  return { errors, count: [...folders.values()].reduce((count, items) => count + items.length, 0) };
}

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { manifest: { type: 'string' }, values: { type: 'string' }, help: { type: 'boolean' } },
  });
  if (values.help) {
    console.log('Usage: npm run validate:metadata -- <contract-root> [--manifest <file>] [--values <file>]');
  } else {
    if (positionals.length !== 1) throw new Error('Expected one contract root. Run with --help for usage.');
    const result = await validate(positionals[0], values);
    if (result.errors.length) {
      console.error(result.errors.join('\n'));
      process.exitCode = 1;
    } else {
      const bindings = values.values ? ' Value-set coverage checked.' : ' Target value set unchecked.';
      console.log(`Structural checks passed for ${result.count} records.${bindings} Run client release validation before promotion.`);
    }
  }
} catch (error) {
  console.error(error.code ? `Metadata validation could not finish (${error.code}).` : error.message);
  process.exitCode = 1;
}
