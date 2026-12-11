# Agent-Assisted Metadata Authoring

Use your agent harness to create or maintain Data Culina job configuration. Open your own metadata artifacts repository as the working directory and add an Academy checkout as a read-only reference. Review the [artifact reference](artifact-reference.md) before changing metadata; its authoring guidance was checked against Runtime 0.2.60.

Watch the [1:43 tutorial and follow the companion chapters](../tutorials/agent-assisted-metadata-authoring.md).

## Connect The Repositories

1. Clone or mount your organization's metadata artifact repository. Identify the directory containing the contract's `metadata.json` and job folders. Use a writable working branch.
2. Clone Academy alongside it and pin the Academy commit used for authoring. Add both directories to the harness, giving it read access to Academy and write access to the artifact worktree. For a remote harness, include an Academy checkout in its workspace or provision one using its standard repository tools.
3. Give the agent this prompt and replace the placeholders. When the harness supports persistent repo instructions, add the equivalent to the artifact repo's existing instructions.

~~~text
Work in <client-metadata-repository>. The contract root is <contract-directory>.
Use <academy-checkout>/AGENTS.md and docs/agent-authoring/README.md as reference.
Respect this artifact repository's own instructions and approved runtime version.

Change requested: <add or update a workload, source, target, and intended outcome>.
Inspect the nearest matching artifacts and existing references first.
Preserve IDs for existing records and include any required companion changes.
Use logical secret names and reviewable environment bindings. Keep new jobs inactive.
Run structural checks and the repository's approved release validation where available.
Return the patch, changed identities and dependencies, and validation results for review.
~~~

For a harness that reads repository URLs as context, use [Academy on GitHub](https://github.com/dchannon/Culina-Academy) and direct it to [AGENTS.md](../../AGENTS.md). A local checkout with Node.js is required to run the Academy structural check.

```mermaid
flowchart LR
    Academy["Academy: instructions and examples"] --> Agent["Agent harness"]
    Client["Client metadata repository"] --> Agent
    Agent --> Diff["Metadata diff and local checks"]
    Diff --> Review["Client review and release validation"]
```

## Generate Or Maintain Metadata

| Task | Start from | Confirm before editing |
| --- | --- | --- |
| Add ingestion | [File ingestion](../guides/add-file-ingestion.md) or [REST ingestion](../guides/add-rest-ingestion.md) | Source fields, connector, staging name and Full/Delta boundary |
| Add a transformation | [Transformation guide](../guides/add-transformation.md) | Upstream names, data grain, write mode, tests and downstream impact |
| Add a service job | [Service guide](../guides/add-service-job.md) | Supported handler, expected outputs and referenced services |
| Change dependencies or ownership | [Artifact reference](artifact-reference.md#record-families) | Dependency direction and whether the change affects readiness or domain membership |
| Update existing work | Closest working records in the client repo | Existing export IDs, logical names, target version, consumers and rollout impact |

For a new repository, obtain the client-approved V2 export or starter. Copy only the relevant patterns from Academy and apply your own identities, source contract, and names. Use a fresh synthetic copy for practice.

## Try A Synthetic Change

1. In a separate practice repository named `client-metadata`, copy the [example contract directory](../../examples/current/contract-template/metadata.json), its sibling [manifest](../../examples/current/deployment-variable-manifest.json), and the [DEV example value set](../../examples/current/value-sets/dev.example.json).
2. Ask the agent to add an inactive archived-orders ingestion. Use [orders-file job](../../examples/current/contract-template/jobs/orders-file.json) and its [source detail](../../examples/current/contract-template/source-details/orders-file.json) as patterns. Give each new record a fresh ID, make its job/staging names distinct, and point the new source detail at the new job and the existing [file linked service](../../examples/current/contract-template/linked-services/inbound-files.json). Set the intended relative archived-orders selector.
3. Expect two new records and increments to `summary.jobs` and `summary.sourceDetails` in `metadata.json`. The existing jobs and their dependency graph should be the same. Validate and inspect the new files in the Git diff.

## Validate And Review

Run from the Academy checkout. Substitute your actual paths. The first command checks the artifact tree and declarations. The second also checks a selected non-secret value set.

~~~sh
npm run validate:metadata -- ../client-metadata/contract-template
npm run validate:metadata -- ../client-metadata/contract-template --manifest ../client-metadata/deployment-variable-manifest.json --values ../client-metadata/value-sets/dev.example.json
~~~

The checker reads JSON objects in an expanded V2 contract, verifies inventory counts, IDs, ingestion source counts, common record references and dependency cycles, and checks environment declarations and optional value coverage. It reads a root manifest, or a sibling manifest for a directory named `contract-template`. Pass `--manifest` for another location. It prints file and field errors and exits nonzero when checks fail. It reports whether target bindings were checked.

Run the client repository's version-matched export and release checks as well. The Academy checker covers structure and references. Use the client tooling for exporter section checksums, runtime connector and transformation rules, the effective graph with deployed records, and target checks.

For review, include the files and logical objects changed, reference and environment changes, expected behavior, and exact check results. Identify which checks are pending. Use the [release boundary](artifact-reference.md#release-boundary) for preparing a reviewed export and any subsequent registration.
