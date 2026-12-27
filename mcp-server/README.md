# TaskFlow RAG & MCP Server (`taskflow-rag`)

A Python MCP (`stdio`) server and incremental RAG pipeline over the ASP.NET Core **TaskFlow** API, using PostgreSQL with `pgvector` and OpenAI embeddings.

## Architecture

- **Backend API:** `http://localhost:5290/api/Tasks/GetAllTask` (`TaskItem` schema: `id`, `title`, `description`, `isComplete`, `priority`, `createdAtUtc`, `updatedAtUtc`)
- **Database:** `taskflow_db` on `localhost:5433` (`Tasks`, `__EFMigrationsHistory`, and `task_chunks` with an HNSW index)
- **Runtime:** Python 3.11, `uv`, `httpx`, `pgvector`, and `mcp` (`stdio` transport)

## Folder Layout

```text
mcp-server/
├── ingest_tasks.py      # Incremental API -> chunk -> embed -> pgvector sync + stale cleanup
├── search_tasks.py      # CLI semantic search over task_chunks
├── server.py            # MCP stdio server (JSON-RPC on stdout, logs on stderr)
├── mcp.example.json     # Sample MCP client registration config (no secrets)
└── .env                 # Local config (gitignored)
```

## Setup

1. Create `.env` in `mcp-server/` (keep it gitignored):

   ```env
   DATABASE_URL=postgresql://postgres:admin123@127.0.0.1:5433/taskflow_db
   TASKFLOW_API_URL=http://localhost:5290/api/Tasks/GetAllTask
   OPENAI_API_KEY=your_openai_api_key
   ```

2. Sync dependencies with `uv`:

   ```bash
   cd /Users/anita/LEARNING/WEB-API/TaskFlowLab/TaskNotification/mcp-server
   uv sync
   ```

## Usage

### 1. Incremental Ingestion
Compares `source_updated_at` against `updatedAtUtc`, embeds only new/changed tasks, skips unchanged tasks, and deletes chunks for removed task IDs:

```bash
uv run python ingest_tasks.py
```

### 2. CLI Semantic Search
```bash
uv run python search_tasks.py "fetching data from RAG"
```

### 3. MCP `stdio` Handshake Check
Verify `stdout` only emits valid JSON-RPC frames and logs stay on `stderr`:

```bash
{
  printf '%s\n' \
    '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"cli-check","version":"0.1.0"}}}' \
    '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' \
    '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"search_tasks","arguments":{"query":"fetching data from RAG","top_k":2}}}'
  sleep 3
} | uv run python server.py > /tmp/mcp_stdout.jsonl 2> /tmp/mcp_stderr.log

cat /tmp/mcp_stdout.jsonl
cat /tmp/mcp_stderr.log
```

## Sample MCP Client Config (`mcp.example.json`)

```json
{
  "mcpServers": {
    "taskflow-rag": {
      "command": "uv",
      "args": [
        "--directory",
        "/Users/anita/LEARNING/WEB-API/TaskFlowLab/TaskNotification/mcp-server",
        "run",
        "python",
        "server.py"
      ],
      "env": {
        "DATABASE_URL": "postgresql://postgres:admin123@127.0.0.1:5433/taskflow_db",
        "TASKFLOW_API_URL": "http://localhost:5290/api/Tasks/GetAllTask",
        "OPENAI_API_KEY": "<YOUR_OPENAI_API_KEY>"
      }
    }
  }
}
```