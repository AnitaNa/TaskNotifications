import os
from pathlib import Path

from dotenv import load_dotenv
import httpx
from langchain_openai import OpenAIEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pgvector.psycopg import register_vector
import psycopg

load_dotenv(Path(__file__).resolve().parent / ".env")

DATABASE_URL = os.environ["DATABASE_URL"]
TASKFLOW_API_URL = os.environ["TASKFLOW_API_URL"]
TASKFLOW_API_TOKEN = os.getenv("TASKFLOW_API_TOKEN")


def _get_field(task: dict, *names: str):
    for name in names:
        if name in task and task[name] is not None:
            return task[name]
    return None


def format_task_text(task: dict) -> str:
    title = _get_field(task, "title", "Title") or ""
    description = _get_field(task, "description", "Description") or ""
    is_complete = bool(_get_field(task, "isComplete", "IsComplete"))
    priority = _get_field(task, "priority", "Priority")
    updated_at = _get_field(task, "updatedAtUtc", "UpdatedAtUtc")

    lines = [
        f"Title: {title}",
        f"Description: {description}" if description else "",
        f"Status: {'Completed' if is_complete else 'Open'}",
        f"Priority: {priority}" if priority is not None else "",
        f"UpdatedAtUtc: {updated_at}" if updated_at else "",
    ]
    return "\n".join(line for line in lines if line)


def fetch_tasks() -> list[tuple[str, str, str | None]]:
    headers = {"Authorization": f"Bearer {TASKFLOW_API_TOKEN}"} if TASKFLOW_API_TOKEN else {}

    with httpx.Client(timeout=15.0, headers=headers) as client:
        response = client.get(TASKFLOW_API_URL)
        response.raise_for_status()
        data = response.json()

    items = data if isinstance(data, list) else data.get("items", [])
    tasks_by_id: dict[str, tuple[str, str, str | None]] = {}

    for item in items:
        raw_id = _get_field(item, "id", "Id")
        if raw_id is None:
            continue

        task_id = str(raw_id)
        updated_at_raw = _get_field(item, "updatedAtUtc", "UpdatedAtUtc")
        updated_at = str(updated_at_raw) if updated_at_raw is not None else None
        text = format_task_text(item)

        if text.strip():
            tasks_by_id[task_id] = (task_id, text, updated_at)

    return list(tasks_by_id.values())


def sync_tasks() -> None:
    tasks = fetch_tasks()
    if not tasks:
        print("No tasks returned from backend.")
        return

    active_ids = [task_id for task_id, _, _ in tasks]
    splitter = RecursiveCharacterTextSplitter(chunk_size=180, chunk_overlap=40)
    embeddings = OpenAIEmbeddings(model="text-embedding-3-small")

    with psycopg.connect(DATABASE_URL) as conn:
        register_vector(conn)
        with conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS task_chunks (
                    task_id TEXT NOT NULL,
                    chunk_index INT NOT NULL,
                    content TEXT NOT NULL,
                    embedding vector(1536) NOT NULL,
                    source_updated_at TEXT,
                    PRIMARY KEY (task_id, chunk_index)
                );
                """
            )
            cur.execute(
                """
                ALTER TABLE task_chunks
                ADD COLUMN IF NOT EXISTS source_updated_at TEXT;
                """
            )
            cur.execute(
                """
                CREATE INDEX IF NOT EXISTS task_chunks_embedding_hnsw
                ON task_chunks USING hnsw (embedding vector_cosine_ops);
                """
            )

            cur.execute(
                "DELETE FROM task_chunks WHERE NOT (task_id = ANY(%s));",
                (active_ids,),
            )

            cur.execute(
                """
                SELECT task_id, MAX(source_updated_at)
                FROM task_chunks
                WHERE task_id = ANY(%s)
                GROUP BY task_id;
                """,
                (active_ids,),
            )
            existing_timestamps = {row[0]: row[1] for row in cur.fetchall()}

            changed_tasks = [
                (task_id, text, updated_at)
                for task_id, text, updated_at in tasks
                if updated_at is None or existing_timestamps.get(task_id) != updated_at
            ]

            if not changed_tasks:
                conn.commit()
                print("All tasks up to date; no embeddings needed.")
                return

            rows_to_embed: list[tuple[str, int, str, str | None]] = []
            for task_id, text, updated_at in changed_tasks:
                chunks = splitter.split_text(text)
                cur.execute(
                    "DELETE FROM task_chunks WHERE task_id = %s AND chunk_index >= %s;",
                    (task_id, len(chunks)),
                )
                for chunk_index, chunk in enumerate(chunks):
                    rows_to_embed.append((task_id, chunk_index, chunk, updated_at))

            if not rows_to_embed:
                conn.commit()
                print("No chunks to embed.")
                return

            vectors = embeddings.embed_documents([row[2] for row in rows_to_embed])

            for (task_id, chunk_index, content, updated_at), vector in zip(
                rows_to_embed, vectors
            ):
                cur.execute(
                    """
                    INSERT INTO task_chunks (
                        task_id, chunk_index, content, embedding, source_updated_at
                    )
                    VALUES (%s, %s, %s, %s, %s)
                    ON CONFLICT (task_id, chunk_index) DO UPDATE
                    SET content = EXCLUDED.content,
                        embedding = EXCLUDED.embedding,
                        source_updated_at = EXCLUDED.source_updated_at;
                    """,
                    (task_id, chunk_index, content, vector, updated_at),
                )

        conn.commit()

    print(
        f"Updated {len(changed_tasks)} changed tasks "
        f"({len(rows_to_embed)} chunks) in task_chunks."
    )


if __name__ == "__main__":
    sync_tasks()