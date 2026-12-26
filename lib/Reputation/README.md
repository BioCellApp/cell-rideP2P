# Reputation Component

## Overview
The `Reputation` component is an **Asynchronous SCXML Module** that provides high-level business logic for managing peer reputation, credit scores, and star ratings in the P2P network. It abstracts the underlying storage queries and handles data aggregation.

## Architecture
- **Type**: Asynchronous (SCXML)
- **Invocation**: Must be loaded via `<invoke src="../lib/Reputation/Reputation.scxml" id="Reputation" autoforward="true"/>`.
- **Dependencies**: 
  - Depends on `Reputation.proto` for message definitions.
  - Requires the `Storage` module to be running and accessible, as it forwards queries via `Storage.SaveReputation` and `Storage.LoadReputation`.

## Key Interfaces
- `Reputation.RatePeer` (Fire-and-forget): Update a peer's favorite/blocked status, adjust credit score delta, and submit a star rating. The component calculates the new aggregates.
- `Reputation.GetInfo`: Fetch a peer's reputation record.
- `Reputation.GetInfo_Result`: Emitted when the data is retrieved. Contains `is_favorite`, `is_blocked`, `credit_score`, `star_rating`, and `total_trips`.

## Notes
- To prevent parser errors, numerical calculations (like adding scores) enforce multiplication by 1 to ensure type safety in `exprtk` bindings.
