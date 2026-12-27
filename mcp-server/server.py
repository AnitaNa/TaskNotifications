import os
from dotenv import load_dotenv
from langchain_openai import OpenAIEmbeddings
from mcp.server.mcpserver import MCPServer
from pgvector.psycopg import register_vector
import psycopg

load_dotenv()

DATABASE_URL = os.environ["DATABASE_URL"]
embeddings = OpenAIEmbeddings(model="text-embedding-3-small")
mcp = MCPServer("taskflow-rag")


def query_task_chunks(query: str, top_k: int = 3) -> list[dict]:
    bounded_k = max(1, min(top_k, 10))
    query_vector = embeddings.embed_query(query)

    with psycopg.connect(DATABASE_URL) as conn:
        register_vector(conn)
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    task_id,
                    chunk_index,
                    content,
                    1 - (embedding <=> %s::vector) AS cosine_similarity
                FROM task_chunks
                ORDER BY embedding <=> %s::vector
                LIMIT %s;
                """,
                (query_vector, query_vector, bounded_k),
            )
            rows = cur.fetchall()

    return [
        {
            "task_id": task_id,
            "chunk_index": chunk_index,
            "content": content,
            "similarity": round(float(similarity), 4),
        }
        for task_id, chunk_index, content, similarity in rows
    ]


@mcp.tool()
def search_tasks(query: str, top_k: int = 3) -> list[dict]:
    """Search TaskFlow task chunks in PostgreSQL using pgvector cosine similarity."""
    return query_task_chunks(query=query, top_k=top_k)


if __name__ == "__main__":
    mcp.run()