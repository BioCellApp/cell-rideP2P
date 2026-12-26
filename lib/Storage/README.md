# Storage Component

## Overview
The `Storage` component is an **Asynchronous SCXML Module** responsible for persisting application data (Identity, Session Keys, Reputation, and Friends) via an underlying SQLite database.

## Architecture
- **Type**: Asynchronous (SCXML)
- **Invocation**: Must be loaded via `<invoke src="../lib/Storage/Storage.scxml" id="Storage" autoforward="true"/>`.
- **Dependencies**: 
  - Depends on `Storage.proto` for message definitions.
  - Depends on `SQLite` (Synchronous C++ Native Module) for underlying database execution.

## Initialization
Send `Storage.InitDB` to initialize the databases (creates necessary tables if they don't exist). Wait for `Storage.InitDB_Result`.

## Key Interfaces
- `Storage.InitDB` -> `Storage.InitDB_Result`
- `Storage.SaveIdentity` / `Storage.LoadIdentity` / ~~`Storage.CheckIdentity`~~ / `Storage.DeleteIdentity`
- `Storage.SaveSessionKey` / `Storage.LoadSessionKeys`
- `Storage.SaveReputation` / `Storage.LoadReputation`
- `Storage.LoadFriends` / `Storage.LoadExtremeRatings`

**Note**: All results are emitted as `.Result` events defined in `Storage.proto`.
