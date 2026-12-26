# Safety Component

## Overview
The `Safety` component is an **Asynchronous SCXML Module** that implements emergency protocols, continuous safety monitoring, and ride auditing. It is designed to run in parallel with the main flow and detect critical safety conditions.

## Architecture
- **Type**: Asynchronous (SCXML)
- **Invocation**: Must be loaded via `<invoke src="../lib/Safety/Safety.scxml" id="Safety" autoforward="true"/>`.
- **Dependencies**: 
  - Depends on `Safety.proto` for message definitions.

## Key Interfaces
- `Safety.StartMonitoring`: Begin the safety tracking process (e.g., periodic GPS checks or heartbeat).
- `Safety.StopMonitoring`: Halt the monitoring loop.
- `Safety.TriggerEmergency`: Immediately transition to emergency state, emit alarms, and broadcast SOS messages.
- `Safety.Audit`: Perform a synchronous check logic and emit `Safety.Audit_Result`.

## State Design
- Designed to handle robust timeout and retry logics.
- Avoided using standalone non-existent `Math` DLLs for computation; uses native `<assign>` operations with type-safety checks (e.g. `(msg_count * 1) + 1`) to ensure numerical additions.
