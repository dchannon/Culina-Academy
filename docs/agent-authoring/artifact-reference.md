# Metadata Artifact Reference

This reference covers ordinary expanded V2 metadata for Runtime 0.2.60. The export's `contractVersion` is a separate version axis, such as `2.0.0`. Use the client runtime and exporter versions to choose supported features.

## Contract Root

The editable contract contains `metadata.json` and one UTF-8 JSON object per record in its type folder. Preserve the export envelope, producer fields, inventory and any exporter checksums. A release ZIP contains the files at its root, including `deployment-variable-manifest.json` when used and optional `client/client.json`. Keep external value sets, samples and model design files beside the contract root. Use the client's exporter to refresh inventory and checksums before release.

## Record Families

| Folder | Common fields and references | Logical identity to preserve |
| --- | --- | --- |
| `jobs/` | `id`, `entityName`, `jobType`, `frequencyGroup`, `isActive` | Entity name |
| `linked-services/` | `id`, `sourceName`, `sourceType`, `configJson` | Source name and type |
| `source-details/` | `id`, `jobId`, `linkedServiceConfigId` where used, `sourceEntityName`, `sourceSelectQuery`, extraction and staging fields | Job and source entity |
| `transformations/` | `id`, `jobId`, `transformationName`, `parameters` with sources, ordered steps and target, quality flags | Job and transformation name |
| `service-configs/` | `id`, `jobId`, `serviceType`, `configValue` object with `schema_version`, `execution`, `parameters` | Job and service type |
| `dependencies/` | `id`, `jobId` (consumer), `dependentJobId` (prerequisite) | Consumer and prerequisite |
| `domains/` | `id`, `domainName` | Domain name |
| `domain-mappings/` | `id`, `jobId`, `domainId` or domain name as supported by the export | Job and domain |

Export IDs connect records inside the package. Preserve the exact ID and its JSON type in every reference. Existing exports may use integers or UUID strings. The deployment path maps records to the target's own identities. Use a reviewed migration for logical renames and a reviewed retirement for removals; a changed-only apply can retain omitted jobs and edges.

- An ingestion job has one source detail. Deliberately reuse or add a linked service and confirm the selector, staging target, keys and incremental strategy. Excel ingestion selects one workbook sheet per source detail.
- Transformations need stable aliases, ordered steps, explicit business grain, write mode and quality checks. Include dependencies for runtime prerequisites. Review full-state assumptions before overwrite, SCD2 removal detection or backfill. For incremental authoring, check timestamp precision and retain a stable batch identity.
- A service job needs a matching service configuration with a handler supported by the target runtime. Optional `source_linked_service_config_id` and `target_linked_service_config_id` inside `configValue` refer to package linked-service IDs.
- Domain mappings record ownership or grouping. Dependency edges control readiness. Review duplicate, missing and cyclic edges across the intended graph.

Use the [field reference](../reference/config-field-reference.md) for connector fields, and the [current examples](../../examples/current/README.md) for shapes.

## Bind Target Values

Declare each non-secret environment token, for example `${ENV.FREQUENCY_GROUP}`, in the manifest with its allowed object folders. A reviewed value set supplies the selected environment's values. Place tokens in values only. Use `secret://logical-name` and configure providers outside the contract. Use `storage://alias/path` for portable storage where supported. Configure approved physical layer schema mappings in deployment settings and keep authored logical layer names stable.

## Release Boundary

1. Review the Git change and run the client-approved exporter and contract validation against the intended runtime version.
2. Prepare the reviewed V2 ZIP with its SHA-256, target identity, environment and reviewed bindings using the matching release tooling. For ordinary direct SQL registration, the preparation step compiles the package before the operator connects to SQL.
3. Where using direct SQL, the approver authorizes the exact target and plan. A separate authorized deployment identity registers the reviewed plan and checks the receipt. Use the client's approved connectivity and release process.
4. Verify the registered objects before activation. Test the expected queue, output and quality evidence in the intended environment. Registration and workload execution are separate steps.
