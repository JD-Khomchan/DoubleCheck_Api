using Microsoft.EntityFrameworkCore;
using TodoApi.Models;
using DoubleCheckApi.Repositories;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddDbContext<TodoContext>(opt =>
    opt.UseInMemoryDatabase("TodoList"));
// Register the DoubleCheck repository for querying SQL Server
builder.Services.AddScoped<IDoubleCheckRepository, DoubleCheckRepository>();

// Add CORS so a static dev server (e.g. Live Server on :5500) can call the API
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowLiveServer", policy =>
    {
        policy.WithOrigins("http://127.0.0.1:5500", "http://localhost:5500")
              .AllowAnyHeader()
              .AllowAnyMethod();
    });
});

// <snippet_UseSwagger>
var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseSwaggerUi(options =>
    {
        options.DocumentPath = "/openapi/v1.json";
    });
}
// </snippet_UseSwagger>

// serve static files (wwwroot)
app.UseDefaultFiles();
app.UseStaticFiles();

app.UseHttpsRedirection();

// Enable CORS policy
app.UseCors("AllowLiveServer");

app.UseAuthorization();

app.MapControllers();

app.Run();