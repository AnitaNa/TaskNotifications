using Microsoft.AspNetCore.Mvc;
using TaskFlowLab.DTOs;
using TaskFlowLab.Models;
using TaskFlowLab.Repository;

namespace TaskFlowLab.Applications.Controllers;

[ApiController]
[Route("api/[controller]")]
public class TasksController : ControllerBase
{
    private readonly TaskRepository _repo;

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

}