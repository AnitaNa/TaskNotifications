using TaskFlowLab.Models;

namespace TaskFlowLab.DTOs;

public record TaskResponse(
    int Id,
    string Title,
    string? Description,
    bool IsComplete,
    TaskPriority Priority,
    DateTime UpdatedAtUtc
);

public record UpdateTaskRequest(
    string Title,
    string? Description,
    bool IsComplete,
    TaskPriority Priority
);