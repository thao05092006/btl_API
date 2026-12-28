using AnNhien.BLL;
using AnNhien.DAL;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddControllers();
builder.Services.AddSingleton<IRoomRepository>(new RoomRepository(
    Path.Combine(AppContext.BaseDirectory, "Data", "rooms.json")));
builder.Services.AddScoped<RoomService>();

var app = builder.Build();
app.MapGet("/health", () => Results.Ok(new { status = "ok" }));
app.MapControllers();
app.Run();
