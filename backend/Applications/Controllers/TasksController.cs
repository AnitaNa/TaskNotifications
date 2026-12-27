using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc;
using TaskFlowLab.DTOs;
using TaskFlowLab.Models;
using TaskFlowLab.Repository;

namespace TaskFlowLab.Applications.Controllers;

public sealed record SemanticSearchRequest(string Query, int TopK = 3);

public sealed record TaskSearchMatchDto(
    int TaskId,
    int ChunkIndex,
    string Title,
    string Snippet,
    double Similarity,
    int? Priority = null,
    bool? IsComplete = null
);

public sealed record RunAgentRequest(string Prompt);

public sealed record AgentDraftDto(
    [property: JsonPropertyName("task_id")] int TaskId,
    string Message,
    string Status
);

public sealed record AgentStepDto(
    string Tool,
    JsonElement Args,
    JsonElement Result
);

public sealed record RunAgentResponseDto(
    string Answer,
    List<AgentStepDto> Steps,
    List<AgentDraftDto> Drafts
);

internal sealed record PythonSearchResult(
    [property: JsonConverter(typeof(FlexibleIntConverter))] int TaskId,
    int ChunkIndex,
    string? Title,
    [property: JsonPropertyName("snippet")] string? Snippet,
    [property: JsonPropertyName("content")] string? Content,
    [property: JsonPropertyName("similarity")] double? Similarity,
    [property: JsonPropertyName("cosineSimilarity")] double? CosineSimilarity
);

internal sealed class FlexibleIntConverter : JsonConverter<int>
{
    public override int Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.Number && reader.TryGetInt32(out var num))
        {
            return num;
        }

        if (reader.TokenType == JsonTokenType.String && int.TryParse(reader.GetString(), out var parsed))
        {
            return parsed;
        }

        throw new JsonException($"Cannot convert token {reader.TokenType} to int.");
    }

    public override void Write(Utf8JsonWriter writer, int value, JsonSerializerOptions options) =>
        writer.WriteNumberValue(value);
}

[ApiController]
[Route("api/[controller]")]
public class TasksController : ControllerBase
{
    private readonly TaskRepository _repo;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    public TasksController(TaskRepository repo)
    {
        _repo = repo;
    }

    [HttpGet("GetAllTask")]
    public async Task<ActionResult<List<TaskItem>>> GetAll(CancellationToken ct)
    {
        var tasks = await _repo.GetAllAsync(ct);
        return Ok(tasks);
    }

    [HttpGet("GetTask/{id:int}")]
    public async Task<ActionResult<TaskItem>> GetById(int id, CancellationToken ct)
    {
        var task = await _repo.GetByIdAsync(id, ct);
        if (task is null)
        {
            return NotFound();
        }

        return Ok(task);
    }

    [HttpPost("CreateTask")]
    public async Task<ActionResult<TaskResponse>> Create(CreateTaskRequest request, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var task = new TaskItem
        {
            Title = request.Title,
            Description = request.Description,
            IsComplete = false,
            Priority = request.Priority,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        var created = await _repo.AddAsync(task, ct);

        var response = new TaskResponse(
            created.Id,
            created.Title,
            created.Description,
            created.IsComplete,
            created.Priority,
            created.UpdatedAtUtc
        );

        return CreatedAtAction(nameof(GetById), new { id = created.Id }, response);
    }

    [HttpDelete("DeleteTask/{id:int}")]
    public async Task<ActionResult> DeleteTask(int id, CancellationToken ct)
    {
        var deleted = await _repo.DeleteAsync(id, ct);
        if (!deleted)
        {
            return NotFound();
        }

        return NoContent();
    }

    [HttpPut("UpdateTask/{id:int}")]
    public async Task<ActionResult> UpdateTask(
        int id,
        UpdateTaskRequest request,
        CancellationToken ct)
    {
        var updatedTask = new TaskItem
        {
            Id = id,
            Title = request.Title,
            Description = request.Description,
            IsComplete = request.IsComplete,
            Priority = request.Priority
        };

        var updated = await _repo.UpdateAsync(updatedTask, ct);
        if (!updated)
        {
            return NotFound();
        }

        return NoContent();
    }

    [HttpPost("SemanticSearch")]
    public async Task<ActionResult<IReadOnlyList<TaskSearchMatchDto>>> SemanticSearch(
        [FromBody] SemanticSearchRequest? request,
        [FromServices] IConfiguration config,
        CancellationToken ct)
    {
        if (request is null || string.IsNullOrWhiteSpace(request.Query))
        {
            return Ok(Array.Empty<TaskSearchMatchDto>());
        }

        var topK = Math.Clamp(request.TopK <= 0 ? 3 : request.TopK, 1, 20);

        var (stdout, errorResult) = await RunPythonUvAsync(
            config,
            "RAG search",
            ["search_tasks.py", "--json", "--top-k", topK.ToString(), request.Query.Trim()],
            ct);

        if (errorResult is not null)
        {
            return errorResult;
        }

        if (string.IsNullOrWhiteSpace(stdout))
        {
            return Ok(Array.Empty<TaskSearchMatchDto>());
        }

        List<PythonSearchResult> rawMatches;
        try
        {
            rawMatches = JsonSerializer.Deserialize<List<PythonSearchResult>>(stdout, JsonOptions) ?? [];
        }
        catch (JsonException ex)
        {
            return StatusCode(
                StatusCodes.Status502BadGateway,
                $"Invalid JSON from search_tasks.py: {ex.Message}. Output: {Truncate(stdout, 500)}"
            );
        }

        if (rawMatches.Count == 0)
        {
            return Ok(Array.Empty<TaskSearchMatchDto>());
        }

        var tasksById = (await _repo.GetAllAsync(ct)).ToDictionary(t => t.Id);

        var hydrated = rawMatches.Select(r =>
        {
            tasksById.TryGetValue(r.TaskId, out var task);

            var title = !string.IsNullOrWhiteSpace(r.Title)
                ? r.Title
                : task?.Title ?? $"Task #{r.TaskId}";

            var snippet = !string.IsNullOrWhiteSpace(r.Snippet)
                ? r.Snippet
                : r.Content ?? string.Empty;

            var similarity = r.Similarity ?? r.CosineSimilarity ?? 0d;

            return new TaskSearchMatchDto(
                TaskId: r.TaskId,
                ChunkIndex: r.ChunkIndex,
                Title: title,
                Snippet: snippet,
                Similarity: similarity,
                Priority: task is null ? null : (int?)task.Priority,
                IsComplete: task?.IsComplete
            );
        }).ToList();

        return Ok(hydrated);
    }

    [HttpPost("RunAgent")]
    public async Task<ActionResult<RunAgentResponseDto>> RunAgent(
        [FromBody] RunAgentRequest? request,
        [FromServices] IConfiguration config,
        CancellationToken ct)
    {
        if (request is null || string.IsNullOrWhiteSpace(request.Prompt))
        {
            return BadRequest("Prompt is required.");
        }

        var (stdout, errorResult) = await RunPythonUvAsync(
            config,
            "Agent",
            ["agent.py", "--json", request.Prompt.Trim()],
            ct);

        if (errorResult is not null)
        {
            return errorResult;
        }

        if (string.IsNullOrWhiteSpace(stdout))
        {
            return StatusCode(StatusCodes.Status502BadGateway, "Empty response from agent.py.");
        }

        RunAgentResponseDto? result;
        try
        {
            result = JsonSerializer.Deserialize<RunAgentResponseDto>(stdout, JsonOptions);
        }
        catch (JsonException ex)
        {
            return StatusCode(
                StatusCodes.Status502BadGateway,
                $"Invalid JSON from agent.py: {ex.Message}. Output: {Truncate(stdout, 500)}"
            );
        }

        return result is null
            ? StatusCode(StatusCodes.Status502BadGateway, "Null response from agent.py.")
            : Ok(result);
    }

    private async Task<(string? Stdout, ActionResult? Error)> RunPythonUvAsync(
        IConfiguration config,
        string operationLabel,
        IReadOnlyList<string> scriptArgs,
        CancellationToken ct)
    {
        var fallbackMcpDir = Path.GetFullPath(
            Path.Combine(Directory.GetCurrentDirectory(), "..", "mcp-server"));
        var mcpDir = config["Rag:McpServerDir"]
            ?? (Directory.Exists(fallbackMcpDir)
                ? fallbackMcpDir
                : "/Users/anita/LEARNING/WEB-API/TaskFlowLab/TaskNotification/mcp-server");

        if (!Directory.Exists(mcpDir))
        {
            return (null, StatusCode(
                StatusCodes.Status502BadGateway,
                $"MCP server directory not found: {mcpDir}"
            ));
        }

        var uvPath = ResolveUvExecutable(config["Rag:UvPath"]);

        var psi = new ProcessStartInfo
        {
            FileName = uvPath,
            WorkingDirectory = mcpDir,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            CreateNoWindow = true
        };
        psi.ArgumentList.Add("run");
        psi.ArgumentList.Add("python");
        foreach (var arg in scriptArgs)
        {
            psi.ArgumentList.Add(arg);
        }

        Process? process;
        try
        {
            process = Process.Start(psi);
        }
        catch (Exception ex)
        {
            return (null, StatusCode(
                StatusCodes.Status502BadGateway,
                $"Failed to start {operationLabel} process ({uvPath}): {ex.Message}"
            ));
        }

        if (process is null)
        {
            return (null, StatusCode(
                StatusCodes.Status502BadGateway,
                $"Failed to start {operationLabel} process."
            ));
        }

        using var _ = process;
        var stdoutTask = process.StandardOutput.ReadToEndAsync(ct);
        var stderrTask = process.StandardError.ReadToEndAsync(ct);

        try
        {
            await process.WaitForExitAsync(ct);
        }
        catch (OperationCanceledException)
        {
            try
            {
                if (!process.HasExited)
                {
                    process.Kill(entireProcessTree: true);
                }
            }
            catch
            {
                // Ignore cleanup errors on canceled request
            }
            throw;
        }

        var stdout = await stdoutTask;
        var stderr = await stderrTask;

        if (process.ExitCode != 0)
        {
            return (null, StatusCode(
                StatusCodes.Status502BadGateway,
                $"{operationLabel} failed (exit {process.ExitCode}): {Truncate(stderr, 1000)}"
            ));
        }

        return (stdout, null);
    }

    private static string ResolveUvExecutable(string? configuredPath)
    {
        if (!string.IsNullOrWhiteSpace(configuredPath) && System.IO.File.Exists(configuredPath))
        {
            return configuredPath;
        }

        string[] candidates =
        [
            "/Library/Frameworks/Python.framework/Versions/3.11/bin/uv",
            "/Users/anita/.local/bin/uv",
            "/opt/homebrew/bin/uv",
            "/usr/local/bin/uv"
        ];

        return Array.Find(candidates, static path => System.IO.File.Exists(path)) ?? "uv";
    }

    private static string Truncate(string? value, int maxLength)
    {
        if (string.IsNullOrEmpty(value) || value.Length <= maxLength)
        {
            return value ?? string.Empty;
        }

        return value[..maxLength] + "...";
    }
}