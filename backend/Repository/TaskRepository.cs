using Microsoft.EntityFrameworkCore;
using TaskFlowLab.Models;
using TaskFlowLab.Data;
using System.Data.Common;

namespace TaskFlowLab.Repository;

public class TaskRepository
{
    private readonly AppDbContext _db;

    public TaskRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<List<TaskItem>> GetAllAsync(CancellationToken ct = default)
    {
        return await _db.Tasks
        .AsNoTracking()
        .OrderBy(t => t.Id)
        .ToListAsync(ct);
    }

    public async Task<TaskItem?> GetByIdAsync(int id,CancellationToken ct = default)
    {
        return await _db.Tasks
        .AsNoTracking()
        .FirstOrDefaultAsync(t => t.Id == id, ct);
    }

    public async Task<TaskItem> AddAsync(TaskItem task, CancellationToken ct = default)
    {
        _db.Tasks.Add(task);
        await _db.SaveChangesAsync(ct);
        return task;
    }

    public async Task<bool> UpdateAsync(TaskItem updated, CancellationToken ct = default)
    {
        var existing = await _db.Tasks.FirstOrDefaultAsync(t => t.Id == updated.Id, ct);
        if (existing is null)
        {
            return false;
        }

        existing.Title = updated.Title;
        existing.Description = updated.Description;
        existing.IsComplete = updated.IsComplete;
        existing.Priority = updated.Priority;
        existing.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync(ct);
        return true;
    }

   public async Task<bool> DeleteAsync(int id, CancellationToken ct = default)
    {
        var existing = await _db.Tasks.FirstOrDefaultAsync(t => t.Id == id, ct);
        if (existing is null)
        {
            return false;
        }

        _db.Tasks.Remove(existing);
        await _db.SaveChangesAsync(ct);
        return true;
    }
}