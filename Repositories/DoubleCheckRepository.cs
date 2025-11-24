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
        _connectionString = configuration.GetConnectionString("AuditCA");
    }

    private IDbConnection CreateConnection() => new SqlConnection(_connectionString);

    /// <summary>
    /// ดึงข้อมูลล่าสุด TOP N รายการ เรียงตาม validation_date ล่าสุดก่อน
    /// </summary>
    public async Task<IEnumerable<dynamic>> GetTopAsync(int top = 100, CancellationToken ct = default)
    {
        using var conn = CreateConnection();
        // return most recent validation_date first
        const string sql = @"
            SELECT TOP (@Top) 
                LINE, MODEL, TYPE, FEEDER_NO, BARCODE, PARTS_NO, 
                LOAD_DT, validation_date, validation_source, 
                LOAD_EMP_NO, Machine, logtag, QTY
            FROM tbl_smt_doublecheck_qc 
            ORDER BY validation_date DESC";
        var result = await conn.QueryAsync(sql, new { Top = top });
        return result;
    }

    /// <summary>
    /// ดึงข้อมูลย้อนหลังตามจำนวนชั่วโมงที่กำหนด เพื่อดูว่ามีข้อมูลเข้ามาหรือไม่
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
            WHERE validation_date >= DATEADD(HOUR, -@Hours, GETDATE())
            ORDER BY validation_date DESC";
        var result = await conn.QueryAsync(sql, new { Hours = hours });
        return result;
    }

    /// <summary>
    /// สร้างสถิติข้อมูลแบ่งตามชั่วโมง เพื่อดูว่าช่วงเวลาไหนมีข้อมูล ช่วงไหนไม่มี
    /// เหมาะสำหรับ monitoring และตรวจสอบว่า snapshot ทำงานปกติหรือไม่
    /// </summary>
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
                SELECT 
                    DATEPART(HOUR, validation_date) as Hour,
                    CAST(validation_date AS DATE) as Date,
                    COUNT(*) as RecordCount,
                    COUNT(DISTINCT LINE) as UniqueLines,
                    MIN(validation_date) as FirstRecord,
                    MAX(validation_date) as LastRecord,
                    MIN(LOAD_DT) as EarliestLoad,
                    MAX(LOAD_DT) as LatestLoad
                FROM tbl_smt_doublecheck_qc
                WHERE validation_date >= DATEADD(HOUR, -@Hours, GETDATE())
                GROUP BY DATEPART(HOUR, validation_date), CAST(validation_date AS DATE)
            )
            SELECT 
                Date,
                Hour,
                RecordCount,
                UniqueLines,
                FirstRecord,
                LastRecord,
                EarliestLoad,
                LatestLoad,
                DATEDIFF(MINUTE, FirstRecord, LastRecord) as DurationMinutes
            FROM HourlyData
            ORDER BY Date DESC, Hour DESC";
        var result = await conn.QueryAsync(sql, new { Hours = hours });
        return result;
    }
}