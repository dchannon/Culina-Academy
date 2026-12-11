# Culina Academy

This repository is the reference for agent-assisted Data Culina metadata authoring. For documentation work, edit Academy as requested. For metadata work, use the client artifact repository and contract root specified by the user.

1. Read the [authoring workflow](docs/agent-authoring/README.md) and [artifact reference](docs/agent-authoring/artifact-reference.md). Read the client repository's instructions and inspect its existing metadata and release checks.
2. Confirm the requested workload, target runtime and expected outcome. Use a nearby working artifact and the [Academy examples](examples/current/README.md) to ground object shapes. Ask for missing source, grain, write behavior or deletion intent where it affects the result.
3. Make the smallest coherent metadata change. Preserve existing IDs, logical identities, provenance and unknown fields. Use the client's ID convention for new records. Include required companion records, dependencies and manifest declarations.
4. Keep new example workloads inactive. Use portable environment bindings and logical secret names. Keep secret values and client data out of commits and chat.
5. Run the [validation commands](docs/agent-authoring/README.md#validate-and-review). Return the diff, changed identities and references, exact checks run and anything the reviewer still needs to verify. Keep registration, activation and execution in the client's approved release path.
