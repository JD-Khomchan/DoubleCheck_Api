using System.Data;
using Dapper;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace DoubleCheckApi.Repositories;

public interface IDoubleCheckRepository
{
    Task<IEnumerable<dynamic>> GetTopAsync(int top = 100, CancellationToken ct = default);
    Task<IEnumerable<dynamic>> GetRecentByHourAsync(int hours = 24, CancellationToken ct = default);
    Task<IEnumerable<dynamic>> GetTimelineStatsAsync(int hours = 24, CancellationToken ct = default);
}

public class DoubleCheckRepository : IDoubleCheckRepository
{
    private readonly string _connectionString;

    public DoubleCheckRepository(IConfiguration configuration)
{
    var cs = configuration.GetConnectionString("AuditCA");
    if (string.IsNullOrWhiteSpace(cs))
        throw new InvalidOperationException("Connection string 'AuditCA' is not configured.");
    _connectionString = cs;
}

    private IDbConnection CreateConnection() => new SqlConnection(_connectionString);

    /// <summary>
    /// ดึงข้อมูลล่าสุด TOP N รายการ เรียงตาม LOAD_DT (เวลาที่โหลด) ล่าสุดก่อน
    /// </summary>
    public async Task<IEnumerable<dynamic>> GetTopAsync(int top = 100, CancellationToken ct = default)
    {
        using var conn = CreateConnection();
        const string sql = @"
            SELECT TOP (@Top) 
                LINE, MODEL, TYPE, FEEDER_NO, BARCODE, PARTS_NO, 
                LOAD_DT, validation_date, validation_source, 
                LOAD_EMP_NO, Machine, logtag, QTY
            FROM tbl_smt_doublecheck_qc 
            ORDER BY LOAD_DT DESC";
        var result = await conn.QueryAsync(sql, new { Top = top });
        return result;
    }

    /// <summary>
    /// ดึงข้อมูลย้อนหลังตามจำนวนชั่วโมงที่กำหนด (โดยใช้ LOAD_DT) เพื่อดูว่ามีข้อมูลเข้ามาหรือไม่
    /// </summary>
    public async Task<IEnumerable<dynamic>> GetRecentByHourAsync(int hours = 24, CancellationToken ct = default)
    {
        using var conn = CreateConnection();
        const string sql = @"
            SELECT 
                LINE, MODEL, TYPE, FEEDER_NO, BARCODE, PARTS_NO, 
                LOAD_DT, validation_date, validation_source, 
                LOAD_EMP_NO, Machine, logtag, QTY
            FROM tbl_smt_doublecheck_qc 
            WHERE LOAD_DT >= DATEADD(HOUR, -@Hours, GETDATE())
            ORDER BY LOAD_DT DESC";
        var result = await conn.QueryAsync(sql, new { Hours = hours });
        return result;
    }

    /// <summary>
    /// สร้างสถิติข้อมูลแบ่งตามชั่วโมง เพื่อดูว่าช่วงเวลาไหนมีข้อมูล ช่วงไหนไม่มี
    /// เหมาะสำหรับ monitoring และตรวจสอบว่า snapshot ทำงานปกติหรือไม่
    /// ไม่มีการจำกัดจำนวน เพราะเป็นการ aggregate เป็นสถิติ
    /// </summary>
    public async Task<IEnumerable<dynamic>> GetTimelineStatsAsync(int hours = 24, CancellationToken ct = default)
    {
        using var conn = CreateConnection();
        const string sql = @"
            WITH HourlyData AS (
                -- Aggregate by LOAD_DT (load time)
                SELECT 
                    DATEPART(HOUR, LOAD_DT) as Hour,
                    CAST(LOAD_DT AS DATE) as Date,
                    COUNT(*) as RecordCount,
                    COUNT(DISTINCT LINE) as UniqueLines,
                    MIN(LOAD_DT) as FirstRecord,
                    MAX(LOAD_DT) as LastRecord
                FROM tbl_smt_doublecheck_qc
                WHERE LOAD_DT >= DATEADD(HOUR, -@Hours, GETDATE())
                GROUP BY DATEPART(HOUR, LOAD_DT), CAST(LOAD_DT AS DATE)
            )
            SELECT 
                Date,
                Hour,
                RecordCount,
                UniqueLines,
                FirstRecord,
                LastRecord,
                DATEDIFF(MINUTE, FirstRecord, LastRecord) as DurationMinutes
            FROM HourlyData
            ORDER BY Date DESC, Hour DESC";
        var result = await conn.QueryAsync(sql, new { Hours = hours });
        return result;
    }
}