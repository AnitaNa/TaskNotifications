import json
import os
import sys
from pathlib import Path

import httpx
from dotenv import load_dotenv
from openai import OpenAI

load_dotenv()
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

client = OpenAI()
API_BASE_URL = os.getenv("API_BASE_URL", "http://localhost:5290")
MODEL_NAME = os.getenv("OPENAI_AGENT_MODEL", "gpt-5.5")


def get_all_tasks() -> list[dict]:
    """Calls GET /api/tasks/GetAllTask."""
    response = httpx.get(f"{API_BASE_URL}/api/tasks/GetAllTask", timeout=15.0)
    response.raise_for_status()
    return response.json()


def get_task_by_id(task_id: int) -> dict:
    """Calls GET /api/tasks/GetTask/{id}."""
    response = httpx.get(f"{API_BASE_URL}/api/tasks/GetTask/{task_id}", timeout=15.0)
    response.raise_for_status()
    return response.json()


def search_tasks_semantic(query: str, top_k: int = 3) -> list[dict]:
    """Calls POST /api/tasks/SemanticSearch (which spawns search_tasks.py via uv)."""
    clamped_top_k = max(1, min(20, top_k))
    response = httpx.post(
        f"{API_BASE_URL}/api/tasks/SemanticSearch",
        json={"query": query, "topK": clamped_top_k},
        timeout=60.0,
    )
    response.raise_for_status()
    return response.json()


def draft_notification(task_id: int, message: str) -> dict:
    """Drafts a reminder locally without mutating tasks or sending notifications."""
    return {"status": "drafted", "task_id": task_id, "message": message}


AVAILABLE_TOOLS = {
    "get_all_tasks": get_all_tasks,
    "get_task_by_id": get_task_by_id,
    "search_tasks_semantic": search_tasks_semantic,
    "draft_notification": draft_notification,
}

TOOLS = [
    {
        "type": "function",
        "name": "get_all_tasks",
        "description": "Returns all tasks from TaskFlowLab via GET /api/tasks/GetAllTask.",
        "parameters": {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        },
        "strict": True,
    },
    {
        "type": "function",
        "name": "get_task_by_id",
        "description": "Returns a single task by ID via GET /api/tasks/GetTask/{id}.",
        "parameters": {
            "type": "object",
            "properties": {
                "task_id": {"type": "integer", "description": "Numeric task ID."},
            },
            "required": ["task_id"],
            "additionalProperties": False,
        },
        "strict": True,
    },
    {
        "type": "function",
        "name": "search_tasks_semantic",
        "description": "Semantic search over tasks via POST /api/tasks/SemanticSearch.",
        "parameters": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Natural-language search query."},
                "top_k": {"type": "integer", "description": "Max results to return (1-20)."},
            },
            "required": ["query", "top_k"],
            "additionalProperties": False,
        },
        "strict": True,
    },
    {
        "type": "function",
        "name": "draft_notification",
        "description": "Drafts a reminder message for a task without modifying backend state.",
        "parameters": {
            "type": "object",
            "properties": {
                "task_id": {"type": "integer", "description": "Task ID to reference."},
                "message": {"type": "string", "description": "Draft reminder text."},
            },
            "required": ["task_id", "message"],
            "additionalProperties": False,
        },
        "strict": True,
    },
]


def run_agent(user_prompt: str, max_steps: int = 5, verbose: bool = True) -> dict:
    input_items = [{"role": "user", "content": user_prompt}]
    steps: list[dict] = []
    drafts: list[dict] = []

    for step in range(1, max_steps + 1):
        if verbose:
            print(f"\n--- Step {step} ---", file=sys.stderr)

        response = client.responses.create(
            model=MODEL_NAME,
            tools=TOOLS,
            input=input_items,
        )

        input_items += response.output
        tool_calls = [item for item in response.output if item.type == "function_call"]

        if not tool_calls:
            return {
                "answer": response.output_text,
                "steps": steps,
                "drafts": drafts,
            }

        for call in tool_calls:
            fn = AVAILABLE_TOOLS.get(call.name)
            try:
                args = json.loads(call.arguments)
            except json.JSONDecodeError as exc:
                args = {}
                result = {"error": f"Invalid arguments JSON: {exc}"}
            else:
                if verbose:
                    print(f"-> Calling {call.name}({args})", file=sys.stderr)

                if fn is None:
                    result = {"error": f"Unknown tool: {call.name}"}
                else:
                    try:
                        result = fn(**args)
                    except Exception as exc:
                        result = {"error": str(exc)}

            if (
                call.name == "draft_notification"
                and isinstance(result, dict)
                and result.get("status") == "drafted"
            ):
                drafts.append(result)

            steps.append({"tool": call.name, "args": args, "result": result})

            if verbose:
                print(f"<- Result: {result}", file=sys.stderr)

            input_items.append(
                {
                    "type": "function_call_output",
                    "call_id": call.call_id,
                    "output": json.dumps(result),
                }
            )

    return {
        "answer": "Stopped: reached max_steps.",
        "steps": steps,
        "drafts": drafts,
    }


if __name__ == "__main__":
    json_mode = "--json" in sys.argv
    args = [a for a in sys.argv[1:] if a != "--json"]
    prompt = " ".join(args).strip() or (
        "Find tasks related to notifications or vectors and draft a reminder "
        "for the highest-priority incomplete one."
    )

    output = run_agent(prompt, verbose=not json_mode)

    if json_mode:
        print(json.dumps(output))
    else:
        print("\nAgent Final Answer:\n" + output["answer"])
        for draft in output["drafts"]:
            print(f"[DRAFT CREATED] Task #{draft['task_id']}: {draft['message']}")