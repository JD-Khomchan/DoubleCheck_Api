using Microsoft.AspNetCore.Mvc;
using DoubleCheckApi.Repositories;

namespace DoubleCheckApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class DoubleCheckController : ControllerBase
{
    private readonly IDoubleCheckRepository _repository;
    private readonly ILogger<DoubleCheckController> _logger;

    public DoubleCheckController(
        IDoubleCheckRepository repository,
        ILogger<DoubleCheckController> logger)
    {
        _repository = repository;
        _logger = logger;
    }

    /// <summary>
    /// GET /api/doublecheck?top=100
    /// ดึงข้อมูลล่าสุด TOP N รายการ
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> GetTop([FromQuery] int top = 100, CancellationToken ct = default)
    {
        try
        {
            if (top < 1 || top > 10000)
            {
                return BadRequest(new { error = "top must be between 1 and 10000" });
            }

            var result = await _repository.GetTopAsync(top, ct);
            return Ok(result);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error getting top {Top} records", top);
            return StatusCode(500, new { error = "Internal server error", message = ex.Message });
        }
    }

    /// <summary>
    /// GET /api/doublecheck/timeline?hours=24
    /// ดึงสถิติรายชั่วโมง เพื่อดูว่าช่วงเวลาไหนมีข้อมูล
    /// </summary>
    [HttpGet("timeline")]
    public async Task<IActionResult> GetTimeline([FromQuery] int hours = 24, CancellationToken ct = default)
    {
        try
        {
            if (hours < 1 || hours > 168) // max 1 week
            {
                return BadRequest(new { error = "hours must be between 1 and 168" });
            }

            var result = await _repository.GetTimelineStatsAsync(hours, ct);
            return Ok(result);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error getting timeline for {Hours} hours", hours);
            return StatusCode(500, new { error = "Internal server error", message = ex.Message });
        }
    }

    /// <summary>
    /// GET /api/doublecheck/recent?hours=24
    /// ดึงข้อมูลทั้งหมดย้อนหลังตามชั่วโมง
    /// </summary>
    [HttpGet("recent")]
    public async Task<IActionResult> GetRecent([FromQuery] int hours = 24, CancellationToken ct = default)
    {
        try
        {
            if (hours < 1 || hours > 168)
            {
                return BadRequest(new { error = "hours must be between 1 and 168" });
            }

            var result = await _repository.GetRecentByHourAsync(hours, ct);
            return Ok(result);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error getting recent {Hours} hours", hours);
            return StatusCode(500, new { error = "Internal server error", message = ex.Message });
        }
    }
}