import math
from dotenv import load_dotenv
from langchain_openai import OpenAIEmbeddings

load_dotenv()

embeddings = OpenAIEmbeddings(model="text-embedding-3-small")

tasks = [
    "Renew the SSL certificate for the broker portal before January 15.",
    "Fix missing ZIP codes in the nightly CSV loan import job.",
    "Update TLS security certificates on the production web server.",
]

vectors = embeddings.embed_documents(tasks)

print(f"Embedded {len(vectors)} tasks")
print(f"Dimensions per vector: {len(vectors[0])}")
print(f"First 5 numbers of task 1: {vectors[0][:5]}\n")

# Compare a search query against all 3 tasks using cosine similarity
query = "which task about website certification?"
query_vector = embeddings.embed_query(query)

def cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    return dot / (norm_a * norm_b)

print(f"Query: {query}\n")
for task, vec in zip(tasks, vectors):
    score = cosine_similarity(query_vector, vec)
    print(f"Score {score:.4f} -> {task}")