# SQLite Component

## Overview
The `SQLite` component is a **Synchronous C++ Native Module** wrapper provided by the Bio.Cell framework. It enables direct execution of SQL statements and persistent database connections using `sqlite3`.

## Architecture
- **Type**: Synchronous (C++ Native `RNA` Module) / Asynchronous Wrapper
- **Primary Usage (Synchronous)**: 
  - Often initialized in an `<onentry>` block using `<script>Bio.Cell.NewRNA({"name":"SQLite"})</script>`.
  - Once instantiated, it is globally persistent across the State Machine.
  - Commands are executed synchronously via `<script>SQLite.Execute({"sql":"...", "target":"MyModelVar"})</script>`.

## Key Interfaces (Synchronous)
1. **Open DB**:
   `<script>SQLite.Open({"path":"relative/to/bin/file.db", "key":"optional_secret"})</script>`
2. **Execute Query**:
   `<script>SQLite.Execute({"sql":"SELECT * FROM table", "target":"TargetVarName"})</script>`

## Important Warnings
- **File Paths**: All paths specified in `SQLite.Open` MUST be relative to the `bin/` execution directory (e.g., `../data/my.db`).
- **XML Escaping**: When embedding SQL queries directly inside `<script>` tags, you **MUST NOT** use raw `<` or `&` characters. Use XML-escaped equivalents (`&lt;`, `&amp;`) to prevent fatal parser crashes.
- **SQL Quotes**: Use single quotes for string literals inside SQL queries. Do not double quote string values.
