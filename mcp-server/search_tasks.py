import argparse
import json
import os
from pathlib import Path
from dotenv import load_dotenv
from langchain_openai import OpenAIEmbeddings
from pgvector.psycopg import register_vector
import psycopg

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

parser = argparse.ArgumentParser()
parser.add_argument("query", nargs="*", default=["website security certificates"])
parser.add_argument("--top-k", type=int, default=3)
parser.add_argument("--json", action="store_true")
args = parser.parse_args()

DATABASE_URL = os.environ["DATABASE_URL"]
query = " ".join(args.query)
top_k = args.top_k

embeddings = OpenAIEmbeddings(model="text-embedding-3-small")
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
                embedding <=> %s::vector AS cosine_distance,
                1 - (embedding <=> %s::vector) AS cosine_similarity
            FROM task_chunks
            ORDER BY embedding <=> %s::vector
            LIMIT %s;
            """,
            (query_vector, query_vector, query_vector, top_k),
        )
        rows = cur.fetchall()

results = [
    {
        "taskId": task_id,
        "chunkIndex": chunk_index,
        "content": content,
        "cosineDistance": float(distance),
        "cosineSimilarity": float(similarity),
    }
    for task_id, chunk_index, content, distance, similarity in rows
]

if args.json:
    print(json.dumps(results))
else:
    print(f"Query: {query}\n")
    for r in results:
        print(
            f"[{r['taskId']}#{r['chunkIndex']}] "
            f"sim={r['cosineSimilarity']:.4f} dist={r['cosineDistance']:.4f} -> {r['content']}"
        )