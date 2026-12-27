using TaskFlowLab.Models;

namespace TaskFlowLab.DTOs;

public record CreateTaskRequest(
    string Title,
    string? Description,
    TaskPriority Priority
);